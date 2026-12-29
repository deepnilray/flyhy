// WebGL2 conservative occlusion queries against the *actual rendered opaque
// depth* of a scene. A zero result can only defer non-near terrain refinement;
// permanent coarse geography is never hidden. Query results expire on motion.
import*as T from './vendor/three.module.min.js';
export function createVisibilityHints(renderer,worldScene){
 const gl=renderer.getContext(),supported=!!(gl.createQuery&&gl.ANY_SAMPLES_PASSED_CONSERVATIVE!==undefined),qscene=new T.Scene(),box=new T.Mesh(new T.BoxGeometry(1,1,1),new T.MeshBasicMaterial({colorWrite:false,depthWrite:false,depthTest:true,toneMapped:false,side:T.DoubleSide}));
 box.frustumCulled=false;qscene.add(box);
 const frustum=new T.Frustum(),vp=new T.Matrix4(),bounds=new T.Box3(),center=new T.Vector3(),size=new T.Vector3(),dir=new T.Vector3();
 const outstanding=new Map(),cache=new Map(),stats={supported,active:false,issued:0,completed:0,occluded:0,hintUses:0,fogHints:0,discardedStale:0,reason:'idle',policy:'refinement-only; coarse geometry never removed'};
 let terrain=null,lastCameraPos=new T.Vector3(Infinity,0,0),lastDir=new T.Vector3(),lastRun=-Infinity,lastFog=0;
 function clear(){for(const r of outstanding.values())gl.deleteQuery(r.query);outstanding.clear();cache.clear();stats.active=false;}
 function poseNear(a,b,an,bn){return a.distanceToSquared(b)<1600&&an.dot(bn)>.997;}
 function poll(camera,now){camera.getWorldDirection(dir);for(const [sector,r] of outstanding){let avail=false;try{avail=gl.getQueryParameter(r.query,gl.QUERY_RESULT_AVAILABLE)}catch(e){gl.deleteQuery(r.query);outstanding.delete(sector);continue;}if(!avail)continue;
   let result=true;try{result=!!gl.getQueryParameter(r.query,gl.QUERY_RESULT)}finally{gl.deleteQuery(r.query);outstanding.delete(sector)}
   stats.completed++;if(!poseNear(r.pos,camera.position,r.dir,dir)||now-r.at>800){stats.discardedStale++;cache.delete(sector);continue;}
   const prior=cache.get(sector),streak=!result?(prior&&!prior.visible&&poseNear(prior.pos,r.pos,prior.dir,r.dir)?prior.streak+1:1):0;
   if(!result)stats.occluded++;
   cache.set(sector,{visible:result,streak,pos:r.pos,dir:r.dir,at:now});
 }}
 function penalty(cx,cz,camera,dist){if(dist<2600)return 0;let extra=0;
  if(stats.active&&terrain){const entry=terrain.baseTiles?.get(cx+','+cz),r=cache.get(entry?.sector);camera.getWorldDirection(dir);
   if(r&&!r.visible&&r.streak>=2&&performance.now()-r.at<550&&poseNear(r.pos,camera.position,r.dir,dir)){extra+=8;stats.hintUses++;}}
  // Severe fog only reduces *fine terrain work* when the fog-only transmission
  // estimate is already extremely low. It never claims invisible geometry or
  // removes the base render. Dynamic mist/cloud cases remain render-authoritative.
  if(lastFog>.00018&&lastFog*dist>2.4){extra+=3.5;stats.fogHints++;}
  return extra;
 }
 function update(camera,baseRender,{enabled=true,fogDensity=0,terrain:inputTerrain=null,testMax=2}={}){
  terrain=inputTerrain||worldScene.userData.visibilityTerrain;lastFog=enabled?Math.max(0,fogDensity):0;
  if(terrain)terrain.visibilityPenalty=enabled?penalty:null;
  if(!supported||!enabled||!terrain||!renderer.getRenderTarget()?.depthBuffer){clear();stats.reason=!supported?'no WebGL2 queries':!enabled?'Ultra only':'depth/terrain unavailable';return false;}
  const now=performance.now();poll(camera,now);stats.active=true;stats.reason='asynchronous conservative box-depth queries';
  if(outstanding.size>=6||now-lastRun<45)return true;lastRun=now;
  vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);frustum.setFromProjectionMatrix(vp);camera.getWorldDirection(dir);lastCameraPos.copy(camera.position);lastDir.copy(dir);
  const candidates=[];for(const sector of terrain.baseSectors||[]){const m=sector.mesh;if(!m?.visible||outstanding.has(sector)||!frustum.intersectsObject(m))continue;if(!m.geometry.boundingBox)m.geometry.computeBoundingBox();bounds.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld);if(bounds.containsPoint(camera.position)||bounds.distanceToPoint(camera.position)<2100)continue;const r=cache.get(sector),age=r?now-r.at:Infinity;if(r&&age<130)continue;candidates.push({sector,d:bounds.distanceToPoint(camera.position),age,box:bounds.clone()});}
  candidates.sort((a,b)=>Math.min(b.age,1e4)-Math.min(a.age,1e4)||a.d-b.d);
  const oldAuto=renderer.autoClear,oldTone=renderer.toneMapping,oldShadow=renderer.shadowMap.autoUpdate;
  try{renderer.autoClear=false;renderer.toneMapping=T.NoToneMapping;renderer.shadowMap.autoUpdate=false;
   for(const c of candidates.slice(0,Math.max(0,Math.min(testMax,3)))){
    c.box.getCenter(center);c.box.getSize(size);box.position.copy(center);box.scale.copy(size).addScalar(.25);box.updateMatrixWorld();const query=gl.createQuery();if(!query)continue;
    try{gl.beginQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE,query);baseRender(qscene,camera);gl.endQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE);
     outstanding.set(c.sector,{query,pos:camera.position.clone(),dir:dir.clone(),at:now});stats.issued++;
    }catch(e){try{gl.endQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE)}catch{}gl.deleteQuery(query);stats.reason='query rejected: '+String(e?.message||e)}
   }
  }finally{renderer.autoClear=oldAuto;renderer.toneMapping=oldTone;renderer.shadowMap.autoUpdate=oldShadow}
  return true;
 }
 return{update,penalty,info:()=>({...stats,pending:outstanding.size,eligibleOccludedSectors:[...cache.values()].filter(r=>!r.visible&&r.streak>=2&&performance.now()-r.at<550).length}),disable(){lastFog=0;if(terrain)terrain.visibilityPenalty=null;clear();},dispose(){this.disable();box.geometry.dispose();box.material.dispose();}};
}
