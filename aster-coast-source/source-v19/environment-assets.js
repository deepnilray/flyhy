// Licensed authored near environmental models, placed only at previously mapped
// forest candidates or actual short straight pier lines. No added geography.
import * as T from './vendor/three.module.min.js';
import {mappedSurface} from './world.js';
const ids={spruce:'young-spruce',birch:'silver-birch'},caps={spruce:12,birch:2};
const p=new T.Vector3(),q=new T.Quaternion(),s=new T.Vector3(),axis=new T.Vector3(0,1,0),m=new T.Matrix4(),tmp=new T.Matrix4(),offset=new T.Matrix4();
export function makeAuthoredForest(registry,group,surfaceHeight){
 const models={},selected=new Map(),frustum=new T.Frustum(),pv=new T.Matrix4(),sphere=new T.Sphere();let active=false,nearLimit=170,currentQuality='high',eligibleSpecies=new Set();
 if(registry)for(const species of Object.keys(ids))try{
  const id=ids[species],source=registry.clone(id);source.updateMatrixWorld(true);const box=new T.Box3().setFromObject(source),dims=box.getSize(new T.Vector3()),center=box.getCenter(new T.Vector3());if(box.isEmpty()||dims.y<1||dims.y>25)continue;
  const cap=caps[species],holder=registry.instances(id,Array.from({length:cap},()=>new T.Matrix4()),{castShadow:false,receiveShadow:true,name:'Authored '+species+' · mapped near forest'}),meshes=[];let tris=0;
  holder.traverse(o=>{if(!o.isInstancedMesh)return;const per=o.count/cap;if(!Number.isInteger(per)||per<1)throw Error('bad group');const local=[];for(let j=0;j<per;j++){const a=new T.Matrix4();o.getMatrixAt(j,a);local.push(a);}o.instanceMatrix.setUsage(T.DynamicDrawUsage);o.count=0;o.visible=false;const t=(o.geometry.index?.count||o.geometry.attributes.position.count)/3;tris+=t*per;meshes.push({o,local,per});});
  if(!meshes.length||tris>6000)continue;holder.visible=false;group.add(holder);models[species]={id,holder,meshes,box,dims,center,cap,tris,used:0,placements:[]};
 }catch{}
 function visibleCandidate(t,h){sphere.center.set(t.x,h+t.h*.5,t.z);sphere.radius=Math.hypot(t.h*.62,t.w*1.35)+1.;return frustum.intersectsSphere(sphere);}
 function reserve(camera,quality,clusters){camera.updateMatrixWorld();frustum.setFromProjectionMatrix(pv.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  currentQuality=quality;nearLimit=quality==='high'?170:quality==='medium'?145:72;
  // The licensed full model is used only when close enough to show actual leaves.
  // Reserve from the EXISTING tier triangle/draw budget, never increase it.
  const budget=quality==='high'?15500:quality==='medium'?12000:6000,eligible=new Set();
  for(const c of clusters){if(c.distance>nearLimit||!models[c.species])continue;
   if(c.trees.some(t=>Math.hypot(t.x-camera.position.x,t.y-camera.position.y,t.z-camera.position.z)<nearLimit&&visibleCandidate(t,t.y)))eligible.add(c.species);
  }
  eligibleSpecies=eligible;active=eligible.size>0;
  return active?{triangles:budget,draws:[...eligible].reduce((n,k)=>n+models[k].meshes.length,0)}:{triangles:0,draws:0};
 }
 // Called only after current terrain LOD alignment. Reserve from the existing near
 // budget; remove exact chosen candidate IDs from procedural plans, never duplicate.
 function replace(plans,camera,budget){selected.clear();for(const a of Object.values(models)){a.used=0;a.placements.length=0;}if(active){const choices=[];for(const plan of plans){if(plan.tier===2||!eligibleSpecies.has(plan.c.species))continue;const c=plan.c;for(const i of plan.indices){const t=c.trees[i],h=c.matrices[i*16+13];const distance=Math.hypot(t.x-camera.position.x,h-camera.position.y,t.z-camera.position.z);if(distance<nearLimit&&visibleCandidate(t,h))choices.push({plan,c,i,t,h,distance});}}
  choices.sort((a,b)=>a.distance-b.distance||a.c.id-b.c.id||a.i-b.i);let spent=0;for(const a of choices){const model=models[a.c.species];if(model.used>=model.cap||spent+model.tris>budget)continue;const canPair=currentQuality==='medium'&&a.c.species==='birch'&&model.cap-model.used>=2&&spent+2*model.tris<=budget;
    const local=canPair?[[-.32,-.07,.88,.58],[.36,.23,.73,.51]]:[[0,0,1,1]];
    for(const [lx,lz,hs,ws] of local){
     const h=a.t.h*hs/model.dims.y,sx=Math.min(h,2*a.t.w*ws/Math.max(model.dims.x,model.dims.z));
     const ca=Math.cos(a.t.a),sa=Math.sin(a.t.a),x=a.t.x+(lx*ca+lz*sa)*a.t.w,z=a.t.z+(-lx*sa+lz*ca)*a.t.w;
     const floor=surfaceHeight?.(x,z),rootY=Number.isFinite(floor)?floor:a.h+.10;
     q.setFromAxisAngle(axis,a.t.a+lx*.8);s.set(sx,h,sx);p.set(x,rootY,z);m.compose(p,q,s);offset.makeTranslation(-model.center.x,-model.box.min.y,-model.center.z);m.multiply(offset);model.placements.push(m.clone());model.used++;spent+=model.tris;
    }let set=selected.get(a.plan);if(!set)selected.set(a.plan,set=new Set());set.add(a.i);
  }}
 for(const [plan,set] of selected){plan.authoredIndices=[...set];plan.indices=plan.indices.filter(i=>!set.has(i));plan.count=plan.indices.length;}
 for(const a of Object.values(models)){a.holder.visible=a.used>0;for(const {o,local,per} of a.meshes){let n=0;for(const mat of a.placements)for(const b of local){tmp.multiplyMatrices(mat,b);o.setMatrixAt(n++,tmp);}o.count=n;o.visible=n>0;if(n){o.instanceMatrix.needsUpdate=true;o.computeBoundingSphere();}}}
 const stats={trees:Object.values(models).reduce((n,a)=>n+a.used,0),triangles:Object.values(models).reduce((n,a)=>n+a.used*a.tris,0),draws:Object.values(models).reduce((n,a)=>n+(a.used?a.meshes.length:0),0),species:Object.fromEntries(Object.entries(models).map(([k,a])=>[k,a.used])),available:Object.keys(models)};return stats;
 }
 return{reserve,replace,dispose(){for(const a of Object.values(models))for(const {o}of a.meshes)o.dispose();}};
}
// Build transform only for a single straight short mapped pier with one actual
// dry endpoint, wet midpoint and wet outer end. Restrict width to the inferred
// existing footprint; never expand into uncharted shoreline.
export function prepareJetty(registry){if(!registry)return null;try{const source=registry.clone('wooden-jetty');source.updateMatrixWorld(true);const box=new T.Box3().setFromObject(source),d=box.getSize(new T.Vector3()),ctr=box.getCenter(new T.Vector3());if(d.z<7||d.z>13||d.x<1||d.x>4||d.y<1||d.y>4)return null;return{box,d,ctr,deckY:.66,id:'wooden-jetty'};}catch{return null;}}
export function fitJetty(source,pts,height){if(!source||pts.length!==2)return null;const [a,b]=pts,dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz);if(length<7||length>18)return null;const ma=mappedSurface(...a).kind,mb=mappedSurface(...b).kind,cx=(a[0]+b[0])*.5,cz=(a[1]+b[1])*.5;if(mappedSurface(cx,cz).kind!==2||!((ma===1&&mb===2)||(ma===2&&mb===1)))return null;const dry=ma===1?a:b,wet=ma===2?a:b,dy=height(...dry);if(!Number.isFinite(dy)||dy>2.2||dy<-.3)return null;const deck=Math.max(1.8,dy)+1.3,sy=Math.min(2.05,(deck+.15)/(source.deckY-source.box.min.y)),sx=Math.min(1.55,4.8/source.d.x),sz=length/source.d.z*.98;// Authored ladder/rails are at local -Z; point that end toward sea.
const yaw=Math.atan2(dry[0]-wet[0],dry[1]-wet[1]);p.set(cx,deck,cz);q.setFromAxisAngle(axis,yaw);s.set(sx,sy,sz);m.compose(p,q,s);offset.makeTranslation(-source.ctr.x,-source.deckY,-source.ctr.z);return{matrix:m.multiply(offset).clone(),deck,width:source.d.x*sx,length:source.d.z*sz,center:[cx,cz],endpoints:[a,b]};}
