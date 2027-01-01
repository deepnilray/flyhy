// Measured-DEM distant "cardboard": three radial panoramas, generated from the
// real dataset and rendered as textured cylindrical silhouette cards. No fake
// mountains; near terrain, surfaces, flight physics and collision remain 3D.
// The optional visual-only curvature is the tangent-plane drop d²/(2R).
import * as T from './vendor/three.module.min.js';
import {terrainHeight,terrainColor} from './world.js';
import {AERIAL_PERSPECTIVE} from './atmosphere.js';
const W=960,H=192,LOW=-.27,HIGH=.24,TAU=Math.PI*2,RADIUS=6371008.8;
const LAYERS=[[14500,24000],[24000,36500],[36500,58000]],clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
export const skylineCurvatureDrop=d=>d*d/(2*RADIUS);
function texture(data,w=W,h=H,format=T.RGBAFormat){
 const tex=new T.DataTexture(data,w,h,format);tex.colorSpace=T.NoColorSpace;tex.wrapS=T.RepeatWrapping;tex.magFilter=tex.minFilter=T.LinearFilter;tex.generateMipmaps=false;tex.needsUpdate=true;return tex;
}
function imageSet(anchor,curvature){
 return {anchor:anchor.clone(),curvature,col:0,started:performance.now(),cpuMs:0,landSamples:0,pixels:0,records:LAYERS.map(([a,b])=>({a,b,pixels:new Uint8Array(W*H*4),depth:new Uint8Array(W*H*4),count:0})),complete:false};
}
export function bakeSkylineColumn(set,col){
 const theta=(col+.5)*TAU/W,dx=Math.sin(theta),dz=Math.cos(theta),{x:ax,y:ay,z:az}=set.anchor;
 for(const ring of set.records){
  // Traverse actual heights front-to-back inside each band. First land hit at
  // a given panorama elevation wins. The alpha boundary is precisely sampled
  // from the DEM; continuous height geometry is still present in the near world.
  let previous=terrainHeight(ax+dx*ring.a,az+dz*ring.a);
  const stride=ring.a<20000?140:ring.a<30000?200:280;for(let d=ring.a+stride*.4;d<ring.b;d+=stride){
   const x=ax+dx*d,z=az+dz*d,h=terrainHeight(x,z),slope=Math.min(.9,Math.abs(h-previous)/stride);previous=h;
   if(h<.3)continue;set.landSamples++;
   const drop=set.curvature?skylineCurvatureDrop(d):0,top=(h-ay-drop)/d,bottom=(-ay-drop-.4)/d;
   let lo=Math.max(0,Math.floor((bottom-LOW)/(HIGH-LOW)*H)),hi=Math.min(H-1,Math.ceil((top-LOW)/(HIGH-LOW)*H));if(hi<lo)continue;
   let rgb=null;
   for(let j=lo;j<=hi;j++){
    const k=(j*W+col)*4;if(ring.pixels[k+3])continue;
    const t=LOW+(j+.5)*(HIGH-LOW)/H,alpha=clamp((top-t)*H/(HIGH-LOW)+.5)*clamp((t-bottom)*H/(HIGH-LOW)+.5);if(alpha<.025)continue;
    if(!rgb)rgb=terrainColor(x,z,h,slope);
    const shade=.80+.20*clamp(1-slope)*(.65+.35*Math.sin(theta+.6));
    ring.pixels[k]=Math.round(255*clamp(rgb[0]*shade));ring.pixels[k+1]=Math.round(255*clamp(rgb[1]*shade));ring.pixels[k+2]=Math.round(255*clamp(rgb[2]*shade));ring.pixels[k+3]=Math.round(alpha*255);
    const norm=clamp(d/ring.b),q=Math.round(norm*65535);ring.depth[k]=q>>8;ring.depth[k+1]=q&255;ring.depth[k+3]=255;ring.count++;set.pixels++;
   }
  }
 }
 set.col=col+1;set.complete=set.col>=W;
}
export function bakeSkylinePanorama(anchor,{curvature=true,columns=W}={}){
 const set=imageSet(anchor,curvature);const start=performance.now();for(let i=0;i<Math.min(W,columns);i++)bakeSkylineColumn(set,i);set.cpuMs=performance.now()-start;return set;
}
const vertex=`varying vec2 vUV;varying vec3 vWorld;void main(){vUV=uv;vWorld=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(vWorld,1.);}`;
const fragment=`
varying vec2 vUV;varying vec3 vWorld;uniform sampler2D uPicture,uDepth;uniform float uFade,uFar,uSunPower,uSkyPower,uScatter,uHazeDensity;
uniform vec3 uSun,uHorizon,uZenith;
`+AERIAL_PERSPECTIVE+`
void main(){vec4 a=texture2D(uPicture,vUV);if(a.a<.012)discard;
 float hash=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
 if(uFade>.995){if(a.a<.43)discard;}else if(hash<1.-a.a*uFade)discard; // complementary to the real terrain's dither.
 vec2 d=texture2D(uDepth,vUV).rg;float depth=(d.r*65280.+d.g*255.)/65535.*uFar;
 vec3 look=normalize(vWorld-cameraPosition),world=cameraPosition+look*max(1000.,depth);
 vec3 col=a.rgb*max(0.,uSkyPower*.56+uSunPower*.30);
 col=asterHaze(col,world,uHorizon,uZenith,uSun,uHazeDensity,uScatter);
 gl_FragColor=vec4(col,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`;
function cylinder(radius){
 const n=720,p=[],uv=[],ix=[];
 for(let i=0;i<=n;i++){const u=i/n,a=u*TAU,x=Math.sin(a)*radius,z=Math.cos(a)*radius;for(let j=0;j<2;j++){p.push(x,(j?HIGH:LOW)*radius,z);uv.push(u,j);}if(i<n){let k=i*2;ix.push(k,k+2,k+1,k+1,k+2,k+3)}}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(ix);g.computeBoundingSphere();return g;
}
export function installSkylineImpostor(scene,terrain,atmo){
 const group=new T.Group();group.name='Optional measured far terrain panorama cards';group.visible=false;scene.add(group);
 // Fixed full-card fade preserves the original steady fragment program byte-for-byte.
 const fade={value:1},sunPower={value:1},skyPower={value:1};
 // Never crossfade two independently rasterized terrain surfaces with pixel
 // holes. Keep real terrain while preparing the complete panorama; replace
 // only eligible distant sectors in the same render submission as the cards.
 let job=null,pending=null,current=null,active=false,eligible=[],hidden=[],built=0,reason='off',workMs=0,lastElapsed=0;const query=new URLSearchParams(globalThis.location?.search||'');
 function disposeMeshes(meshes){for(const m of meshes){group.remove(m);m.material.uniforms.uPicture.value.dispose();m.material.uniforms.uDepth.value.dispose();m.geometry.dispose();m.material.dispose()}}
 function disposeCurrent(){if(!current)return;disposeMeshes([...group.children]);current=null;}
 function cleanEdges(ring){
  // RGB and depth bleed into adjacent transparent texels (alpha stays zero).
  // Prevent dark/short-depth halos from linear filtering on a distant silhouette.
  const a=ring.pixels.slice(),b=ring.depth.slice();
  for(let y=1;y<H-1;y++)for(let x=0;x<W;x++){const k=(y*W+x)*4;if(a[k+3])continue;
   let best=-1,val=0;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){if(!dx&&!dy)continue;const i=((y+dy)*W+(x+dx+W)%W)*4;if(a[i+3]>val){val=a[i+3];best=i;}}
   if(best>=0)for(let c=0;c<3;c++){ring.pixels[k+c]=a[best+c];ring.depth[k+c]=b[best+c];}
  }
 }
 function swap(set){
  if(!set.complete||!set.pixels)return false;
  // Assemble everything before removing old cards. If construction fails, keep
  // the native geometry and release any uncommitted resources.
  const meshes=[],sectors=[];
  try{
   for(const ring of set.records){if(!ring.count)continue;cleanEdges(ring);const radius=ring.b-25,mat=new T.ShaderMaterial({uniforms:{uPicture:{value:texture(ring.pixels)},uDepth:{value:texture(ring.depth)},uFade:fade,uFar:{value:ring.b},uSunPower:sunPower,uSkyPower:skyPower,uScatter:atmo.u.uScatter,uHazeDensity:atmo.u.uHazeDensity,uRainbowAmount:atmo.u.uRainbowAmount,uSun:atmo.u.uSun,uHorizon:atmo.u.uHorizon,uZenith:atmo.u.uZenith},vertexShader:vertex,fragmentShader:fragment,side:T.DoubleSide,depthWrite:true,transparent:false});const mesh=new T.Mesh(cylinder(radius),mat);mesh.frustumCulled=false;mesh.name='DEM panorama '+ring.a+'-'+ring.b;meshes.push(mesh)}
   for(const sector of terrain.baseSectors){const b=sector.mesh.geometry.boundingSphere,dist=Math.hypot(b.center.x-set.anchor.x,b.center.z-set.anchor.z);if(dist-b.radius>LAYERS[0][0]+350&&dist+b.radius<LAYERS.at(-1)[1]-100)sectors.push(sector);}
  }catch(e){disposeMeshes(meshes);return false;}
  if(!meshes.length||!sectors.length){disposeMeshes(meshes);return false;}
  disposeCurrent();current=set;group.position.copy(set.anchor);eligible=sectors;for(const mesh of meshes)group.add(mesh);
  built++;lastElapsed=Math.round(performance.now()-set.started);return true;
 }
 function restore(){group.visible=false;for(let i=0;i<hidden.length;i+=2)hidden[i].visible=hidden[i+1];hidden.length=0;}
 function update(camera,{mode='auto',curvature=true,dt=0,flight=null,quality='high'}={}){
  restore();workMs=0;const choice=query.get('skyline')||mode,curv=query.get('skylineCurvature')==='off'?false:curvature!==false;
  // Only low-angle distant silhouettes. At very high altitude the player sees
  // surfaces rather than skyline cards; keep actual terrain and flight context.
  const p=camera.position,allowed=choice==='cards'&&p.y<1800&&p.y>-5;
  if(!allowed){reason=choice==='cards'?'altitude':'off';job=pending=null;}
  else{
   const drift=current?Math.hypot(p.x-current.anchor.x,p.z-current.anchor.z):Infinity,dy=current?Math.abs(p.y-current.anchor.y):Infinity,need=!current||drift>170||dy>80||current.curvature!==curv;
   if(job&&job.curvature!==curv)job=null;if(pending&&pending.curvature!==curv)pending=null;
   if(!job&&!pending&&need){const anchor=p.clone(),speed=Math.min(150,Math.max(0,flight?.speed||0)),heading=flight?.heading||0;anchor.x+=Math.sin(heading)*speed*.40;anchor.z-=Math.cos(heading)*speed*.40;job=imageSet(anchor,curv);}
   if(job){const started=performance.now(),budget=quality==='ultra'?6:quality==='low'?2.2:3.5;let n=0;
    do{bakeSkylineColumn(job,job.col);n++;}while(!job.complete&&n<24&&performance.now()-started<budget);
    workMs=performance.now()-started;job.cpuMs+=workMs;
    if(job.complete){pending=job;job=null;}
   }
   if(pending){swap(pending);pending=null;}
   reason=current?'ready':job?'baking':'switching';
  }
  // Retain complete current cards while their replacement bakes, with the
  // existing pose validity window. Fall back in one frame if invalid.
  active=!!(allowed&&current&&current.pixels>0&&eligible.length&&Math.hypot(p.x-current.anchor.x,p.z-current.anchor.z)<330&&Math.abs(p.y-current.anchor.y)<130&&current.curvature===curv);
  sunPower.value=atmo.sun?.intensity??1;skyPower.value=atmo.hemi?.intensity??1;
 }
 function prepareMain(){
  if(!active||!current||!group.children.length)return;
  group.visible=true;
  for(const s of eligible){hidden.push(s.mesh,s.mesh.visible);s.mesh.visible=false;}
 }
 return{group,update,prepareMain,restore,info:()=>({active,reason,alpha:active?1:0,panoramas:current?.records.filter(r=>r.count).length||0,storedPixels:current?.pixels||0,terrainSamples:current?.landSamples||0,resolution:[W,H],distances:LAYERS,eligibleSectors:eligible.length,built,progress:job?Math.round(job.col/W*100):pending?100:0,bakeMs:current?.cpuMs||0,elapsedMs:lastElapsed,workMs:Math.round(workMs*100)/100,curvature:current?.curvature??false,curvatureDrop40km:skylineCurvatureDrop(40000),collisionUnchanged:true}),dispose(){restore();disposeCurrent();scene.remove(group)}};
}
