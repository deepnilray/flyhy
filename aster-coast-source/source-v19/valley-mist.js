import {CLOUD_LIGHT_GLSL} from './cloud-shafts.js';
// Real-DEM, view-ray sampled lowland and marine inversion mist. Not a weather observation.
// Geometric far-to-near perspective slices each contribute Beer-Lambert opacity at a
// depth-tested point; the same field supports the optional depth-aware quarter-res pass.
import * as T from './vendor/three.module.min.js';
import {terrainHeight,mappedSurface,insideLofoten,smooth,noise} from './world.js';
// Expanded west map: 250m field resolution retained, coverage includes every real region corner.
const N=420, EAST_MIN=-78000, Z_MIN=-29000, SPAN=106000, STEP=SPAN/(N-1);
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t;
const edge=x=>smooth(0,.028,x);
export function makeMistField(){
 const heights=new Float32Array(N*N),coast=new Float32Array(N*N),data=new Uint8Array(N*N*4),seaMask=new Uint8Array(N*N),valid=new Uint8Array(N*N);
 for(let j=0;j<N;j++)for(let i=0;i<N;i++){const x=EAST_MIN+i*STEP,z=Z_MIN+j*STEP,k=j*N+i,m=mappedSurface(x,z);valid[k]=insideLofoten(x,z)?1:0;heights[k]=Math.max(0,terrainHeight(x,z));seaMask[k]=m.kind===2?255:0;coast[k]=m.kind===2?1:m.kind===3?.85:m.kind===1?.25:0;}
 for(let j=0;j<N;j++)for(let i=0;i<N;i++){
  const k=j*N+i,h=heights[k];let surrounding=0,broad=0,sum=0;for(const [dx,dz] of [[4,0],[-4,0],[0,4],[0,-4],[3,3],[-3,3],[3,-3],[-3,-3]]){const kk=Math.max(0,Math.min(N-1,j+dz))*N+Math.max(0,Math.min(N-1,i+dx));surrounding+=heights[kk];broad+=coast[kk];sum++}
  const basin=clamp((surrounding/sum-h+15)/180),low=1-smooth(100,355,h),marine=clamp(coast[k]*.64+broad/sum*.36);
  // Ambient inversion supply: colder maritime low ground and valleys; ridges get very little.
  // Open ocean does not become one unbroken veil. Real enclosed low basins
  // have more inversion supply; offshore sea smoke remains independently gated.
  const strength=valid[k]*clamp(low*(.10+.24*marine+.86*basin));
  const level=clamp(Math.round(h*20),0,65535);data[k*4]=level>>8;data[k*4+1]=level&255;data[k*4+2]=Math.round(255*strength);data[k*4+3]=Math.round(255*(.22+.78*basin));
 }
 const tex=new T.DataTexture(data,N,N,T.RGBAFormat,T.UnsignedByteType);tex.minFilter=tex.magFilter=T.LinearFilter;tex.generateMipmaps=false;tex.needsUpdate=true;
 function at(x,z){const u=(x-EAST_MIN)/SPAN,v=(z-Z_MIN)/SPAN,gate=edge(Math.min(u,v,1-u,1-v));let a=clamp(u)*(N-1),b=clamp(v)*(N-1),i=Math.min(N-2,Math.floor(a)),j=Math.min(N-2,Math.floor(b)),t=a-i,s=b-j,k=(j*N+i)*4;const read=(offset,decode)=>mix(mix(decode(k+offset),decode(k+4+offset),t),mix(decode(k+4*N+offset),decode(k+4*N+4+offset),t),s);return [read(0,n=>(data[n]*256+data[n+1])*.05),read(2,n=>data[n]/255)*gate,read(3,n=>data[n]/255)];}
 const sea=new T.DataTexture(seaMask,N,N,T.RedFormat,T.UnsignedByteType);sea.minFilter=sea.magFilter=T.LinearFilter;sea.generateMipmaps=false;sea.needsUpdate=true;return {texture:tex,sea,at,seaAt:(x,z)=>{let a=clamp((x-EAST_MIN)/SPAN)*(N-1),b=clamp((z-Z_MIN)/SPAN)*(N-1),i=Math.min(N-2,Math.floor(a)),j=Math.min(N-2,Math.floor(b)),t=a-i,s=b-j,k=j*N+i;return mix(mix(seaMask[k],seaMask[k+1],t),mix(seaMask[k+N],seaMask[k+N+1],t),s)/255;}};
}
const FIELD_GLSL=`
uniform sampler2D uMistField,uSeaMask; uniform highp sampler3D uMistNoise;uniform float uSeaSmoke,uMistCloudBias,uMistShaftEnable;
${CLOUD_LIGHT_GLSL}
uniform vec4 uMistBounds; uniform float uMistTime,uMistStrength,uMistDetail;
uniform vec3 uMistSun,uMistSky,uMistShadow;
vec3 mistTerrain(vec2 p){
 vec2 uv=(p-uMistBounds.xy)/uMistBounds.z;
 float gate=smoothstep(0.,.028,min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y)));
 vec4 a=texture2D(uMistField,(clamp(uv,0.,1.)*(uMistBounds.w-1.)+.5)/uMistBounds.w);
 return vec3((a.r*256.+a.g)*12.75,a.b*gate,a.a);
}
vec3 mistWind(){return vec3(uMistTime*.0008,uMistTime*.00008,-uMistTime*.00053);}
float mistDensity(vec3 p){
 if(p.y>430.||p.y<-5.)return 0.;
 vec3 ground=mistTerrain(p.xz);if(ground.y<.012)return 0.;
 vec3 wind=mistWind();float macro=texture(uMistNoise,p*vec3(.00048,.0010,.00048)+wind+vec3(.13,.61,.22)).r;
 float upper=min(315.,ground.x+25.+75.*ground.z+108.*macro);
 float y=p.y-ground.x;
 // Fade through the actual terrain and the undulating inversion top, not a hard altitude cut.
 float shape=smoothstep(-2.,22.,y)*(1.-smoothstep(upper-67.,upper,p.y));
 if(shape<.002&&(uSeaSmoke<.001||p.y>58.))return 0.;
 float n=texture(uMistNoise,p*vec3(.0017,.0038,.0017)+wind*2.4+vec3(.49,.17,.74)).r;
 float grain=uMistDetail>.5?texture(uMistNoise,p*vec3(.0054,.009,.0054)+wind*3.4+vec3(.92,.31,.43)).r:.50;
 float body=smoothstep(.37,.73,macro*.39+n*.45+grain*.16);
 // Cold maritime evaporation fog above mapped salt water only. Independent
 // lower layer, rising wisp columns softened by 3D advection and height falloff.
 float smoke=0.;if(uSeaSmoke>.001&&p.y<58.){vec2 uv=(p.xz-uMistBounds.xy)/uMistBounds.z;
 float ocean=smoothstep(.55,.96,texture2D(uSeaMask,(clamp(uv,0.,1.)*(uMistBounds.w-1.)+.5)/uMistBounds.w).r);
 float wisp=texture(uMistNoise,p*vec3(.0035,.006,.0035)+wind*3.9+vec3(.19,.42,.84)).r;
 float crest=8.+35.*smoothstep(.32,.76,n);float layer=smoothstep(-.8,1.6,p.y)*(1.-smoothstep(crest*.44,crest,p.y));
 smoke=uSeaSmoke*ocean*layer*smoothstep(.35,.72,.55*wisp+.45*n)*.0024;}
 // Real gaps remain: extinction is sparse even in a high basin; no opaque grey sheet.
 return ground.y*shape*uMistStrength*(.055+.945*body)*.00345+smoke;
}
vec3 mistLight(vec3 p,vec3 ray){
 float facing=max(dot(normalize(ray),uMistSun),0.);float day=smoothstep(.025,.16,max(max(uMistSky.r,uMistSky.g),uMistSky.b));
 float sunGlow=pow(facing,12.)*.24+pow(facing,3.)*.10;
 // Real DEM shadow along the low sun direction, softened across the inversion.
 // Two terrain checks on rich quality; one fixed light shaft approximation on phones.
 float horizonBlock=mistTerrain((p+uMistSun*420.).xz).x-(p+uMistSun*420.).y;
 if(uMistDetail>.5)horizonBlock=max(horizonBlock,mistTerrain((p+uMistSun*1120.).xz).x-(p+uMistSun*1120.).y);
 float lit=(1.-smoothstep(-28.,42.,horizonBlock))*smoothstep(-.035,.085,uMistSun.y);
 float shaft=smoothstep(.31,.70,texture(uMistNoise,p*vec3(.00095,.0017,.00095)+mistWind()+vec3(.26,.82,.33)).r);
 float cloud=uMistShaftEnable>.5&&lit>.01&&day>.02&&sunGlow>.001?shaftTransmission(p,uMistSun,uMistTime,uMistCloudBias,uMistDetail):1.;sunGlow*=lit*(.24+1.15*shaft*cloud);
 float shade=.84+.16*texture(uMistNoise,p*vec3(.00061,.0011,.00061)+mistWind()+vec3(.62,.2,.4)).r;
 // Mist is cool when shadowed, warm only in a forward daylight lobe. No luminous night fog.
 return mix(uMistShadow*.83,uMistSky,.57)*shade+mix(vec3(.010,.017,.028),vec3(.55,.42,.28),day)*sunGlow*day;
}
`;
const VERT=`
attribute vec2 aSlice;uniform mat4 uMistProjection,uMistInverseProjection,uMistCameraWorld;varying vec3 vRay;varying vec2 vSlice;
vec3 fogRay(vec2 uv){vec4 v=uMistInverseProjection*vec4(uv,1.,1.);v.xyz/=v.w;return (uMistCameraWorld*vec4(v.xyz/max(.001,-v.z),0.)).xyz;}
void main(){float d=(aSlice.x+aSlice.y)*.5,base=fogRay(vec2(0.)).y,ax=fogRay(vec2(1.,0.)).y-base,ay=fogRay(vec2(0.,1.)).y-base;
 // Each depth slice only covers the screen rectangle whose rays can meet the low inversion.
 // Conservative axis-aligned bounds tolerate camera roll and avoid painting the entire sky.
 float pad=(aSlice.y-aSlice.x)*.5*(abs(base)+abs(ax)+abs(ay));float lo=(-8.-pad-cameraPosition.y)/d-base,hi=(430.+pad-cameraPosition.y)/d-base;vec2 mn=vec2(-1.),mx=vec2(1.);
 if(abs(ax)>.0001){vec2 a=vec2(lo-abs(ay),hi+abs(ay))/ax;mn.x=max(mn.x,min(a.x,a.y));mx.x=min(mx.x,max(a.x,a.y));}
 if(abs(ay)>.0001){vec2 a=vec2(lo-abs(ax),hi+abs(ax))/ay;mn.y=max(mn.y,min(a.x,a.y));mx.y=min(mx.y,max(a.x,a.y));}
 if(any(greaterThanEqual(mn,mx))||lo>abs(ax)+abs(ay)||hi<-abs(ax)-abs(ay)){vRay=vec3(0.);vSlice=aSlice;gl_Position=vec4(2.,2.,2.,1.);return;}
 vec2 uv=mix(mn,mx,position.xy*.5+.5);vRay=fogRay(uv);vSlice=aSlice;vec4 clip=uMistProjection*vec4(0.,0.,-aSlice.x-.01,1.);gl_Position=vec4(uv,clip.z/clip.w,1.); }
`;
const FRAG=`
varying vec3 vRay;varying vec2 vSlice;${FIELD_GLSL}
void main(){float len=length(vRay);vec3 ray=vRay/len;float a=vSlice.x,b=vSlice.y;
 // Analytically truncate the final interval at the sea plane; depth test at its near
 // bound rather than midpoint. The opacity no longer drops a whole slab as water
 // depth traverses the ray sample. On land approximate the hit using the same DEM.
 if(vRay.y<-.0001&&cameraPosition.y>=0.)b=min(b,-cameraPosition.y/vRay.y);
 if(b<=a)discard;
 vec3 p0=cameraPosition+vRay*a,p1=cameraPosition+vRay*b;
 float h0=p0.y-mistTerrain(p0.xz).x,h1=p1.y-mistTerrain(p1.xz).x;
 if(h0>0.&&h1<0.)b=mix(a,b,clamp(h0/max(.001,h0-h1),0.,1.));
 if(b<=a)discard;
 float mid=.5*(a+b),delta=(b-a)*len;vec3 p=cameraPosition+vRay*mid;
 float density=mistDensity(p);if(density<.000002)discard;
 // Fade sheet edges at estimated ground intersection; optically thin contributions
 // make remaining coarse DEM / building depth uncertainty small rather than a band.
 float alpha=1.-exp(-min(.52,density*delta));if(alpha<.0015)discard;
 vec3 color=mistLight(p,ray);
 gl_FragColor=vec4(color,alpha);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`;
function sliceGeometry(count){const g=new T.InstancedBufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3));g.setIndex([0,1,2,0,2,3]);let bounds=new Float32Array(count*2);const near=4,far=7200,curve=3.5;const split=i=>near+(far-near)*Math.pow(i/count,curve);for(let i=0;i<count;i++){bounds[2*i]=split(count-1-i);bounds[2*i+1]=split(count-i)}g.setAttribute('aSlice',new T.InstancedBufferAttribute(bounds,2));g.instanceCount=count;return g;}
function sampleNoise(texture,p){let a=texture.image.data,n=texture.image.width;const cs=p.map(v=>(v-Math.floor(v))*n-.5),idx=cs.map(Math.floor),frac=cs.map((v,i)=>v-idx[i]);const read=(x,y,z)=>a[((z+n)%n*n+(y+n)%n)*n+(x+n)%n]/255;const v=(j,k)=>mix(read(idx[0],idx[1]+j,idx[2]+k),read(idx[0]+1,idx[1]+j,idx[2]+k),frac[0]);return mix(mix(v(0,0),v(1,0),frac[1]),mix(v(0,1),v(1,1),frac[1]),frac[2]);}
export function installValleyMist(scene,atmo){
 const field=makeMistField(),texture=atmo.u.uCloudNoise.value,u={uMistField:{value:field.texture},uSeaMask:{value:field.sea},uSeaSmoke:{value:0},uMistCloudBias:atmo.u.uCloudCoverBias,uMistShaftEnable:atmo.u.uShaftEnable,uMistNoise:{value:texture},uMistBounds:{value:new T.Vector4(EAST_MIN,Z_MIN,SPAN,N)},uMistTime:atmo.u.uTime,uMistStrength:{value:0},uMistDetail:{value:0},uMistSun:atmo.u.uSun,uMistSky:atmo.u.uHorizon,uMistShadow:atmo.u.uShadow,uMistProjection:{value:new T.Matrix4()},uMistInverseProjection:{value:new T.Matrix4()},uMistCameraWorld:{value:new T.Matrix4()}};
 const material=new T.ShaderMaterial({uniforms:u,vertexShader:VERT,fragmentShader:FRAG,transparent:true,depthTest:true,depthWrite:false,side:T.FrontSide});
 const tiers={low:sliceGeometry(12),medium:sliceGeometry(18),high:sliceGeometry(26)},mesh=new T.Mesh(tiers.low,material);mesh.name='Terrain-bound fjord mist';mesh.renderOrder=5;mesh.frustumCulled=false;mesh.visible=false;scene.add(mesh);
 let adapted=0,local=0,last='',tier='low',strength=0,frameTime=.0167,postCooldown=0,postActive=false;const forcedPost=new URLSearchParams(globalThis.location?.search||'').get('fogUltra')==='1';const weatherStrength={clear:.82,overcast:1.25,rain:1.18,snow:.72,storm:1.04};const lightStrength={day:.61,golden:1.18,dusk:1.34,night:1.1,polar:1.1};
 function densityAt(p,time,high=true){const [h,availability,basin]=field.at(p.x,p.z);if(p.y>430||p.y<-5||availability<.012)return 0;const w=[time*.0008,time*.00008,-time*.00053],s=(scale,mult,offset)=>sampleNoise(texture,[p.x*scale[0]+w[0]*mult+offset[0],p.y*scale[1]+w[1]*mult+offset[1],p.z*scale[2]+w[2]*mult+offset[2]]);let macro=s([.00048,.001,.00048],1,[.13,.61,.22]),upper=Math.min(315,h+25+75*basin+108*macro),shape=smooth(-2,22,p.y-h)*(1-smooth(upper-67,upper,p.y));let n=s([.0017,.0038,.0017],2.4,[.49,.17,.74]),grain=high?s([.0054,.009,.0054],3.4,[.92,.31,.43]):.5,body=smooth(.37,.73,.39*macro+.45*n+.16*grain);let smoke=0;if(u.uSeaSmoke.value>.001&&p.y<58){let wisp=s([.0035,.006,.0035],3.9,[.19,.42,.84]),crest=8+35*smooth(.32,.76,n),layer=smooth(-.8,1.6,p.y)*(1-smooth(crest*.44,crest,p.y));smoke=u.uSeaSmoke.value*smooth(.55,.96,field.seaAt(p.x,p.z))*layer*smooth(.35,.72,.55*wisp+.45*n)*.0024;}return availability*shape*strength*(.055+.945*body)*.00345+smoke;}
 function update(camera,dt,detail,enabled,weather,light){const p=camera.position;u.uSeaSmoke.value=enabled&&new URLSearchParams(globalThis.location?.search||'').get('seaSmoke')!=='off'?(weather==='snow'||light==='polar'?1.1:light==='golden'?.23:light==='dusk'?.34:0.):0;strength=enabled?(weatherStrength[weather]||1)*(lightStrength[light]||1):0;const q=camera.quaternion,elev=Math.asin(clamp(2*(q.x*q.w-q.y*q.z),-1,1)),half=Math.atan(Math.tan(camera.fov*Math.PI/360)/Math.max(.01,camera.zoom||1)*Math.hypot(1,camera.aspect));const canSee=p.y<430||elev-half<-.02;
  if(dt>.004){frameTime=mix(frameTime,Math.min(.12,dt),.07);postCooldown=Math.max(0,postCooldown-dt);if(frameTime>.041)postCooldown=3.5;}tier=detail==='high'?(postCooldown>0&&!forcedPost?'medium':'high'):detail==='medium'?'medium':'low';mesh.geometry=tiers[tier];mesh.visible=enabled&&canSee&&p.y<4200;u.uMistStrength.value=strength;u.uMistDetail.value=tier==='high'?1:0;u.uMistProjection.value.copy(camera.projectionMatrix);u.uMistInverseProjection.value.copy(camera.projectionMatrixInverse);camera.updateMatrixWorld();u.uMistCameraWorld.value.copy(camera.matrixWorld);
  // Nearby multiple world samples reduce noise in local illumination as the pilot moves.
  const target=clamp((densityAt(p,u.uMistTime.value)+.35*densityAt({x:p.x,y:p.y+25,z:p.z},u.uMistTime.value))/.0032);local=target;if(last===''){adapted=target;last='init'}else adapted=mix(adapted,target,1-Math.exp(-Math.max(0,dt)/(target>adapted?1.35:2.7)));
  return {local,adapted,exposure:1.02+.10*adapted};}
 const api={mesh,uniforms:u,update,densityAt,wantPost:()=>tier==='high'&&mesh.visible&&(postCooldown<=0||forcedPost),setPostActive:v=>postActive=!!v,info:()=>({enabled:mesh.visible,tier,slices:postActive?0:mesh.geometry.instanceCount,draws:mesh.visible?1:0,local,adapted,strength,postActive,postCooldown,seaSmoke:u.uSeaSmoke.value,field:{size:N,spacing:STEP,span:SPAN,origin:[EAST_MIN,Z_MIN]},cloudGapLighting:u.uMistShaftEnable.value>.5,render:postActive?'quarter-resolution 28-step depth-aware march':'depth-tested view-ray slices; world-anchored density'})};scene.userData.valleyMist=api;return api;
}

// True ray march, for the optional HDR/high post path. Sample scene depth so all
// surfaces clip fog continuously; 28 stratified samples at quarter width/height.
const RAY_VERT=`varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`;
const RAY_FRAG=`
varying vec2 vUv;uniform sampler2D uMistSceneDepth;uniform mat4 uMistInverseProjection,uMistCameraWorld;uniform vec3 uMistCameraPosition;
${FIELD_GLSL}
float mistHash(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
void main(){vec4 v=uMistInverseProjection*vec4(vUv*2.-1.,1.,1.);vec3 rayNorm=normalize(v.xyz/v.w);vec3 ray=normalize((uMistCameraWorld*vec4(rayNorm,0.)).xyz);float d=texture2D(uMistSceneDepth,vUv).r;
 vec4 hit=uMistInverseProjection*vec4(vUv*2.-1.,d*2.-1.,1.);float maxDistance=min(7500.,length(hit.xyz/max(abs(hit.w),.00001)));
 float a=0.,b=maxDistance,yy=uMistCameraPosition.y;
 if(abs(ray.y)>.0001){float t0=(-8.-yy)/ray.y,t1=(430.-yy)/ray.y;a=max(0.,min(t0,t1));b=min(b,max(t0,t1));}else if(yy>430.||yy<-8.)b=-1.;
 if(b<=a){gl_FragColor=vec4(0.);return;}
 vec3 accum=vec3(0.);float trans=1.;float jitter=.28+.44*mistHash(gl_FragCoord.xy);const int STEPS=28;
 for(int i=0;i<STEPS;i++){
  // Concentrate samples near the pilot, not wasted uniformly through kilometres of clear air.
  float u=float(i)/float(STEPS),v=float(i+1)/float(STEPS),t0=mix(a,b,u*u),t1=mix(a,b,v*v),t=mix(t0,t1,jitter);vec3 p=uMistCameraPosition+ray*t;
  float density=mistDensity(p);if(density>.000002){float alpha=1.-exp(-density*(t1-t0));accum+=mistLight(p,ray)*alpha*trans;trans*=1.-alpha;}if(trans<.022)break;
 }
 gl_FragColor=vec4(accum,1.-trans);
}`;
export const MIST_COMPOSITE_GLSL=`
uniform sampler2D uValleyMist,uValleyDepth;uniform vec2 uValleyPixel;uniform float uValleyActive;uniform vec2 uValleyNearFar;
float valleyViewZ(float d){return (uValleyNearFar.x*uValleyNearFar.y)/max(.0001,uValleyNearFar.y-d*(uValleyNearFar.y-uValleyNearFar.x));}
vec3 applyValleyMist(vec2 uv,vec3 scene){
 if(uValleyActive<.5)return scene;
 // Joint bilateral upsample avoids fog halos over the near aircraft, mountain silhouettes and trees.
 float z=valleyViewZ(texture2D(uValleyDepth,uv).r);vec2 p=uv/uValleyPixel-.5,i=floor(p),f=fract(p);float weight=0.;vec4 fog=vec4(0.),fallback=vec4(0.);
 for(int sy=0;sy<2;sy++)for(int sx=0;sx<2;sx++){
  vec2 k=vec2(float(sx),float(sy)),coord=(i+k+.5)*uValleyPixel;float dd=valleyViewZ(texture2D(uValleyDepth,coord).r),bilinear=mix(1.-f.x,f.x,k.x)*mix(1.-f.y,f.y,k.y);float w=bilinear*exp(-abs(z-dd)/max(7.,z*.04));
  vec4 a=texture2D(uValleyMist,coord);fog+=a*w;weight+=w;
  // If every quarter texel straddles a far silhouette, don't suddenly remove fog.
  // Convert to optical depth and shorten it proportionally for a genuinely nearer
  // foreground. Near aircraft stay clear; distant mountains no longer get hard gaps.
  float ratio=clamp(z/max(1.,dd),0.,1.),alpha=1.-pow(max(.001,1.-a.a),ratio);
  fallback+=vec4(a.rgb*alpha/max(.0001,a.a),alpha)*bilinear;
 }
 fog=mix(fallback,fog/max(.000001,weight),smoothstep(.001,.035,weight));return scene*(1.-fog.a)+fog.rgb;
}
`;
export function createValleyMistPost(renderer,mist){
 let target=null;const uniforms={...mist.uniforms,uMistSceneDepth:{value:null},uMistCameraPosition:{value:new T.Vector3()}},material=new T.ShaderMaterial({uniforms,vertexShader:RAY_VERT,fragmentShader:RAY_FRAG,depthTest:false,depthWrite:false,toneMapped:false}),geometry=new T.PlaneGeometry(2,2),quad=new T.Mesh(geometry,material),scene=new T.Scene(),camera=new T.Camera();quad.frustumCulled=false;scene.add(quad);
 const composite={uValleyMist:{value:null},uValleyDepth:{value:null},uValleyPixel:{value:new T.Vector2(1,1)},uValleyActive:{value:0},uValleyNearFar:{value:new T.Vector2(.42,65000)}};
 function release(){if(target){target.dispose();target=null;composite.uValleyMist.value=null;}}
 function disable(){composite.uValleyActive.value=0;release();}
 function render(depth,cam,w,h,baseRender){if(!depth||!mist.mesh.visible){disable();return false;}const qw=Math.max(1,Math.ceil(w*.25)),qh=Math.max(1,Math.ceil(h*.25));if(!target){target=new T.WebGLRenderTarget(qw,qh,{type:T.HalfFloatType,format:T.RGBAFormat,depthBuffer:false,stencilBuffer:false,minFilter:T.NearestFilter,magFilter:T.NearestFilter,generateMipmaps:false});target.texture.colorSpace=T.LinearSRGBColorSpace;}else if(target.width!==qw||target.height!==qh)target.setSize(qw,qh);
  uniforms.uMistSceneDepth.value=depth;uniforms.uMistCameraPosition.value.copy(cam.position);composite.uValleyMist.value=target.texture;composite.uValleyDepth.value=depth;composite.uValleyPixel.value.set(1/qw,1/qh);composite.uValleyNearFar.value.set(cam.near,cam.far);
  renderer.setRenderTarget(target);baseRender(scene,camera);composite.uValleyActive.value=1;return true;}
 return {uniforms:composite,render,disable,dispose(){disable();material.dispose();geometry.dispose()}};
}
