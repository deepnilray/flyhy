// Real localized directional shadow maps for the Ultra effect preset.
// Coarse DEM horizon shadow remains active in every preset.
import * as T from './vendor/three.module.min.js';
import {alignParallelLight} from './parallel-sun.js';
export function installUltraShadows(renderer,scene,atmo,{terrain,casters=[],receivers=[]}={}){
 const light=atmo.sun,sm=renderer.shadowMap;
 if(!sm||!light)return {update(){},info:()=>({active:false,reason:'unsupported'})};
 sm.enabled=true;sm.type=T.PCFShadowMap;sm.autoUpdate=false;light.shadow.autoUpdate=false;
 // Fade the local directional map at its border rather than let a sharp
 // rectangle move through a hillside. Point-light shadow directions untouched.
 const chunk=T.ShaderChunk.shadowmap_pars_fragment;
 if(!chunk.includes('flyhyMapEdge')){
  const split=chunk.indexOf('#if NUM_POINT_LIGHT_SHADOWS > 0',chunk.indexOf('float getShadow('));
  if(split>0){const head=chunk.slice(0,split).replace(/return mix\( 1.0, shadow, shadowIntensity \);/g,'float flyhyMapEdge=smoothstep(0.0,0.075,min(min(shadowCoord.x,1.0-shadowCoord.x),min(shadowCoord.y,1.0-shadowCoord.y))); return mix(1.0,shadow,shadowIntensity*flyhyMapEdge);');T.ShaderChunk.shadowmap_pars_fragment=head+chunk.slice(split);}
 }
 const target=light.target;scene.add(target);const dir=new T.Vector3();
 let active=false,technique='pcf',stamp=-Infinity,lastX=Infinity,lastZ=Infinity,lastSun=new T.Vector3(),stats={active:false,reason:'quality',size:0,span:0,updates:0};
 const setMesh=(o,cast,receive)=>{if(!o?.isMesh)return;if(Array.isArray(o.material))return;const m=o.material;if(!m||m.transparent||m.isShaderMaterial||m.isMeshBasicMaterial)return;o.castShadow=cast;o.receiveShadow=receive;};
 for(const o of casters)o?.traverse?.(m=>setMesh(m,true,true));for(const o of receivers)o?.traverse?.(m=>setMesh(m,false,true));
 function update(f,cam,quality,ground,dt,choice='pcf'){
  const now=performance.now();dir.copy(atmo.u.uSun.value).normalize();const agl=Math.max(0,f.y-ground);
  const wanted=['high','ultra'].includes(quality)&&agl<1200&&Math.abs(dir.y)>.05&&light.intensity>.08;
  if(!wanted){if(active){light.castShadow=false;sm.needsUpdate=false;active=false;target.position.set(0,0,0);alignParallelLight(light,dir,8000);if(light.shadow.map){light.shadow.map.dispose();light.shadow.map=null;}}stats.active=false;stats.reason=!['high','ultra'].includes(quality)?'quality':agl>=1200?'altitude':'sun';return;}
  // Tile-local area, snapped to shadow texels to eliminate camera-motion jitter.
  const r=Math.max(160,Math.min(quality==='ultra'?1400:920,agl*.80+280)),size=2048,step=2*r/size;
  const sx=Math.round(f.x/step)*step,sz=Math.round(f.z/step)*step,sy=ground+Math.min(180,agl*.15);
  const changed=!active||Math.abs(sx-lastX)>Math.max(2,step*6)||Math.abs(sz-lastZ)>Math.max(2,step*6)||lastSun.angleTo(dir)>.015;
  const wantedTechnique=choice==='variance'?'variance':'pcf';
  if(technique!==wantedTechnique){
   technique=wantedTechnique;sm.type=technique==='variance'?T.VSMShadowMap:T.PCFShadowMap;
   if(light.shadow.map){light.shadow.map.dispose();light.shadow.map=null;}
   scene.traverse(o=>{if(o.isMesh)for(const m of Array.isArray(o.material)?o.material:[o.material])if(m)m.needsUpdate=true;});
   active=false;
  }
  if(!active){light.castShadow=true;light.shadow.mapSize.set(size,size);light.shadow.bias=-.000085;light.shadow.normalBias=.14;light.shadow.radius=technique==='variance'?3.0:2.0;light.shadow.blurSamples=8;active=true;}
  // Maintain the identical actual sun direction for Lambert/PBR lighting.
  target.position.set(sx,sy,sz);alignParallelLight(light,dir,r*2.35+1000.);
  const c=light.shadow.camera;c.left=-r;c.right=r;c.bottom=-r;c.top=r;c.near=1;c.far=r*5+2200;c.updateProjectionMatrix();
  // New streamed triangles may appear between updates; mark visible terrain once.
  for(const sector of terrain?.baseSectors||[])setMesh(sector.mesh,false,true);
  // Terrain has a shader-clipped runway and geometry-only shadow map cannot
  // match that discard. Use measured horizon occlusion for terrain casting;
  // retain local 2048 shadows from aircraft/buildings/foliage and receive on ground.
  for(const o of terrain?.map?.values?.()||[])if(o.mesh)setMesh(o.mesh,false,true);
  if(changed||now-stamp>(quality==='ultra'?110:200)){sm.needsUpdate=true;light.shadow.needsUpdate=true;stamp=now;lastX=sx;lastZ=sz;lastSun.copy(dir);stats.updates++;}
  stats.active=true;stats.reason=technique==='variance'?'localized variance shadow':'localized filtered PCF soft shadow';stats.technique=technique;stats.size=size;stats.span=r*2;
 }
 return {update,info:()=>({...stats}),dispose(){light.castShadow=false;if(light.shadow.map){light.shadow.map.dispose();light.shadow.map=null;}scene.remove(target);}};
}
