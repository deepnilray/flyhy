// Main-pass exact frustum culling of the permanent coarse DEM underlay.
// No streaming/collision changes. Original geometry is restored before any
// reflection, GI, shadow or future camera pass. Low direct cockpit only.
import * as T from './vendor/three.module.min.js';
// Reserve both CPU scratch storage and an equal WebGL index payload; count
// every allocated buffer for the entire renderer lifetime, not just visible
// sectors. No garbage collection or GPU deallocation assumptions.
export const FORWARD_INDEX_BUDGET_BYTES=4*1024*1024;
export function createForwardTerrainCull(terrain,{budgetBytes=FORWARD_INDEX_BUDGET_BYTES}={}){
 budgetBytes=Math.min(FORWARD_INDEX_BUDGET_BYTES,Math.max(0,Math.floor(Number(budgetBytes)||0)));
 const fr=new T.Frustum(),vp=new T.Matrix4(),cache=new WeakMap();
 let cpuBytes=0,buffers=0,potentialCpuBytes=null;
 let stats={active:false,tilesRejected:0,trianglesRejected:0,sectorsRejected:0,uploads:0,ms:0,budgetFallbackSectors:0,budgetFallbackTriangles:0};
 function memory(){return{budgetBytes,allocatedCpuIndexBytes:cpuBytes,reservedGpuIndexBytes:cpuBytes,combinedIndexBytes:cpuBytes*2,residentIndexBuffers:buffers,potentialCpuIndexBytes:potentialCpuBytes,potentialCombinedIndexBytes:potentialCpuBytes===null?null:potentialCpuBytes*2};}
 function run(camera,draw,enabled=true,rangeOnly=false){
  const start=performance.now(),s={active:false,tilesRejected:0,trianglesRejected:0,sectorsRejected:0,uploads:0,ms:0,budgetFallbackSectors:0,budgetFallbackTriangles:0};stats=s;if(!enabled||!terrain?.baseReady)return draw();
  if(potentialCpuBytes===null)potentialCpuBytes=terrain.baseSectors.reduce((sum,sector)=>sum+sector.original.byteLength,0);
  camera.updateMatrixWorld();fr.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));const restore=[];s.active=true;
  try{for(const sector of terrain.baseSectors){const mesh=sector.mesh;if(sector.dirty||!mesh.visible||mesh.castShadow||!mesh.frustumCulled||!fr.intersectsObject(mesh))continue;
   const g=mesh.geometry;let r=cache.get(sector);if(!r){r={mask:-1,index:null,boxes:sector.entries.map(e=>{const eg=e.mesh.geometry;if(!eg.boundingBox)eg.computeBoundingBox();return eg.boundingBox.clone().applyMatrix4(mesh.matrixWorld).expandByScalar(.5);})};cache.set(sector,r);}
   let first=-1,last=0,offset=0,mask=0,visibleCount=0,unmaskedCount=0,ixCount=0,rejectedTiles=0,rejectedTriangles=0;
   for(let i=0;i<sector.entries.length;i++){const e=sector.entries[i];if(e.masked)continue;unmaskedCount++;offset+=e.indexCount;if(!fr.intersectsBox(r.boxes[i])){rejectedTiles++;rejectedTriangles+=e.indexCount/3;continue;}if(first<0)first=offset-e.indexCount;last=offset;mask|=1<<i;visibleCount++;ixCount+=e.indexCount;}
   if(visibleCount===unmaskedCount)continue;
   if(!visibleCount){restore.push({mesh,visible:false});mesh.visible=false;s.sectorsRejected++;s.tilesRejected+=rejectedTiles;s.trianglesRejected+=rejectedTriangles;continue;}
   // The permanent sector index already packs unmasked tiles in order.
   // Trim only its invisible prefix and suffix. This leaves any invisible
   // tiles in between, but requires no alternate GPU buffers or uploads.
   if(rangeOnly){
    if(sector.dirty||g.drawRange.start!==0||g.drawRange.count<offset||offset>g.index.count)continue;
    if(first!==0||last!==offset){
     restore.push({mesh,start:0,count:g.drawRange.count});
     g.setDrawRange(first,last-first);s.trianglesRejected+=(first+offset-last)/3;
     let pos=0;
     for(const e of sector.entries)if(!e.masked){
      if(pos<first||pos>=last)s.tilesRejected++;
      pos+=e.indexCount;
     }
    }
    continue;
   }
   // A partially visible sector must keep its complete original geometry if
   // another scratch index would exceed the combined resident CPU/GPU cap.
   if(!r.index){const bytes=sector.original.byteLength;if(2*(cpuBytes+bytes)>budgetBytes){s.budgetFallbackSectors++;s.budgetFallbackTriangles+=rejectedTriangles;continue;}try{r.index=new T.BufferAttribute(new sector.original.constructor(sector.original.length),1).setUsage(T.DynamicDrawUsage);}catch{ s.budgetFallbackSectors++;s.budgetFallbackTriangles+=rejectedTriangles;continue;}cpuBytes+=bytes;buffers++;}
   s.tilesRejected+=rejectedTiles;s.trianglesRejected+=rejectedTriangles;
   if(r.mask!==mask){let dst=0;for(let i=0;i<sector.entries.length;i++)if(mask&(1<<i)){const e=sector.entries[i],a=sector.original.subarray(e.indexStart,e.indexStart+e.indexCount);r.index.array.set(a,dst);dst+=a.length;}r.index.needsUpdate=true;r.mask=mask;s.uploads++;}
   restore.push({mesh,index:g.index,start:g.drawRange.start,count:g.drawRange.count});g.setIndex(r.index);g.setDrawRange(0,ixCount);
  }s.ms=performance.now()-start;return draw();}
  finally{for(const r of restore){if(r.visible===false)r.mesh.visible=true;else{if(r.index)r.mesh.geometry.setIndex(r.index);r.mesh.geometry.setDrawRange(r.start,r.count);}}}
 }
 return{run,info:()=>({...stats,...memory()})};
}
