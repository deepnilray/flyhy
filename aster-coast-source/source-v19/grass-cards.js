// Original procedural X-card grass. No third-party texture, code or vegetation
// asset. N50 land cover + mapped roads/buildings/airfield constrain placement.
import * as T from './vendor/three.module.min.js';
import {grassWindGLSL} from './grass-wind.js';
import {AIRPORT_ORIGIN,mappedSurface,terrainColor,inAirfield,noise} from './world.js';
import {LofotenOSM} from './lofoten-osm-data.js';
import {AIRCRAFT} from './flight.js';
const C=Math.cos(AIRPORT_ORIGIN.angle),S=Math.sin(AIRPORT_ORIGIN.angle),TAU=Math.PI*2,clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),smooth=(a,b,x)=>{let q=clamp((x-a)/(b-a));return q*q*(3-2*q)};
const CELL=18,GRID=30,STEP=CELL/GRID,VARIANTS=8,CARD_SEGMENTS=2,MAX_CACHE=96;
const hash=(x,z,s=34342451)=>{let n=Math.imul(x,1597334677)^Math.imul(z,3812015801)^s;n=Math.imul(n^(n>>>16),0x45d9f3b);return(n^(n>>>16))>>>0};
function rng(seed){return()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)}
export function makeGrassAtlas(){
 const tile=128,W=tile*4,H=tile*2,data=new Uint8Array(W*H*4);
 for(let v=0;v<VARIANTS;v++){
  const r=rng(91727+v*17231),ox=(v%4)*tile,oy=Math.floor(v/4)*tile,blades=[];
  const n=23+Math.floor(r()*12),type=v%4,flowers=[];
  for(let i=0;i<n;i++){
   const root=(.08+r()*.84)*(tile-1),height=(.24+r()*.69)*(tile-1)*(type===2?.93:1),lean=(r()-.5)*tile*.60,curve=(r()-.5)*tile*.39,width=.78+r()*1.09;
   blades.push({root,height,lean,curve,width,tone:.34+r()*.38,tip:.10+r()*.19,seed:r()});
   if(v===7&&i<6&&height>tile*.43){const hh=.89+r()*.065;flowers.push({x:root+lean*hh+curve*hh*hh,y:3+height*hh,r:1.55+r()*1.85,w:i%3===0?1:0,phase:r()*TAU});}
  }
  for(let y=3;y<tile-3;y++)for(let x=3;x<tile-3;x++){
   let alpha=0,shade=0,yellow=0,cream=0;
   for(const b of blades){const h=(y-3)/b.height;if(h<0||h>1)continue;const center=b.root+b.lean*h+b.curve*h*h,thickness=b.width*Math.pow(1-h,.64)+.12;
    const a=clamp(thickness+.70-Math.abs(x-center))*smooth(0,.035,h+.025);if(a<.001)continue;
    const vein=1-.13*Math.exp(-Math.pow((x-center)/(thickness*.45+.1),2));
    const value=clamp((b.tone+b.tip*h)*vein*(.81+.19*smooth(0,.28,h)));
    if(a>alpha){alpha=a;shade=value;}else shade=Math.max(shade,value*a/Math.max(alpha,.001));
   }
   for(const f of flowers){let dx=x-f.x,dy=y-f.y,rr=Math.hypot(dx,dy),a=Math.atan2(dy,dx),edge=f.r*(.67+.33*Math.pow(.5+.5*Math.cos(a*5+f.phase),.65)),p=clamp((edge+.65-rr)*1.2);if(p>.025){alpha=Math.max(alpha,p);shade=Math.max(shade,.72*p);if(f.w)cream=Math.max(cream,p);else yellow=Math.max(yellow,p);}}
   const i=((oy+y)*W+ox+x)*4;data[i]=Math.round(255*shade);data[i+1]=Math.round(255*yellow);data[i+2]=Math.round(255*cream);data[i+3]=Math.round(255*alpha);
  }
 }
 const tex=new T.DataTexture(data,W,H,T.RGBAFormat);tex.colorSpace=T.NoColorSpace;tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;tex.generateMipmaps=true;tex.needsUpdate=true;
 return {texture:tex,width:W,height:H,variants:VARIANTS,data};
}
// Exactly match the actual OSM road renderer's coordinate conversion and widths,
// plus a conservative verge guard so a card never intersects a draped road edge.
export function makeGrassRoadGuard(){
 const cell=40,index=new Map(),widths={motorway:12,trunk:9,primary:8,secondary:7,tertiary:6,minor:5.5,service:3.8,track:2.7,path:1.7,pier:4.8,rail:3.2};
 const loc=p=>[C*p[0]*.1-S*p[1]*.1,-S*p[0]*.1-C*p[1]*.1];let segments=0;
 for(const [,cls,,bridge,raw] of LofotenOSM.roads){if(bridge==='tunnel'||!widths[cls])continue;const r=widths[cls]*.5+1.25,pts=raw.map(loc);
  for(let j=1;j<pts.length;j++){const [x,z]=pts[j-1],[bx,bz]=pts[j],dx=bx-x,dz=bz-z,l2=dx*dx+dz*dz;if(l2<.0001)continue;const a={x,z,dx,dz,l2,r2:r*r};segments++;
   for(let i=Math.floor((Math.min(x,bx)-r)/cell);i<=Math.floor((Math.max(x,bx)+r)/cell);i++)for(let k=Math.floor((Math.min(z,bz)-r)/cell);k<=Math.floor((Math.max(z,bz)+r)/cell);k++){const key=i+','+k;if(!index.has(key))index.set(key,[]);index.get(key).push(a);}
  }
 }
 function hit(x,z){const items=index.get(Math.floor(x/cell)+','+Math.floor(z/cell));if(!items)return false;for(const q of items){const k=clamp(((x-q.x)*q.dx+(z-q.z)*q.dz)/q.l2),dx=x-q.x-q.dx*k,dz=z-q.z-q.dz*k;if(dx*dx+dz*dz<q.r2)return true;}return false}
 return{hit,segments,cells:index.size};
}
// Persistent local RGBA displacement texture around the actual wheel contact
// points. Shift the grid without clearing old marks, decay after the wheel passes.
export function makeGrassTouchMap(){
 const n=64,span=24,step=span/n,a=new Float32Array(n*n*3),scratch=new Float32Array(a.length),bytes=new Uint8Array(n*n*4),tex=new T.DataTexture(bytes,n,n,T.RGBAFormat);
 tex.colorSpace=T.NoColorSpace;tex.magFilter=tex.minFilter=T.LinearFilter;tex.generateMipmaps=false;let ox=0,oz=0,ready=false,stampCount=0,peak=0,timer=0;
 const rect=new T.Vector4(0,0,span,0),quat=new T.Quaternion(),euler=new T.Euler(0,0,0,'YXZ'),p=new T.Vector3();
 function shift(x,z){
  let bx=Math.floor((x-span*.5)/step)*step,bz=Math.floor((z-span*.5)/step)*step;
  if(ready){let dx=Math.round((bx-ox)/step),dz=Math.round((bz-oz)/step);if(!dx&&!dz)return;scratch.fill(0);
   if(Math.abs(dx)<n&&Math.abs(dz)<n)for(let j=0;j<n;j++)for(let i=0;i<n;i++){let u=i+dx,v=j+dz;if(u<0||u>=n||v<0||v>=n)continue;const k=(v*n+u)*3,k2=(j*n+i)*3;scratch[k2]=a[k];scratch[k2+1]=a[k+1];scratch[k2+2]=a[k+2];}a.set(scratch);
  }else ready=true;ox=bx;oz=bz;rect.set(ox,oz,span,1);
 }
 function stamp(x,z,r,fx,fz,amount=1){
  const cx=(x-ox)/step,cz=(z-oz)/step,q=Math.ceil(r/step);
  for(let j=Math.max(0,Math.floor(cz)-q);j<Math.min(n,Math.ceil(cz)+q);j++)for(let i=Math.max(0,Math.floor(cx)-q);i<Math.min(n,Math.ceil(cx)+q);i++){
   const dx=(i+.5-cx)*step,dz=(j+.5-cz)*step,d=Math.hypot(dx,dz),s=(1-smooth(r*.25,r,d))*amount;if(s<.01)continue;const k=(j*n+i)*3,bx=fx*.65+(d>.001?dx/d*.35:0),bz=fz*.65+(d>.001?dz/d*.35:0);
   if(s>=a[k+2]*.6){a[k]=bx*s;a[k+1]=bz*s;a[k+2]=Math.max(s,a[k+2]);}
  }stampCount++;
 }
 function flush(){
  peak=0;for(let i=0;i<n*n;i++){let k=i*3,j=i*4;bytes[j]=Math.round(255*clamp(.5+a[k]*.5));bytes[j+1]=Math.round(255*clamp(.5+a[k+1]*.5));bytes[j+2]=Math.round(255*clamp(a[k+2]));bytes[j+3]=255;peak=Math.max(peak,a[k+2]);}tex.needsUpdate=true;rect.w=peak>.005?1:0;
 }
 function stepFlight(f,height,dt,allowed){
  if(!(dt>0))return;timer+=Math.min(dt,.15);if(timer<.045)return;const d=timer;timer=0;
  const decay=Math.exp(-d*.72);for(let i=0;i<a.length;i++)a[i]*=decay;
  if(f&&Number.isFinite(f.x)&&Number.isFinite(f.z)&&f.y-height(f.x,f.z)<6){
   shift(f.x,f.z);euler.set(f.pitch||0,-(f.heading||0),f.roll||0,'YXZ');quat.setFromEuler(euler);const gear=(AIRCRAFT[f.aircraft]||AIRCRAFT.prop).gear,fx=Math.sin(f.heading||0),fz=-Math.cos(f.heading||0);
   for(const g of gear){p.set(...g).applyQuaternion(quat);p.x+=f.x;p.y+=f.y;p.z+=f.z;const h=height(p.x,p.z);
    if(allowed(p.x,p.z)&&p.y-h<.65&&p.y-h>-.8)stamp(p.x,p.z,f.aircraft==='jet'?.95:.64,fx,fz,clamp(.45+Math.abs(f.speed||0)*.012));
   }
  }
  flush();
 }
 shift(0,0);flush();return{texture:tex,rect,stepFlight,shift,stamp,flush,info:()=>({stamps:stampCount,peak:Math.round(peak*1000)/1000,resolution:[n,n],span})};
}
const vert=`
attribute vec3 aRoot,aTint,aGroundNormal;attribute vec4 aStyle;attribute float aSeed;
uniform float uTime,uRange,uWet,uSnow,uSeason,uWind,uSunPower,uSkyPower,uQuality;
uniform vec3 uSun,uSky,uHorizon,uSurfaceSky,uSurfaceGround,uSurfaceSunColor;uniform sampler2D uTouch;uniform vec4 uTouchRect;
varying vec2 vUV;varying vec3 vColor,vLight;varying float vFade,vFlex,vFrost,vSeed;
${grassWindGLSL}
void main(){
 float h=uv.y,s=h*h,angle=aStyle.z,cs=cos(angle),sn=sin(angle);vec2 local=mat2(cs,-sn,sn,cs)*position.xz*aStyle.y;
 vec3 pt=aRoot+vec3(local.x,position.y*aStyle.x,local.y);
 // Height-squared flex holds roots fixed; independent travelling bands
 // prevent a whole meadow from swinging back-and-forth along one axis.
 vec2 wind=grassWind(aRoot.xz,uTime,aSeed)*uWind;
 vec2 tuv=(aRoot.xz-uTouchRect.xy)/uTouchRect.z;vec3 touch=vec3(.5,.5,0.);
 if(uTouchRect.w>.5&&all(greaterThan(tuv,vec2(0.)))&&all(lessThan(tuv,vec2(1.))))touch=texture2D(uTouch,tuv).rgb;
 vec2 bend=wind+(touch.xy*2.-1.)*.93;
 pt.xz+=bend*aStyle.x*s;pt.y-=aStyle.x*s*min(.63,touch.z*.65+length(wind)*.15);
 // Ground-aligned normal for consistent clump lighting; a small card-facing term
 // supplies grazing translucency without a dark/light cross where cards intersect.
 vec3 card=vec3(normal.x*cs+normal.z*sn,.45,-normal.x*sn+normal.z*cs);
 vec3 gn=normalize(aGroundNormal),n=normalize(gn*.77+card*.23);float sun=max(0.,dot(n,uSun)),wrap=max(0.,dot(n,uSun)*.52+.48);
 vec3 view=normalize(cameraPosition-aRoot);float trans=pow(max(0.,dot(-view,uSun)),2.)*.20*max(0.,uSun.y);
 vec3 albedo=aTint*mix(vec3(1.09,.83,.50),vec3(.91,1.06,.83),1.-uSeason);
 albedo*=mix(.68,1.10,h);albedo=mix(albedo,vec3(.57,.62,.66),uSnow*mix(.70,.30,h));
 // Lambert diffuse irradiance from the live SH and direct beam. Modest
 // two-sided leaf transmission is still entirely incident-light dependent.
 vLight=max(vec3(0.),mix(uSurfaceGround,uSurfaceSky,.5+.5*n.y)+uSurfaceSunColor*uSunPower*(.72*sun+.16*wrap+trans*.48))*.318309886;
 float dist=length(cameraPosition-aRoot);
 vColor=albedo*(1.-uWet*.18);
 vColor=mix(vColor,aTint,smoothstep(14.,48.,dist)*.30);vFrost=uSnow;vFlex=h;vSeed=aSeed;vFade=(1.-smoothstep(uRange*.54,uRange,dist))*smoothstep(.55,1.8,dist);
 // Atlas cell is inset to avoid mip bleed across 4x2 variants.
 vec2 cell=vec2(mod(aStyle.w,4.),floor(aStyle.w/4.));vUV=(cell+mix(vec2(.035),vec2(.965),uv))/vec2(4.,2.);
 gl_Position=projectionMatrix*viewMatrix*vec4(pt,1.);
}`;
const frag=`
uniform sampler2D uGrassAtlas;varying vec2 vUV;varying vec3 vColor,vLight;varying float vFade,vFlex,vFrost,vSeed;
void main(){vec4 a=texture2D(uGrassAtlas,vUV);float cutoff=mix(.47,.34,smoothstep(.4,.9,vFade));
 if(a.a<cutoff||vFade<.004)discard;
 float d=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));if(vFade<.98&&d>vFade)discard;
 vec3 col=vColor*mix(.67,1.18,a.r)*mix(vec3(.83,.91,.77),vec3(1.13,1.17,1.02),smoothstep(.28,1.,vFlex));col=mix(col,vec3(.58,.63,.68),vFrost*.16*smoothstep(.4,.95,vFlex));
 float petal=max(a.g,a.b)*(1.-vFrost)*smoothstep(.34,.88,vFade);vec3 petalColor=mix(vec3(.48,.35,.075),vec3(.60,.62,.48),a.b/max(.001,a.g+a.b));col=mix(col,petalColor,petal*.82);
 gl_FragColor=vec4(col*vLight,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`;
function geometry(rows){
 const g=new T.InstancedBufferGeometry(),p=[],n=[],uv=[],ix=[];
 for(let card=0;card<2;card++)for(let j=0;j<=CARD_SEGMENTS;j++){const y=j/CARD_SEGMENTS;for(const x of[-.5,.5]){p.push(card===0?x:0,y,card===0?0:x);n.push(card===0?0:1,0,card===0?1:0);uv.push(x+.5,y);}if(j){const k=card*(CARD_SEGMENTS+1)*2+(j-1)*2;ix.push(k,k+1,k+2,k+1,k+3,k+2);}}
 g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('normal',new T.Float32BufferAttribute(n,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(ix);
 for(const [name,size,fn]of[['aRoot',3,o=>o.root],['aTint',3,o=>o.tint],['aGroundNormal',3,o=>o.normal],['aStyle',4,o=>o.style],['aSeed',1,o=>[o.seed]]]){
  const a=new Float32Array(rows.length*size);let i=0;for(const row of rows){a.set(fn(row),i);i+=size;}g.setAttribute(name,new T.InstancedBufferAttribute(a,size).setUsage(name==='aRoot'?T.DynamicDrawUsage:T.StaticDrawUsage));
 }
 g.instanceCount=rows.length;return g;
}
export function makeGrassCards({surfaceHeight,obstacleTop,atmo,cover,isExactLand}){
 const group=new T.Group();group.name='Procedural alpha-cutout X-card meadow chunks';
 const atlas=makeGrassAtlas(),roads=makeGrassRoadGuard(),touch=makeGrassTouchMap(),uniforms={uGrassAtlas:{value:atlas.texture},uTime:atmo.u.uTime,uRange:{value:30},uWet:atmo.u.uWetness??{value:0},uSnow:atmo.u.uSnowCover??{value:0},uSeason:{value:0},uWind:{value:1},uSun:atmo.u.uSun,uSky:atmo.u.uZenith,uHorizon:atmo.u.uHorizon,uSurfaceSky:atmo.u.uSurfaceSky,uSurfaceGround:atmo.u.uSurfaceGround,uSurfaceSunColor:atmo.u.uSurfaceSunColor,uSunPower:{value:1},uSkyPower:{value:1},uQuality:{value:1},uTouch:{value:touch.texture},uTouchRect:{value:touch.rect}};
 const mat=new T.ShaderMaterial({uniforms,vertexShader:vert,fragmentShader:frag,side:T.DoubleSide,depthWrite:true,transparent:false});
 // One small near-camera draw using the SAME original atlas and card geometry.
 // This is not a landscape density increase: it fades before 7m and is
 // disabled for fast runway roll/airborne views. The world-anchored grid is
 // built incrementally, never regenerated for mere camera rotation.
 const CLOSE_RANGE=7,CLOSE_RADIUS=8.55,CLOSE_STEP=.46,CLOSE_CAP=640;
 const closeUniforms={...uniforms,uRange:{value:CLOSE_RANGE},uCloseFade:{value:0}};
 const closeVert=vert.replace('uniform float uTime','uniform float uCloseFade;uniform float uTime')
  .replace('smoothstep(.55,1.8,dist);','smoothstep(.55,1.8,dist)*uCloseFade;');
 const closeMat=new T.ShaderMaterial({uniforms:closeUniforms,vertexShader:closeVert,fragmentShader:frag,side:T.DoubleSide,depthWrite:true,transparent:false});
 const closeMesh=new T.Mesh(new T.InstancedBufferGeometry(),closeMat);closeMesh.name='Dense close meadow tufts';closeMesh.frustumCulled=true;closeMesh.visible=false;group.add(closeMesh);
 let closeKey='',closeJob=null,closeCount=0,closeBuildMs=0,closeMaxSlice=0,closeStamp='',closeTileKeys=[],closeRowsBuilt=0,closeDistances=new Float32Array(0),closeAlign=null,closeStreamFade=1;

 const ROOT_CAP=240,contactGeo=new T.InstancedBufferGeometry();contactGeo.setAttribute('position',new T.Float32BufferAttribute([-1,0,-1,1,0,-1,1,0,1,-1,0,1],3));contactGeo.setIndex([0,2,1,0,3,2]);
 const cRoot=new T.InstancedBufferAttribute(new Float32Array(ROOT_CAP*3),3).setUsage(T.DynamicDrawUsage),cNormal=new T.InstancedBufferAttribute(new Float32Array(ROOT_CAP*3),3).setUsage(T.DynamicDrawUsage),cSize=new T.InstancedBufferAttribute(new Float32Array(ROOT_CAP),1).setUsage(T.DynamicDrawUsage);
 contactGeo.setAttribute('cRoot',cRoot);contactGeo.setAttribute('cNormal',cNormal);contactGeo.setAttribute('cSize',cSize);contactGeo.instanceCount=0;
 const contactMat=new T.ShaderMaterial({vertexShader:`attribute vec3 cRoot,cNormal;attribute float cSize;varying vec2 vDisc;varying float vFade;void main(){vDisc=position.xz;vec2 p=position.xz*cSize;float dy=-(cNormal.x*p.x+cNormal.z*p.y)/max(.45,cNormal.y);vec3 w=cRoot+vec3(p.x,dy+.073,p.y);vFade=1.-smoothstep(5.,12.,distance(cameraPosition,cRoot));gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,fragmentShader:`varying vec2 vDisc;varying float vFade;void main(){float a=.13*max(0.,1.-dot(vDisc,vDisc));a*=a*7.0*vFade;if(a<.003)discard;gl_FragColor=vec4(0.,0.,0.,a);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`,transparent:true,depthWrite:false,side:T.DoubleSide});
 const contactMesh=new T.Mesh(contactGeo,contactMat);contactMesh.name='Subtle grass root contact patches';contactMesh.frustumCulled=false;contactMesh.renderOrder=1;contactMesh.visible=false;group.add(contactMesh);
 let contactKey='',contactCount=0,flowersVisible=0,grounded=0,maxRootError=0;
 const chunks=new Map(),dir=new T.Vector3(),frustum=new T.Frustum(),vp=new T.Matrix4();let lastRootX=Infinity,lastRootZ=Infinity,buildMs=0,maxBuildMs=0,built=0,reused=0,excludedRoad=0,excludedBuilding=0,frame=0,queue=[],job=null,quality='none',visibleCount=0;
 const stats={cards:0,blades:0,triangles:0,draws:0,variants:VARIANTS,cache:0,built:0,pending:0,rebuildMs:0,maxBuildMs:0,roads:roads.segments,excludedRoad:0,excludedBuilding:0,mode:'off',touch:touch.info()};group.userData.stats=stats;
 function allowed(x,z,margin=.7){
  if(!cover(x,z)||inAirfield(x,z,-19))return false;
  if(roads.hit(x,z)){excludedRoad++;return false;}
  if(Number.isFinite(obstacleTop(x,z))&&obstacleTop(x,z)>surfaceHeight(x,z)+.35){excludedBuilding++;return false;}
  const h=surfaceHeight(x,z);if(!Number.isFinite(h)||h<1.6||h>650)return false;
  if(h<5){const k=mappedSurface(x,z).kind;if(k!==1&&k!==4)return false;for(const[dx,dz]of [[margin,0],[-margin,0],[0,margin],[0,-margin]]){if(mappedSurface(x+dx,z+dz).kind===2||mappedSurface(x+dx,z+dz).kind===3)return false;}
   // Exact mapped shoreline only used when in the near-water band, where its
   // positive-land evidence is strongest. No invented coast fill.
   if(isExactLand&&[[4,0],[-4,0],[0,4],[0,-4]].some(([dx,dz])=>mappedSurface(x+dx,z+dz).kind===2)&&!isExactLand(x,z))return false;
  }
  return true;
 }
 function closeTiles(x,z){return [...new Set([[-1,-1],[-1,1],[1,-1],[1,1]].map(([a,b])=>Math.floor((x+a*CLOSE_RADIUS)/1450)+','+Math.floor((z+b*CLOSE_RADIUS)/1450)))];}
 function* buildClose(x0,z0,key){
  const rows=[],ix0=Math.floor(x0/CLOSE_STEP),iz0=Math.floor(z0/CLOSE_STEP),span=Math.ceil(CLOSE_RADIUS/CLOSE_STEP);
  let attempts=0;for(let j=iz0-span;j<=iz0+span;j++){for(let i=ix0-span;i<=ix0+span;i++){
   if((attempts++&3)===0)yield;const r=rng(hash(i,j,14098967)),x=(i+.08+.84*r())*CLOSE_STEP,z=(j+.08+.84*r())*CLOSE_STEP,d=Math.hypot(x-x0,z-z0);if(d>CLOSE_RADIUS)continue;
   const k=cover(x,z);if(!k)continue;
   const patch=smooth(.18,.82,.66*noise(x*.019+17,z*.019)+.34*noise(x*.061,z*.061));
   if(r()>(.54+.22*patch)*(k===2?.68:1)||!allowed(x,z,.45))continue;
   const h=surfaceHeight(x,z),dx=(surfaceHeight(x+.45,z)-surfaceHeight(x-.45,z))/.9,dz=(surfaceHeight(x,z+.45)-surfaceHeight(x,z-.45))/.9,slope=Math.hypot(dx,dz);if(!Number.isFinite(slope)||slope>.48)continue;
   const base=terrainColor(x,z,h,Math.min(.5,slope)),variation=.73+.31*r()+.16*patch,tint=[clamp((base[0]*.82+.024)*(variation+.07*(1.-patch)),.025,.24),clamp((base[1]*.96+.041)*variation,.055,.31),clamp((base[2]*.69+.018)*variation,.022,.18)];
   const wet=k===3,size=(.125+Math.pow(r(),1.3)*.24)*(.84+.32*patch)*(wet?1.18:1)*(k===2?.82:1),width=(.27+r()*.20)*(wet?1.10:1),angle=r()*TAU,flower=k===1&&h<280&&r()<.014,variant=flower?7:Math.min(6,Math.floor(r()*7)),l=Math.hypot(dx,1,dz),seed=r();
   rows.push({root:[x,h-.028,z],tint,normal:[-dx/l,1/l,-dz/l],style:[size,width,angle,variant],seed,dist:d});
  }yield;}
  // A hard cap trims only the far buffer first; roots in overlapping inner
  // grids retain their deterministic world position, tint, wind and variant.
  rows.sort((a,b)=>a.dist-b.dist);rows.length=Math.min(rows.length,CLOSE_CAP);
  let min=Infinity,max=-Infinity,snaps=0;for(const row of rows){if((snaps++&15)===0)yield;const y=surfaceHeight(row.root[0],row.root[2]);if(Number.isFinite(y))row.root[1]=y-.028;min=Math.min(min,row.root[1]);max=Math.max(max,row.root[1]+row.style[0]);}
  const g=geometry(rows);g.boundingSphere=new T.Sphere(new T.Vector3(x0,rows.length?(min+max)*.5:surfaceHeight(x0,z0),z0),Math.hypot(CLOSE_RADIUS,rows.length?(max-min)*.5:0)+1);
  // Build in isolation. Swap only a fully snapped, coherent buffer. Avoid
  // blank frames or duplicate drawing while crossing the two-metre grid.
  return {key,geometry:g,count:rows.length,distances:Float32Array.from(rows,row=>row.dist),tileKeys:closeTiles(x0,z0)};
 }
 function updateClose(camera,active,agl,speed,terrainState){
  closeMesh.visible=false;closeBuildMs=0;
  const fade=(1-smooth(4.2,6.8,agl))*(1-smooth(3.25,6.5,Math.abs(speed)));
  if(!active||agl<-.3||fade<.003){closeJob=null;return 0;}
  const p=camera.position,x=Math.round(p.x/2)*2,z=Math.round(p.z/2)*2,key=x+','+z;
  const t=performance.now();let steps=0;
  // A moving camera must not cancel a nearly finished neighboring buffer
  // every time it crosses a grid line. Restart only if that job is no longer
  // useful; keep drawing the previous coherent world-anchored buffer.
  if(!terrainState.morphing&&key!==closeKey&&(!closeJob||Math.hypot(p.x-closeJob.x,p.z-closeJob.z)>4.25)){
   const tileKeys=closeTiles(x,z);closeJob={key,x,z,startStamp:stampFor({tileKeys},terrainState),gen:buildClose(x,z,key)};
  }
  if(closeJob&&key===closeKey&&Math.hypot(p.x-closeJob.x,p.z-closeJob.z)>4.25)closeJob=null;
  if(!terrainState.morphing)while(closeJob&&(steps===0||performance.now()-t<1.65)){
   const job=closeJob,q=job.gen.next();steps++;
   if(q.done){const next=q.value;closeJob=null;const stamp=stampFor({tileKeys:next.tileKeys},terrainState);
    if(stamp===job.startStamp){const old=closeMesh.geometry;closeMesh.geometry=next.geometry;closeKey=next.key;closeCount=next.count;closeRowsBuilt+=next.count;closeDistances=next.distances;closeTileKeys=next.tileKeys;closeStamp=stamp;closeAlign=null;old.dispose();}
    else next.geometry.dispose();
   }
  }
  if(closeCount){
   const stamp=stampFor({tileKeys:closeTileKeys},terrainState),root=closeMesh.geometry.attributes.aRoot,style=closeMesh.geometry.attributes.aStyle,b=closeMesh.geometry.boundingSphere;
   if(stamp&&stamp!==closeStamp&&closeAlign?.stamp!==stamp)closeAlign={stamp,idx:0,min:Infinity,max:-Infinity,ys:new Float32Array(closeCount)};
   // Keep the previous GPU root buffer intact during actual terrain changes.
   // Commit every root together once the new rendered triangulation is stable.
   if(closeAlign&&!terrainState.morphing){
    while(closeAlign.idx<closeCount&&(closeAlign.idx%16!==0||performance.now()-t<1.65)){let i=closeAlign.idx++,h=surfaceHeight(root.getX(i),root.getZ(i));const y=Number.isFinite(h)?h-.028:root.getY(i);closeAlign.ys[i]=y;closeAlign.min=Math.min(closeAlign.min,y);closeAlign.max=Math.max(closeAlign.max,y+style.getX(i));}
    if(closeAlign.idx===closeCount){for(let i=0;i<closeCount;i++)root.setY(i,closeAlign.ys[i]);root.needsUpdate=true;if(closeAlign.min<Infinity){b.center.y=(closeAlign.min+closeAlign.max)*.5;b.radius=Math.hypot(CLOSE_RADIUS,(closeAlign.max-closeAlign.min)*.5)+1;}closeStamp=closeAlign.stamp;closeAlign=null;}
   }
   // Genuine terrain morphs may invalidate ground contact; fade gracefully
   // rather than blanking the whole close layer at an ordinary grid change.
   const streamTarget=closeAlign||terrainState.morphing?0:1;closeStreamFade+=clamp(streamTarget-closeStreamFade,-.17,.17);closeUniforms.uCloseFade.value=fade*closeStreamFade;
   const dx=Math.hypot(p.x-b.center.x,p.z-b.center.z),radius=Math.sqrt(Math.max(0,CLOSE_RANGE*CLOSE_RANGE-agl*agl))+dx+.6;
   let lo=0,hi=closeCount;while(lo<hi){const mid=(lo+hi)>>>1;if(closeDistances[mid]<=radius)lo=mid+1;else hi=mid;}
   closeMesh.geometry.instanceCount=lo;
   closeMesh.visible=closeUniforms.uCloseFade.value>=.003&&lo>0&&dx<CLOSE_RADIUS+CLOSE_RANGE&&frustum.intersectsObject(closeMesh);
  }
  closeBuildMs=performance.now()-t;closeMaxSlice=Math.max(closeMaxSlice,closeBuildMs);
  return closeMesh.visible?closeMesh.geometry.instanceCount:0;
 }

 function probes(cx,cz){let a=[];for(const[dx,dz]of [[0,0],[.5,.5],[1,0],[0,1],[1,1]])a.push(surfaceHeight((cx+dx)*CELL,(cz+dz)*CELL));return a}
 function* makeChunk(cx,cz,key){
  const rows=[],x0=cx*CELL,z0=cz*CELL;let min=Infinity,max=-Infinity;
  // 30m cover raster means 18m cells can be rejected cheaply if all probes are excluded.
  let coverPossible=false;for(const[dx,dz]of [[0,0],[.5,.5],[1,0],[0,1],[1,1],[0,.5],[1,.5],[.5,0],[.5,1]])if(cover(x0+dx*CELL,z0+dz*CELL)){coverPossible=true;break;}
  if(coverPossible)for(let j=0;j<GRID;j++){for(let i=0;i<GRID;i++){
   const gx=cx*GRID+i,gz=cz*GRID+j,r=rng(hash(gx,gz)),x=x0+(i+.08+.84*r())*STEP,z=z0+(j+.08+.84*r())*STEP,k=cover(x,z);
   if(!k)continue;
   const patch=smooth(.18,.82,.66*noise(x*.019+17,z*.019)+.34*noise(x*.061,z*.061)),p=.45+.42*patch+.17*noise(x*.24,z*.24),wet=k===3;
   if(r()>p*(k===2?.66:1))continue;if(!allowed(x,z))continue;
   const h=surfaceHeight(x,z),dx=(surfaceHeight(x+.8,z)-surfaceHeight(x-.8,z))/1.6,dz=(surfaceHeight(x,z+.8)-surfaceHeight(x,z-.8))/1.6,slope=Math.hypot(dx,dz);if(!Number.isFinite(slope)||slope>.55)continue;
   const base=terrainColor(x,z,h,Math.min(.5,slope)),variation=.71+.31*r()+.19*patch,tint=[clamp((base[0]*.82+.024)*(variation+.07*(1.-patch)),.025,.24),clamp((base[1]*.96+.041)*variation,.055,.31),clamp((base[2]*.69+.018)*variation,.022,.18)];
   const size=(.12+Math.pow(r(),1.24)*.40)*(.78+.44*patch)*(wet?1.24:1.)*(k===2?.82:1),width=(.36+r()*.38)*(wet?1.14:1.),angle=r()*TAU,flower=k===1&&h<280&&r()<.023,variant=flower?7:Math.min(6,Math.floor(r()*7)),l=Math.hypot(dx,1,dz),seed=r();
   rows.push({root:[x,h-.028,z],tint,normal:[-dx/l,1/l,-dz/l],style:[size,width,angle,variant],seed,order:r()});min=Math.min(min,h);max=Math.max(max,h+size);
  }yield;}
  // A tile may refine while the generator is between rows: snap every freshly
  // built root to the current rendered triangulated surface before first draw.
  for(const o of rows){const y=surfaceHeight(o.root[0],o.root[2]);if(Number.isFinite(y))o.root[1]=y-.028;}
  rows.sort((a,b)=>a.order-b.order);let mesh=null;if(rows.length){const geo=geometry(rows);geo.boundingSphere=new T.Sphere(new T.Vector3(x0+CELL*.5,(min+max)*.5,z0+CELL*.5),Math.hypot(CELL*.72,(max-min)*.5)+1);mesh=new T.Mesh(geo,mat);mesh.name='Instanced crossed grass cards';mesh.frustumCulled=true;mesh.visible=false;group.add(mesh);}
  const flowerPrefix=new Uint16Array(rows.length+1);for(let i=0;i<rows.length;i++)flowerPrefix[i+1]=flowerPrefix[i]+Number(rows[i].style[3]===7);
  const tileKeys=[...new Set([[0,0],[1,0],[0,1],[1,1]].map(([a,b])=>Math.floor((x0+a*CELL)/1450)+','+Math.floor((z0+b*CELL)/1450)))];
  const c={cx,cz,key,mesh,count:rows.length,last:frame,probes:probes(cx,cz),lastProbe:frame,revision:-1,terrainStamp:'',tileKeys,groundVersion:0,flowerPrefix};chunks.set(key,c);built++;return c;
 }
 function stampFor(c,state){const terrain=state.terrain;if(!terrain?.map||!terrain?.baseTiles)return '';let k='';for(const t of c.tileKeys){const o=terrain.map.has(t)?terrain.map.get(t):terrain.baseTiles.get(t),g=o?.mesh?.geometry;k+=t+':'+(g?.id??-1)+':'+(g?.attributes.position.version??0)+';';}return k;}
 function reproject(c,state,near,stamp=''){
  const exact=!!stamp&&stamp!==c.terrainStamp;if(!c.mesh||!exact&&frame-c.lastProbe<(near?4:10))return false;c.lastProbe=frame;const a=probes(c.cx,c.cz),revision=state.revision??0,changed=c.revision!==revision;
  if(!exact&&!a.some((v,i)=>Math.abs(v-c.probes[i])>(near?.022:.055))&&!(near&&state.morphing&&changed)){c.revision=revision;return false;}c.probes=a;c.revision=revision;c.terrainStamp=stamp;c.groundVersion++;const root=c.mesh.geometry.attributes.aRoot,normal=c.mesh.geometry.attributes.aGroundNormal;let min=Infinity,max=-Infinity,error=0;
  for(let i=0;i<c.count;i++){const x=root.getX(i),z=root.getZ(i),y=surfaceHeight(x,z);if(Number.isFinite(y)){error=Math.max(error,Math.abs(root.getY(i)-(y-.028)));root.setY(i,y-.028);min=Math.min(min,y);max=Math.max(max,y);if(near&&(!state.morphing||frame%4===0)){const dx=(surfaceHeight(x+.65,z)-surfaceHeight(x-.65,z))/1.3,dz=(surfaceHeight(x,z+.65)-surfaceHeight(x,z-.65))/1.3,l=Math.hypot(dx,1,dz);normal.setXYZ(i,-dx/l,1/l,-dz/l);}}}
  root.needsUpdate=true;if(near)normal.needsUpdate=true;if(min<Infinity){const b=c.mesh.geometry.boundingSphere;b.center.y=(min+max)*.5;b.radius=Math.hypot(CELL*.72,(max-min)*.5)+1;}grounded++;maxRootError=Math.max(maxRootError,error);return true;
 }
 function contacts(camera,items,high,state){
  const pos=camera.position,key=Math.floor(pos.x/1.8)+','+Math.floor(pos.z/1.8)+'|'+items.map(q=>q.c.key+':'+q.c.groundVersion+':'+q.n).join('|')+'|'+(state.morphing?frame>>2:'');
  if(key===contactKey){contactMesh.visible=contactCount>0;return;}contactKey=key;
  const rows=[];for(const {c,n}of items){const geo=c.mesh.geometry,r=geo.attributes.aRoot,normal=geo.attributes.aGroundNormal,style=geo.attributes.aStyle;
   for(let i=0;i<n;i++){const x=r.getX(i),z=r.getZ(i),d=Math.hypot(x-pos.x,z-pos.z);if(d<10.5)rows.push({x,y:r.getY(i),z,normal,index:i,d,size:style.getY(i)*.48});}
  }
  rows.sort((a,b)=>a.d-b.d);contactCount=Math.min(high?ROOT_CAP:90,rows.length);
  for(let i=0;i<contactCount;i++){const r=rows[i];cRoot.setXYZ(i,r.x,r.y,r.z);cNormal.setXYZ(i,r.normal.getX(r.index),r.normal.getY(r.index),r.normal.getZ(r.index));cSize.setX(i,r.size);}
  cRoot.needsUpdate=cNormal.needsUpdate=cSize.needsUpdate=true;contactGeo.instanceCount=contactCount;contactMesh.visible=contactCount>0;
 }
 function update(camera,detail,{light='day',weather='clear',dpr=1,speed=0,flight=null,dt=0,quality:requested=detail,season='auto',terrainState={}}={}){
  frame++;buildMs=0;grounded=0;maxRootError=0;flowersVisible=0;const p=camera.position,h=surfaceHeight(p.x,p.z),agl=p.y-h,ultra=requested==='ultra',medium=detail==='medium',high=detail!=='low',rang=ultra?66:medium?36:high?44:26,alt=ultra?76:medium?38:high?48:25;
  camera.getWorldDirection(dir);const half=Math.atan(Math.tan(camera.fov*Math.PI/360)/Math.max(.1,camera.zoom||1)*Math.hypot(1,camera.aspect)),canDown=dir.y<Math.sin(half);
  const active=canDown&&Number.isFinite(agl)&&agl>-4&&agl<alt;const density=(ultra?1:medium?.58:high?.78:.36)*(1-.50*smooth(alt*.52,alt,agl));uniforms.uRange.value=rang;uniforms.uQuality.value=ultra?2:high?1:0;
  uniforms.uWind.value=(weather==='storm'?2.5:weather==='rain'?1.7:weather==='snow'?1.2:1.);uniforms.uSeason.value=season==='autumn'?1:season==='spring'?.22:season==='winter'?.8:weather==='snow'?.85:0;
  uniforms.uSunPower.value=atmo.sun?.intensity??1;uniforms.uSkyPower.value=atmo.hemi?.intensity??1;touch.stepFlight(flight,surfaceHeight,dt,allowed);
  for(const c of chunks.values())if(c.mesh)c.mesh.visible=false;contactMesh.visible=false;let count=0,draws=0,visChunks=0,closeVisible=0;const contactItems=[];visibleCount=0;closeMesh.visible=false;
  if(active){camera.updateMatrixWorld();group.updateMatrixWorld(true);frustum.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
   const cx=Math.floor(p.x/CELL),cz=Math.floor(p.z/CELL),span=Math.ceil((rang+CELL)/CELL),want=[];
   for(let i=cx-span;i<=cx+span;i++)for(let j=cz-span;j<=cz+span;j++){const x=(i+.5)*CELL,z=(j+.5)*CELL,l=Math.hypot(x-p.x,z-p.z);if(l>rang+CELL*.85)continue;const front=l>1?((x-p.x)*dir.x+(z-p.z)*dir.z)/l:1,rank=l-(front>.1?CELL*.8:0);want.push({i,j,key:i+','+j,l,rank});}
   want.sort((a,b)=>a.rank-b.rank);queue=want.filter(q=>!chunks.has(q.key)&&q.key!==job?.key);
   if(job&&!want.some(q=>q.key===job.key))job=null;
   const first=quality==='none'||Math.hypot(p.x-lastRootX,p.z-lastRootZ)>CELL*3;
   let limit=first?4:ultra?3:2,budget=first?9:ultra?4.5:medium?2.6:high?3.0:2;const start=performance.now();let steps=0;
   while((job||queue.length)&&(steps===0||performance.now()-start<budget)&&limit>0){if(!job){const q=queue.shift();if(chunks.has(q.key))continue;job={key:q.key,gen:makeChunk(q.i,q.j,q.key)};}
    const t=performance.now(),r=job.gen.next(),ms=performance.now()-t;buildMs+=ms;maxBuildMs=Math.max(maxBuildMs,ms);steps++;
    if(r.done){job=null;limit--;}
   }
   let alignBudget=high?3:1;for(const q of want){const c=chunks.get(q.key);if(!c)continue;c.last=frame;if(!c.mesh)continue;reused++;if(!frustum.intersectsObject(c.mesh))continue;const fade=1-.52*smooth(rang*.52,rang+CELL*.5,q.l),n=Math.min(c.count,Math.max(0,Math.floor(c.count*density*fade)));if(!n)continue;const stamp=stampFor(c,terrainState);if((stamp&&stamp!==c.terrainStamp||alignBudget>0)&&reproject(c,terrainState,q.l<24,stamp))alignBudget--;c.mesh.geometry.instanceCount=n;c.mesh.visible=true;count+=n;draws++;visChunks++;if(q.l<24)contactItems.push({c,n});if(q.l<30)flowersVisible+=c.flowerPrefix[n];}
   contacts(camera,contactItems,high&&!medium,terrainState);if(contactMesh.visible)draws++;closeVisible=updateClose(camera,active,agl,speed,terrainState);if(closeVisible)draws++;lastRootX=p.x;lastRootZ=p.z;quality=requested;visibleCount=visChunks;
  }else{quality='none';closeJob=null;closeBuildMs=0;}
  if(chunks.size>MAX_CACHE){const old=[...chunks.values()].filter(c=>!c.mesh?.visible).sort((a,b)=>a.last-b.last);while(chunks.size>MAX_CACHE&&old.length){const c=old.shift();if(c.mesh){group.remove(c.mesh);c.mesh.geometry.dispose()}chunks.delete(c.key);}}
  Object.assign(stats,{cards:(count+closeVisible)*2,blades:(count+closeVisible)*15,triangles:(count+closeVisible)*CARD_SEGMENTS*4,draws,variants:VARIANTS,cache:chunks.size,built,pending:active?queue.length+Number(!!job):0,rebuildMs:Math.round((buildMs+closeBuildMs)*100)/100,maxBuildMs:Math.round(maxBuildMs*100)/100,roads:roads.segments,excludedRoad,excludedBuilding,mode:active?requested:'off',touch:touch.info(),visibleChunks:visibleCount,clumps:count+closeVisible,baseClumps:count,closeClumps:closeVisible,closeCap:CLOSE_CAP,closeRange:CLOSE_RANGE,closeBuildMs:Math.round(closeBuildMs*100)/100,closeMaxSlice:Math.round(closeMaxSlice*100)/100,closeRowsBuilt,closePending:Number(!!closeJob)+Number(!!closeAlign),reused,rootContacts:contactMesh.visible?contactCount:0,rootContactDraws:contactMesh.visible?1:0,groundedChunks:grounded,maxRootCorrection:Math.round(maxRootError*1000)/1000,nearFlowerClumps:flowersVisible});
 }
 return{group,update,stats,allowed,atlas,touch,dispose(){for(const c of chunks.values())c.mesh?.geometry.dispose();closeMesh.geometry.dispose();closeMat.dispose();contactGeo.dispose();contactMat.dispose();mat.dispose();atlas.texture.dispose();touch.texture.dispose()}};
}
