// Experimental local indirect illumination, actual sun-view scene geometry (not a shader-name stub).
// Expensive, opt-in: one 64x64 three-attachment reflective shadow map; CPU radiance voxelization,
// scalar diffusion through unoccupied cells, and six-direction voxel-traced irradiance probes.
// The receiver can sample each real pipeline separately or combine normalized contributions.
import * as T from './vendor/three.module.min.js';
const N=20,SIZE=64,SPAN=1200,YSPAN=700,MODE={off:0,rsm:1,lpv:2,ddgi:3,voxel:4,all:5},clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const ix=(x,y,z)=>x+N*(y+N*z),inside=(x,y,z)=>x>=0&&x<N&&y>=0&&y<N&&z>=0&&z<N;
const dirs=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
const rays=[...dirs,...[-1,1].flatMap(x=>[-1,1].flatMap(y=>[-1,1].map(z=>[x/Math.sqrt(3),y/Math.sqrt(3),z/Math.sqrt(3)])))];
const mkFloat=()=>new Float32Array(N*N*N*3),newVolume=()=>new Uint8Array(N*N*N*4);
function volume(mip=false){const t=new T.Data3DTexture(newVolume(),N,N,N);t.format=T.RGBAFormat;t.type=T.UnsignedByteType;t.minFilter=mip?T.LinearMipmapLinearFilter:T.LinearFilter;t.magFilter=T.LinearFilter;t.wrapS=t.wrapT=t.wrapR=T.ClampToEdgeWrapping;t.generateMipmaps=mip;t.unpackAlignment=1;t.needsUpdate=true;return t}
const VERT=`
out vec3 vPos;out vec3 vTint;
uniform vec3 uBase;
void main(){vec4 p=modelMatrix*vec4(position,1.);vPos=p.xyz;vTint=uBase;
#ifdef USE_COLOR
vTint*=color;
#endif
gl_Position=projectionMatrix*viewMatrix*p;}`;
const FRAG=`
in vec3 vPos;in vec3 vTint;
uniform vec3 uOrigin,uExtent,uLightDir,uLightColor;
layout(location=0) out vec4 positionOut;
layout(location=1) out vec4 normalOut;
layout(location=2) out vec4 fluxOut;
void main(){vec3 p=(vPos-uOrigin)/uExtent;if(any(lessThan(p,vec3(0.)))||any(greaterThan(p,vec3(1.))))discard;
vec3 n=normalize(cross(dFdx(vPos),dFdy(vPos)));if(dot(n,uLightDir)<0.)n=-n;
float lam=max(0.,dot(n,uLightDir));positionOut=vec4(p,1.);normalOut=vec4(n*.5+.5,1.);
fluxOut=vec4(clamp(vTint*uLightColor*lam*.24,0.,1.),1.);}
`;

// Public deterministic CPU step. Source is the GPU readback of actual captured positions,
// normals and flux. Receiver leakage is bounded by a terrain-solid occupancy mask.
export function buildRadianceVolumes({positions,normals,flux,origin,extent,groundHeight,mode='all'}){
 const probeOnly=mode==='ddgi';
 const cells=N*N*N,occ=new Uint8Array(cells),hits=new Uint16Array(cells),emission=mkFloat(),surface=new Uint8Array(cells),seed=mkFloat();
 let occupied=0,surfels=0,emitting=0,maxFlux=0;
 for(let z=0;z<N;z++)for(let x=0;x<N;x++){
  const wx=origin[0]+(x+.5)/N*extent[0],wz=origin[2]+(z+.5)/N*extent[2],ground=groundHeight(wx,wz);
  if(!Number.isFinite(ground))continue;
  for(let y=0;y<N;y++)if(origin[1]+(y+.5)/N*extent[1]<ground-.15*extent[1]/N)occ[ix(x,y,z)]=1;
 }
 for(let j=0;j<positions.length;j+=4){
  if(!positions[j+3]||!flux[j+3])continue;
  let x=clamp(Math.floor(positions[j]/255*N),0,N-1),y=clamp(Math.floor(positions[j+1]/255*N),0,N-1),z=clamp(Math.floor(positions[j+2]/255*N),0,N-1);
  const k=ix(x,y,z),q=k*3;hits[k]++;surface[k]=occ[k]=1;surfels++;
  for(let c=0;c<3;c++)emission[q+c]+=flux[j+c]/255*4;
  if(probeOnly)continue; // DDGI does not read LPV seed/cells.
  // Seed incident radiant flux on the outward-facing neighboring air voxel;
  // this genuine normal determines direction of its first diffuse injection.
  let n=[normals[j]/127.5-1,normals[j+1]/127.5-1,normals[j+2]/127.5-1],a=n.map(Math.abs),m=a[0]>a[1]?(a[0]>a[2]?0:2):(a[1]>a[2]?1:2);
  let xyz=[x,y,z];xyz[m]+=n[m]>0?1:-1;if(!inside(...xyz))continue;
  const t=ix(...xyz)*3;for(let c=0;c<3;c++)seed[t+c]+=flux[j+c]/255*4*.18;
 }
 for(let k=0;k<cells;k++){if(occ[k])occupied++;if(hits[k]){emitting++;for(let c=0;c<3;c++){emission[k*3+c]/=hits[k];maxFlux=Math.max(maxFlux,emission[k*3+c])}}for(let c=0;c<3;c++)seed[k*3+c]=occ[k]?0:Math.min(seed[k*3+c],.9)}
 // Six-neighbor, occupancy-masked Jacobi diffuse transfer. This is a scalar LPV-style
 // transport approximation, not a fully directional high-order spherical harmonic LPV.
 let front=seed.slice(),back=mkFloat();
 for(let bounce=0;bounce<(probeOnly?0:5);bounce++){
  back.fill(0);
  for(let z=1;z<N-1;z++)for(let y=1;y<N-1;y++)for(let x=1;x<N-1;x++){
   const k=ix(x,y,z),q=k*3;if(occ[k])continue;
   for(let c=0;c<3;c++){let s=0;for(const [dx,dy,dz] of dirs)s+=front[ix(x+dx,y+dy,z+dz)*3+c];back[q+c]=Math.min(1.6,seed[q+c]+s*.107);}
  }
  [front,back]=[back,front];
 }
 // Dynamic local irradiance probes. Trace 14 explicit voxel rays per open probe,
 // stopping at actual scene occupancy; retain mean radiance and bent-light moment.
 const probe=mkFloat(),moment=mkFloat();let probeRays=0,probeHits=0;
 for(let z=0;z<N;z++)for(let y=0;y<N;y++)for(let x=0;x<N;x++){
  let k=ix(x,y,z);if(occ[k])continue;const q=k*3;let weight=0;
  for(const d of rays){probeRays++;for(let t=1;t<10;t++){
    const xx=Math.floor(x+.5+d[0]*t),yy=Math.floor(y+.5+d[1]*t),zz=Math.floor(z+.5+d[2]*t);
    if(!inside(xx,yy,zz))break;let h=ix(xx,yy,zz);if(!occ[h])continue;probeHits++;
    const f=1/(1+.2*t*t),r=emission[h*3],g=emission[h*3+1],b=emission[h*3+2],l=(r+g+b)/3*f;
    probe[q]+=r*f;probe[q+1]+=g*f;probe[q+2]+=b*f;moment[q]+=d[0]*l;moment[q+1]+=d[1]*l;moment[q+2]+=d[2]*l;weight+=l;break;
  }}
  for(let c=0;c<3;c++){probe[q+c]/=rays.length*.32;moment[q+c]=weight>1e-7?moment[q+c]/weight:0}
 }
 const vox=newVolume(),lpv=newVolume(),pr=newVolume(),dir=newVolume(),enc=v=>Math.round(clamp(v/2,0,1)*255);
 let activeLPV=0,activeProbe=0;
 for(let k=0;k<cells;k++){
  if(!probeOnly&&!occ[k]&&front[k*3]+front[k*3+1]+front[k*3+2]>.001)activeLPV++;
  if(!occ[k]&&probe[k*3]+probe[k*3+1]+probe[k*3+2]>.001)activeProbe++;
  for(let c=0;c<3;c++){let q=k*3+c,j=k*4+c;
    if(!probeOnly){vox[j]=enc(emission[q]);lpv[j]=enc(front[q]);}pr[j]=enc(probe[q]);dir[j]=Math.round(clamp(moment[q]*.5+.5,0,1)*255);
  }
  if(!probeOnly){vox[k*4+3]=occ[k]?255:0;lpv[k*4+3]=occ[k]?0:255;}pr[k*4+3]=occ[k]?0:255;dir[k*4+3]=255;
 }
 return{vox,lpv,pr,dir,stats:{surfels,occupied,emitting,maxFlux,activeLPV,activeProbe,probeRays,probeHits}};
}
const RECEIVER=`
uniform int uGI;
uniform vec3 uGIOrigin,uGIExtent;
uniform mat4 uGILightVP;
uniform sampler2D uGIPos,uGINormal,uGIFlux;
uniform highp sampler3D uGIVoxel,uGILPV,uGIProbe,uGIDir;
varying vec3 vGIWorld;
float giBound(vec3 p){return smoothstep(.0,.1,min(min(min(p.x,p.y),p.z),min(min(1.-p.x,1.-p.y),1.-p.z)));}
vec3 giRsm(vec3 p,vec3 n){
 vec4 q=uGILightVP*vec4(p,1.);vec2 uv=q.xy/q.w*.5+.5;
 if(any(lessThan(uv,vec2(.02)))||any(greaterThan(uv,vec2(.98))))return vec3(0.);
 vec3 rad=vec3(0.);for(int i=0;i<12;i++){
 float k=float(i)+.5,a=k*2.39996323,r=sqrt(k/12.)*.085;vec2 s=uv+vec2(cos(a),sin(a))*r;
 vec4 vp=texture(uGIPos,s);if(vp.a<.5)continue;
 vec3 d=uGIOrigin+vp.rgb*uGIExtent-p;float d2=dot(d,d);if(d2<8.||d2>160000.)continue;
 vec3 l=normalize(d),sn=normalize(texture(uGINormal,s).rgb*2.-1.);
 float w=max(0.,dot(n,l))*max(0.,dot(sn,-l))*min(1.,800./d2);
 rad+=texture(uGIFlux,s).rgb*4.*w;
 }return rad*.20;
}
vec3 giCone(vec3 p,vec3 axis){
 vec3 rad=vec3(0.);float trans=1.;
 for(int k=0;k<5;k++){float t=float(k)+.8,lod=clamp(log2(1.+t*.9),0.,3.);
  vec3 q=p+axis*t/20.;float edge=giBound(q);if(edge<=0.)break;
  vec4 r=textureLod(uGIVoxel,q,lod);rad+=r.rgb*2.*trans*edge*.52;trans*=1.-clamp(r.a*.83,0.,.95);if(trans<.08)break;
 }return rad;
}
vec3 giVoxel(vec3 p,vec3 normal){
 vec3 axis=normalize(normal/uGIExtent),r=normalize(cross(axis,abs(axis.y)>.9?vec3(1.,0.,0.):vec3(0.,1.,0.))),u=normalize(cross(axis,r));
 // Anisotropic grid: scale world normal to the local normalized voxel coordinate.
 return (giCone(p,axis)+giCone(p,normalize(axis+r*.78))+giCone(p,normalize(axis-r*.78))+giCone(p,normalize(axis+u*.78))+giCone(p,normalize(axis-u*.78)))*.2;
}
vec3 giIrradiance(vec3 p,vec3 n){
 vec3 uv=(p-uGIOrigin)/uGIExtent,qp=uv+normalize(n/uGIExtent)*.027;
 float edge=giBound(qp);if(edge<=0.)return vec3(0.);
 vec3 r=vec3(0.);if(uGI==1||uGI==5)r+=giRsm(p,n);
 if(uGI==2||uGI==5)r+=texture(uGILPV,qp).rgb*2.*.35;
 if(uGI==3||uGI==5){vec3 d=texture(uGIDir,qp).rgb*2.-1.;
  r+=texture(uGIProbe,qp).rgb*2.*max(.15,.55+.45*dot(n,d));}
 if(uGI==4||uGI==5)r+=giVoxel(qp,n);
 return min(vec3(.85),r*edge*(uGI==5?.40:1.));
}
`;
export function installIndirectLighting(renderer,atmo,{terrain=null,roots=[],groundHeight=(x,z)=>0}={}){
 const uniforms={uGI:{value:0},uGIOrigin:{value:new T.Vector3()},uGIExtent:{value:new T.Vector3(SPAN,YSPAN,SPAN)},uGILightVP:{value:new T.Matrix4()},uGIPos:{value:null},uGINormal:{value:null},uGIFlux:{value:null},uGIVoxel:{value:null},uGILPV:{value:null},uGIProbe:{value:null},uGIDir:{value:null}};
 const stats={mode:'off',active:false,updates:0,receiverMaterials:0,captureMeshes:0,reason:'disabled'};
 let rt=null,voxel=null,lpv=null,pr=null,di=null;const capScene=new T.Scene(),lightCam=new T.OrthographicCamera(-SPAN*.72,SPAN*.72,SPAN*.72,-SPAN*.72,1,3500);
 const cu={uOrigin:uniforms.uGIOrigin,uExtent:uniforms.uGIExtent,uLightDir:{value:new T.Vector3()},uLightColor:{value:new T.Vector3()},uBase:{value:new T.Color()}};
 const mats=[false,true].map(vertexColors=>new T.ShaderMaterial({vertexColors,glslVersion:T.GLSL3,uniforms:cu,vertexShader:VERT,fragmentShader:FRAG,side:T.DoubleSide,depthTest:true,depthWrite:true}));
 const patched=new Map(),sourceSet=new Set(),meshCache=new WeakMap(),tmp=new T.Vector3(),last=new T.Vector3(Infinity,Infinity,Infinity),lastSun=new T.Vector3(),clear=new T.Color();
 let lastTime=-Infinity,lastMode='off',lastWeather='';
 function alloc(){
  if(rt)return;
  rt=new T.WebGLRenderTarget(SIZE,SIZE,{count:3,format:T.RGBAFormat,type:T.UnsignedByteType,minFilter:T.NearestFilter,magFilter:T.NearestFilter,depthBuffer:true,stencilBuffer:false});
  for(const t of rt.textures){t.colorSpace=T.NoColorSpace;t.generateMipmaps=false;}
  voxel=volume(true);lpv=volume();pr=volume();di=volume();
  uniforms.uGIPos.value=rt.textures[0];uniforms.uGINormal.value=rt.textures[1];uniforms.uGIFlux.value=rt.textures[2];
  uniforms.uGIVoxel.value=voxel;uniforms.uGILPV.value=lpv;uniforms.uGIProbe.value=pr;uniforms.uGIDir.value=di;
 }
 function patch(m){
  if(!m||patched.has(m)||!m.isMeshStandardMaterial||m.transparent)return;
  const prev=m.onBeforeCompile,originalKey=m.customProgramCacheKey,key=originalKey.call(m);
  const giKey=()=>key+'|indirect-local-rsm-v12';
  const giHook=function(s,r){prev.call(this,s,r);Object.assign(s.uniforms,uniforms);
   s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vGIWorld;').replace('#include <worldpos_vertex>',`#include <worldpos_vertex>
vec4 giPos=vec4(transformed,1.);
#ifdef USE_INSTANCING
giPos=instanceMatrix*giPos;
#endif
vGIWorld=(modelMatrix*giPos).xyz;`);
   s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\n'+RECEIVER)
    .replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
if(uGI>0){vec3 giNormal=normalize(inverseTransformDirection(normal,viewMatrix));reflectedLight.indirectDiffuse+=giIrradiance(vGIWorld,giNormal)*diffuseColor.rgb*.31830988618;}`);
  };
  patched.set(m,{prev,originalKey,giHook,giKey});stats.receiverMaterials=patched.size;
  m.onBeforeCompile=giHook;m.customProgramCacheKey=giKey;m.needsUpdate=true;
 }
 function unpatch(){
  // The owning renderer disables downstream shader wrappers (e.g. CSM) first.
  // If a third-party callback is nevertheless still layered on us, never clobber
  // it. Report the blocked restore and retry after it has removed its own hook.
  let conflicts=0;for(const [m,p] of patched){
   if(m.onBeforeCompile!==p.giHook||m.customProgramCacheKey!==p.giKey){conflicts++;continue;}
   m.onBeforeCompile=p.prev;m.customProgramCacheKey=p.originalKey;m.needsUpdate=true;patched.delete(m);
  }
  stats.receiverMaterials=patched.size;stats.restorePending=conflicts;
 }
 function source(o){
  if(!o?.isMesh||o.isInstancedMesh||o.isSkinnedMesh||!o.geometry?.attributes?.position||Array.isArray(o.material)||o.material?.transparent||!o.material?.isMeshStandardMaterial)return;
  patch(o.material);sourceSet.add(o);
 }
 function populate(camera){
  sourceSet.clear();for(const r of roots)r?.traverse?.(source);
  for(const e of terrain?.map?.values?.()||[])source(e.mesh);
  for(const s of terrain?.baseSectors||[])source(s.mesh);
  // All source meshes are actual geometry. Copy only references and transform; don't duplicate payload.
  capScene.clear();
  for(const o of sourceSet){
   let visible=true;for(let p=o;p;p=p.parent)if(!p.visible){visible=false;break;}if(!visible)continue;o.updateWorldMatrix(true,false);
   if(!o.geometry.boundingSphere)o.geometry.computeBoundingSphere();
   const b=o.geometry.boundingSphere;if(!b)continue;tmp.copy(b.center).applyMatrix4(o.matrixWorld);const radius=b.radius*o.matrixWorld.getMaxScaleOnAxis();if(tmp.distanceTo(camera.position)>SPAN*1.8+radius)continue;
   let q=meshCache.get(o);if(!q){q=new T.Mesh(o.geometry,mats[Number(!!(o.geometry.attributes.color&&o.material.vertexColors))]);q.matrixAutoUpdate=false;q.frustumCulled=true;q.onBeforeRender=()=>{cu.uBase.value.copy(o.material.color||new T.Color(1,1,1));q.material.uniformsNeedUpdate=true;};meshCache.set(o,q);}
   q.matrix.copy(o.matrixWorld);capScene.add(q);
  }
  stats.captureMeshes=capScene.children.length;
 }
 function reset(reason){uniforms.uGI.value=0;stats.active=false;stats.reason=reason;}
 function update(camera,mode='off'){
  mode=MODE[mode]===undefined?'off':mode;stats.mode=mode;
  if(mode==='off'){reset('disabled');unpatch();capScene.clear();sourceSet.clear();Object.assign(stats,{captureMeshes:0,updates:0,surfels:0,occupied:0,emitting:0,maxFlux:0,activeLPV:0,activeProbe:0,probeRays:0,probeHits:0,ms:0});if(stats.restorePending)stats.reason='disabled; waiting for outer shader hook restore';lastMode='off';lastTime=-Infinity;return;}
  const sun=atmo.u.uSun.value;
  if(!renderer.capabilities.isWebGL2&&renderer.capabilities.isWebGL2!==undefined){reset('WebGL2 unavailable');return;}
  if(atmo.sun.intensity<.035||sun.y<.015){reset('sun/moon below useful bounce threshold');lastMode=mode;return;}
  const now=performance.now(),x=Math.round(camera.position.x/220)*220,z=Math.round(camera.position.z/220)*220,g=groundHeight(x,z),y=Math.round((Number.isFinite(g)?g:0)/100)*100-90;
  tmp.set(x,y,z);if(camera.position.y>y+YSPAN+320){reset('above local GI volume');return;}
  const changed=last.distanceTo(tmp)>100||lastSun.angleTo(sun)>.055||mode!==lastMode||atmo.weather!==lastWeather;
  if(!changed&&now-lastTime<1500){uniforms.uGI.value=MODE[mode];stats.active=stats.updates>0;return;}
  try{
   alloc();last.copy(tmp);lastSun.copy(sun);lastMode=mode;lastWeather=atmo.weather;lastTime=now;
   uniforms.uGIOrigin.value.set(x-SPAN/2,y,z-SPAN/2);cu.uLightDir.value.copy(sun);cu.uLightColor.value.set(atmo.sun.color.r,atmo.sun.color.g,atmo.sun.color.b).multiplyScalar(atmo.sun.intensity);
   lightCam.position.set(x,y+YSPAN*.5,z).addScaledVector(sun,1700);lightCam.up.set(0,1,0);if(Math.abs(sun.y)>.98)lightCam.up.set(0,0,1);lightCam.lookAt(x,y+YSPAN*.5,z);lightCam.updateMatrixWorld(true);uniforms.uGILightVP.value.multiplyMatrices(lightCam.projectionMatrix,lightCam.matrixWorldInverse);
   populate(camera);
   const previous=renderer.getRenderTarget(),color=renderer.getClearColor(clear).clone(),alpha=renderer.getClearAlpha(),auto=renderer.autoClear,viewport=renderer.getViewport(new T.Vector4()),scissor=renderer.getScissor(new T.Vector4()),scissorTest=renderer.getScissorTest();
   try{renderer.setRenderTarget(rt);renderer.setScissorTest(false);renderer.setClearColor(0,0);renderer.autoClear=true;renderer.clear(true,true,true);renderer.render(capScene,lightCam);}
   finally{renderer.setRenderTarget(previous);renderer.setClearColor(color,alpha);renderer.autoClear=auto;renderer.setViewport(viewport);renderer.setScissor(scissor);renderer.setScissorTest(scissorTest);}
   const raw=Array.from({length:3},()=>new Uint8Array(SIZE*SIZE*4));
   for(let i=0;i<3;i++)renderer.readRenderTargetPixels(rt,0,0,SIZE,SIZE,raw[i],undefined,i);
   const v=buildRadianceVolumes({positions:raw[0],normals:raw[1],flux:raw[2],origin:uniforms.uGIOrigin.value.toArray(),extent:uniforms.uGIExtent.value.toArray(),groundHeight,mode});
   for(const [t,a] of (mode==='ddgi'?[[pr,v.pr],[di,v.dir]]:[[voxel,v.vox],[lpv,v.lpv],[pr,v.pr],[di,v.dir]])){t.image.data.set(a);t.needsUpdate=true;}
   Object.assign(stats,v.stats,{updates:stats.updates+1,active:v.stats.surfels>0,reason:'actual RSM + local 3D volume',captureSize:SIZE,grid:N,ms:performance.now()-now});
   uniforms.uGI.value=stats.active?MODE[mode]:0;
  }catch(e){reset('GI capture failed: '+String(e?.message||e));}
 }
 return{update,info:()=>({...stats}),dispose(){reset('disposed');unpatch();capScene.clear();sourceSet.clear();rt?.dispose();voxel?.dispose();lpv?.dispose();pr?.dispose();di?.dispose();for(const m of mats)m.dispose();}};
}
