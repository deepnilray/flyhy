// Optional actual cascaded shadow maps using the matching Three r183 MIT CSM add-on.
// The default V11 PCF/VSM path is untouched. A separate alternative mode owns
// scene directional-light shadow slots while selected, and restores all hooks.
import * as T from './vendor/three.module.min.js';
import {alignParallelLight} from './parallel-sun.js';
import {CSM} from './vendor/csm/CSM.js';
const savedChunk={lights_fragment_begin:T.ShaderChunk.lights_fragment_begin,lights_pars_begin:T.ShaderChunk.lights_pars_begin};
export function installCascadedShadows(renderer,scene,atmo){
 let csm=null,materials=new Map(),lastCamSignature='',stamp=-Infinity,stats={active:false,cascades:0,updates:0,reason:'disabled'},oldParent=null;
 const tmp=new T.Vector3();
 function eligible(m){return m&&(m.isMeshStandardMaterial||m.isMeshPhysicalMaterial||m.isMeshPhongMaterial||m.isMeshLambertMaterial)&&!m.transparent;}
 function collect(){
  scene.traverse(o=>{if(!o.isMesh||!o.visible)return;for(const m of Array.isArray(o.material)?o.material:[o.material]){
   if(!eligible(m))continue;
   o.receiveShadow=true;
   if(!o.name?.includes('sky')&&!o.userData?.noShadow)o.castShadow=true;
   if(materials.has(m))continue;
   const old={hook:m.onBeforeCompile,key:m.customProgramCacheKey,defines:m.defines?{...m.defines}:null};
   csm.setupMaterial(m);const hook=m.onBeforeCompile;
   m.onBeforeCompile=function(shader,r){old.hook?.call(this,shader,r);hook.call(this,shader,r);};
   // Material keys must preserve PBR/terrain custom variant distinctions.
   m.customProgramCacheKey=function(){return (old.key?.call(this)||'')+'|flyhy-csm-v1';};
   materials.set(m,old);m.needsUpdate=true;
  }});
 }
 function enable(cam){
  oldParent=atmo.sun.parent;
  oldParent?.remove(atmo.sun); // preserve actual solar state and procedural uniforms
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;renderer.shadowMap.autoUpdate=false;
  const dir=atmo.u.uSun.value.clone().normalize().negate();
  csm=new CSM({camera:cam,parent:scene,cascades:3,maxFar:3200,mode:'practical',shadowMapSize:1024,shadowBias:-.000095,lightDirection:dir,lightIntensity:atmo.sun.intensity,lightNear:1,lightFar:9500,lightMargin:1800});
  csm.fade=true;
  for(const l of csm.lights){l.shadow.normalBias=.12;l.shadow.radius=2;l.shadow.autoUpdate=false;l.color.copy(atmo.sun.color);}
  csm.updateFrustums();collect();stamp=-Infinity;
 }
 function disable(){
  if(!csm)return;
  csm.remove();
  for(const l of csm.lights){l.shadow.map?.dispose();l.shadow.mapPass?.dispose();l.dispose?.();}
  csm.dispose();
  for(const [m,old]of materials){m.onBeforeCompile=old.hook;m.customProgramCacheKey=old.key;if(old.defines)m.defines=old.defines;else delete m.defines;m.needsUpdate=true;}
  materials.clear();csm=null;
  Object.assign(T.ShaderChunk,savedChunk);
  (oldParent||scene).add(atmo.sun);
  atmo.sun.target.position.set(0,0,0);alignParallelLight(atmo.sun,atmo.u.uSun.value,8000);
  stats.active=false;stats.cascades=0;stats.reason='disabled';
 }
 function update(camera,quality,mode){
  const wanted=quality==='ultra'&&mode==='cascaded'&&atmo.sun.intensity>.075&&Math.abs(atmo.u.uSun.value.y)>.04;
  if(!wanted){disable();return false;}
  if(!csm)enable(camera);
  csm.camera=camera;tmp.copy(atmo.u.uSun.value).normalize().negate();csm.lightDirection.copy(tmp);
  const sig=[camera.fov,camera.aspect,camera.near,camera.far,camera.zoom].join('|');
  if(sig!==lastCamSignature){lastCamSignature=sig;csm.updateFrustums();stamp=-Infinity;}
  collect();
  for(const l of csm.lights){l.intensity=atmo.sun.intensity;l.color.copy(atmo.sun.color);}
  csm.update();
  for(const l of csm.lights){l.updateMatrixWorld();l.target.updateMatrixWorld();}
  const now=performance.now();
  if(now-stamp>80){for(const l of csm.lights)l.shadow.needsUpdate=true;renderer.shadowMap.needsUpdate=true;stamp=now;stats.updates++;}
  stats.active=true;stats.cascades=3;stats.mapSize=1024;stats.maxFar=3200;stats.breaks=csm.breaks.slice();stats.reason='three true cascade maps + soft fade';stats.materials=materials.size;return true;
 }
 return {update,disable,info:()=>({...stats}),dispose:disable};
}
