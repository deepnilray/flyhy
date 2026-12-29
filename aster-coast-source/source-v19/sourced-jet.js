// Runtime adapter for a pre-authored, offline-loaded civilian aircraft asset.
// External model is independent of the arcade flight dynamics. Authored animation
// endpoints and effect attachment points are supplied by model metadata.
import * as T from './vendor/three.module.min.js';
import {mergeGeometries} from './vendor/gltf/utils/BufferGeometryUtils.js';
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const vec=a=>new T.Vector3(...a);
const temp=new T.Matrix4(),translation=new T.Matrix4(),inverseTranslation=new T.Matrix4(),rotation=new T.Matrix4();
function poseTransform(axis,pivot,angle,type){
 if(type==='translate')return temp.makeTranslation(axis.x*angle,axis.y*angle,axis.z*angle);
 translation.makeTranslation(pivot.x,pivot.y,pivot.z);
 inverseTranslation.makeTranslation(-pivot.x,-pivot.y,-pivot.z);
 rotation.makeRotationAxis(axis,angle);
 return temp.copy(translation).multiply(rotation).multiply(inverseTranslation);
}
function interp(points,x){
 if(!points?.length)return x;
 if(x<=points[0][0])return points[0][1];
 for(let i=1;i<points.length;i++){let [a,b]=points[i-1],[c,d]=points[i];if(x<=c)return b+(d-b)*clamp((x-a)/(c-a||1),0,1)}
 return points.at(-1)[1];
}
export function makeSourcedJet(registry,manifest){
 const plane=new T.Group();plane.name=manifest.name;const asset=registry.clone(manifest.id,{uniqueMaterials:true});plane.add(asset);
 const maps=new Map(),paint=new Set();asset.traverse(o=>{if(o.name)maps.set(o.userData.name||o.name,o);if(o.isMesh){o.castShadow=true;o.receiveShadow=true;for(let m of Array.isArray(o.material)?o.material:[o.material]){
  if(!m?.isMeshStandardMaterial)continue;
  if(m.name.toLowerCase().includes('glass')){m.color.set(0x263c4d);m.roughness=.13;m.metalness=.08;m.envMapIntensity=1.15;m.transparent=false;m.opacity=1;m.depthWrite=true;}
  else if((m.name||'').toLowerCase().includes('chrome')){m.roughness=.24;m.metalness=.76;m.envMapIntensity=1.1;}
  else if(m.name.toLowerCase().includes('white')||m.name.toLowerCase().startsWith('paint')){m.roughness=.35;m.metalness=.06;m.envMapIntensity=.95;paint.add(m);}
 } }});
 
 plane.userData.assetAnchors=manifest.anchors;
 plane.userData.assetProvenance=registry.provenance(manifest.id);
 const binds=[],states=new Map(),moving=new Set(),hidden=new Set(manifest.hide||[]);
 for(const name of hidden)if(maps.has(name)){maps.get(name).visible=false;moving.add(maps.get(name));}
 asset.updateMatrixWorld(true);
 for(const a of manifest.animations||[])for(const name of a.objects||[]){const o=maps.get(name);if(o){moving.add(o);if(o.parent!==asset)asset.attach(o);}}
 for(const a of manifest.animations||[]){const axis=vec(a.axis).normalize(),pivot=vec(a.pivot);
  for(const name of a.objects||[]){const o=maps.get(name);if(!o)continue;if(!states.has(o)){o.updateMatrix();o.matrixAutoUpdate=false;states.set(o,{rest:o.matrix.clone(),delta:new T.Matrix4()})}
   binds.push({o,state:states.get(o),axis,pivot,kind:a.kind,points:a.points,factor:a.factor??1,offset:a.offset??0,type:a.type||'rotate'});}
 }
 // Batch only untouched mesh pieces sharing compatible geometry and material.
 const buckets=new Map(),inv=asset.matrixWorld.clone().invert();
 asset.traverse(o=>{if(!o.isMesh||Array.isArray(o.material)||!o.geometry)return;for(let q=o;q&&q!==asset;q=q.parent)if(moving.has(q))return;const g=o.geometry,k=o.material.uuid+'|'+Object.keys(g.attributes).sort().map(x=>x+':'+g.attributes[x].itemSize+':'+g.attributes[x].array.constructor.name).join(',')+'|'+!!g.index;if(!buckets.has(k))buckets.set(k,[]);buckets.get(k).push(o)});
 for(const group of buckets.values()){if(group.length<2)continue;const gs=group.map(o=>o.geometry.clone().applyMatrix4(inv.clone().multiply(o.matrixWorld)));const g=mergeGeometries(gs,false);for(const q of gs)q.dispose();if(!g)continue;const mesh=new T.Mesh(g,group[0].material);mesh.name='Authored airframe static batch';mesh.castShadow=true;mesh.receiveShadow=true;for(const o of group)o.removeFromParent();asset.add(mesh);}
 if(manifest.scale)asset.scale.setScalar(manifest.scale);if(manifest.offset)asset.position.fromArray(manifest.offset);
 const staticUp=manifest.upId?registry.clone(manifest.upId,{uniqueMaterials:true}):null;
 if(staticUp){staticUp.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true}});staticUp.scale.copy(asset.scale);staticUp.position.copy(asset.position);staticUp.visible=false;plane.add(staticUp)}
 let gear=manifest.airborneOnly?0:1,wheelPhase=0,fanPhase=0,roll=0,pitch=0,yaw=0,flap=0;
 
 function update(f,dt=0,agl=0){
  const ground=!manifest.airborneOnly&&f.phase!=='airborne',target=manifest.airborneOnly?0:ground||agl<220&&f.speed<106?1:0;
  gear=(!dt||ground)?target:gear+(target-gear)*(1-Math.exp(-Math.max(0,dt)*1.5));
  const smooth=(old,val,k)=>dt?old+(val-old)*(1-Math.exp(-dt*k)):val;
  roll=smooth(roll,clamp(f.controlRoll||0,-1,1),8);pitch=smooth(pitch,clamp(f.controlPitch||0,-1,1),7);
  yaw=smooth(yaw,clamp((f.yawRate||0)*2.1,-1,1),6);flap=smooth(flap,f.phase==='landed'?1:f.phase==='takeoff'?.65:!ground&&agl<180&&f.speed<95?1:0,3);
  if(ground)wheelPhase=(wheelPhase+(f.speed||0)*dt/(manifest.wheelRadius||.35))%(Math.PI*2);
  fanPhase=(fanPhase+dt*(9+65*(f.throttle||0)))%(Math.PI*2);
  const values={gear,roll,pitch,yaw,flap,wheel:wheelPhase,fan:fanPhase,steer:ground?yaw:0};
  for(const state of states.values())state.delta.identity();
  for(const a of binds){let val=values[a.kind]||0,angle=a.kind==='wheel'||a.kind==='fan'?val*a.factor+a.offset:interp(a.points,val)*a.factor+a.offset;const transform=poseTransform(a.axis,a.pivot,angle,a.type);if(a.kind==='fan'||a.kind==='wheel')a.state.delta.multiply(transform);else a.state.delta.premultiply(transform);}
  for(const [o,state] of states){o.matrix.copy(state.delta).multiply(state.rest);o.matrixWorldNeedsUpdate=true;}
  if(staticUp){asset.visible=gear>.5;staticUp.visible=!asset.visible}
 }
 function setDetail(q='high',distance=12){}
 function setWeather(w=0){for(const m of paint){m.roughness=.35-.09*clamp(w,0,1)}}
 update({phase:'parked',speed:0},0,0);
 return{plane,update,setDetail,setWeather,gearState:()=>gear,assetInfo:()=>({name:manifest.name,asset:registry.provenance(manifest.id),bindings:binds.length,gear,publishedGeometry:true}),motionInfo:()=>({available:true,sourcePivotAnimation:true,bindings:binds.length,gear,rollDeflection:roll,pitchDeflection:pitch,yawDeflection:yaw,flap})};
}
