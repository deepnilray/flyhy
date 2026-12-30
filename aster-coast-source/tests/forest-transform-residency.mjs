import {registerHooks} from 'node:module';
registerHooks({load(url,context,next){if(/\.(?:webp|png|jpg|jpeg|gz)(?:\?|$)/i.test(url))return {format:'module',source:'export default '+JSON.stringify(url),shortCircuit:true};return next(url,context)}});
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import * as T from '../source-v19/vendor/three.module.min.js';
import {makeFlightRelease} from '../src/adapters/flight-release.js';
import {bindRenderTerrain} from '../src/data/render-terrain-binding.js';
import {createForestTransformStore} from '../source-v19/forest-transform-store.js';
const read=name=>fs.readFile(new URL('../public/'+name,import.meta.url));
const f=makeFlightRelease();await f.prepare({manifest:JSON.parse(await read('data/full-terrain-manifest.json')),pack:new Blob([await read('lofoten10m.fdtpack')]),baseURL:'file:///unused/'});
bindRenderTerrain({rawHeight:f.rawHeight,mappedSurface:f.mappedSurface,detailResolution:f.detailResolution});
const {Terrain,installTerrainErrorRows}=await import('../source-v19/terrain-stream.js');installTerrainErrorRows(JSON.parse(await read('data/full-terrain-errors.json')));
globalThis.location={search:''};const terrain=Object.assign(Object.create(Terrain.prototype),{scene:new T.Scene(),mat:new T.MeshBasicMaterial(),map:new Map(),baseTiles:new Map(),baseSectors:[],interactiveLite:true});terrain.buildCoverage();
const {terrainHeight,mappedSurface}=await import('../source-v19/world.js');
const {makeN50ShoreQuery}=await import('../source-v19/shore-overlay.js');
const {prepareOsmSource}=await import('../source-v19/lofoten-osm-data.js');await prepareOsmSource();
const {makeGeographicScenery}=await import('../source-v19/lofoten-scenery.js');
const shore=makeN50ShoreQuery(),scenery=makeGeographicScenery({roadShoreFloor:(x,z)=>shore.isExactLand(x,z)?.18:-Infinity,height:(x,z)=>shore.shoreGroundHeight(x,z,terrainHeight),land:(x,z)=>shore.isExactLand(x,z)||[1,4].includes(mappedSurface(x,z).kind)||(!mappedSurface(x,z).kind&&terrainHeight(x,z)>.1)});
const obstacleTop=scenery.userData.obstacleTop,surfaceHeight=(x,z)=>terrain.height(x,z);
const {forestCandidates,makeLofotenForest}=await import('../source-v19/lofoten-forest.js');
const {buckets,totals}=forestCandidates({obstacleTop});assert(totals.trees>50000);
const records=[...buckets.values()].flatMap(b=>[b.birch,b.spruce]).filter(x=>x.length);let exact=0;
const compact=createForestTransformStore(T,{lazy:true}),store=createForestTransformStore(T,{lazy:false}),p=new T.Vector3(),q=new T.Quaternion(),s=new T.Vector3(),m=new T.Matrix4(),axis=new T.Vector3(0,1,0);
const bytes=a=>Buffer.from(a.buffer,a.byteOffset,a.byteLength);
for(const trees of records){
 const c={trees,heights:store.heightsFor(trees),matrices:null,colors:null,plans:[]};store.ensure(c);
 const oldM=new Float32Array(trees.length*16),oldC=new Float32Array(trees.length*3),cm=new Float32Array(oldM.length),cc=new Float32Array(oldC.length),ids=Array.from({length:trees.length},(_,i)=>i),packed={trees,heights:compact.heightsFor(trees),basis:compact.basisFor(trees)};
 for(let i=0;i<trees.length;i++){const t=trees[i];p.set(t.x,t.y-.10,t.z);q.setFromAxisAngle(axis,t.a);s.set(t.w,t.h,t.w);m.compose(p,q,s);oldM.set(m.elements,i*16);oldC.set([t.shade,t.shade,t.shade*.95],i*3);}
 assert.equal(Buffer.compare(bytes(oldM),bytes(c.matrices)),0);assert.equal(Buffer.compare(bytes(oldC),bytes(c.colors)),0);compact.writeSelection(packed,ids,cm,cc);assert.equal(Buffer.compare(bytes(oldM),bytes(cm)),0);assert.equal(Buffer.compare(bytes(oldC),bytes(cc)),0);
 // Compare actual aligned-height Float32 translation and re-materialization.
 for(let i=0;i<trees.length;i++){const t=trees[i],y=surfaceHeight(t.x,t.z)-.10;oldM[i*16+13]=y;c.heights[i]=y;packed.heights[i]=y;}
 store.dispose();store.ensure(c);assert.equal(Buffer.compare(bytes(oldM),bytes(c.matrices)),0);assert.equal(Buffer.compare(bytes(oldC),bytes(c.colors)),0);compact.writeSelection(packed,ids,cm,cc);assert.equal(Buffer.compare(bytes(oldM),bytes(cm)),0);assert.equal(Buffer.compare(bytes(oldC),bytes(cc)),0);exact+=trees.length;store.dispose();
}
assert.equal(exact,totals.trees);
// Exact signed-zero/axis corner proof for pure yaw matrices.
const angles=[0,Math.PI/2,Math.PI,Math.PI*1.5,Math.PI*2],cornerTrees=angles.map(a=>({x:-0,y:1,z:0,h:4.4,w:3.2,a,shade:.91}));const corner={trees:cornerTrees,heights:compact.heightsFor(cornerTrees),basis:compact.basisFor(cornerTrees)},cornerM=new Float32Array(angles.length*16),cornerC=new Float32Array(angles.length*3);compact.writeSelection(corner,[0,1,2,3,4],cornerM,cornerC);for(let i=0;i<angles.length;i++){const t=cornerTrees[i];p.set(t.x,t.y-.1,t.z);q.setFromAxisAngle(axis,t.a);s.set(t.w,t.h,t.w);m.compose(p,q,s);assert.equal(Buffer.compare(bytes(cornerM.subarray(i*16,i*16+16)),bytes(Float32Array.from(m.elements))),0);}
function build(mode){globalThis.location={search:'?forestTransforms='+mode};const started=performance.now(),g=makeLofotenForest({obstacleTop,surfaceHeight});return {g,ms:performance.now()-started};}
const eager=build('off'),lazy=build('on');assert.equal(eager.g.userData.totals.trees,totals.trees);assert.equal(lazy.g.userData.totals.trees,totals.trees);
const cleanStats=s=>{const {transforms,rootBuildMs,alignmentMs,...r}=s;return r;};
function digest(group){
 const h=createHash('sha256'),rows=[];
 group.traverse(o=>{
  if(o.isInstancedMesh&&o.visible&&o.count){rows.push([o.name,o.count,o.geometry.index.count,o.boundingSphere?.center.toArray(),o.boundingSphere?.radius]);h.update(bytes(o.instanceMatrix.array.subarray(0,o.count*16)));h.update(bytes(o.instanceColor.array.subarray(0,o.count*3)));}
  else if(o.name==='Conforming terrain-root contact occlusion'&&o.visible){const n=o.geometry.drawRange.count;rows.push([o.name,n]);for(const a of Object.values(o.geometry.attributes))h.update(bytes(a.array.subarray(0,n*a.itemSize)));}
 });return {rows,hash:h.digest('hex')};
}
const locations=[];for(const rows of records.sort((a,b)=>b.length-a.length)){const t=rows[Math.floor(rows.length/2)];if(locations.every(q=>Math.hypot(q.x-t.x,q.z-t.z)>5500))locations.push(t);if(locations.length===12)break;}
assert(locations.length>=6);
const camera=new T.PerspectiveCamera(70,16/9,.1,100000),steps=[],stats=[];let frame=0;
for(const t of [...locations,locations[0],locations[1]])for(const quality of ['low','medium','high']){
 for(const heading of [0,Math.PI]){
  camera.position.set(t.x+100*Math.cos(heading),surfaceHeight(t.x,t.z)+35,t.z+120*Math.cos(heading));camera.lookAt(t.x,t.y+4,t.z);camera.updateMatrixWorld(true);
  const dt=frame*.1,terrainState={terrain,revision:0,morphing:false};
  let eagerMs,lazyMs;const timed=g=>{const a=performance.now();g.userData.update(camera,quality,dt,terrainState);return performance.now()-a;};if(frame%2){lazyMs=timed(lazy.g);eagerMs=timed(eager.g);}else{eagerMs=timed(eager.g);lazyMs=timed(lazy.g);}
  const ex=digest(eager.g),ey=digest(lazy.g);assert.deepEqual(ex,ey,'visible full matrix/colors and contact geometry exact');assert.deepEqual(cleanStats(eager.g.userData.stats),cleanStats(lazy.g.userData.stats));
  const mem=lazy.g.userData.stats.transforms;assert.equal(mem.residentMatrixColorBytes,0);assert.equal(mem.residentClusters,0);assert(mem.savedVsLegacyBytes>0);steps.push({quality,visible:lazy.g.userData.stats.visible,hash:ey.hash,eagerMs,lazyMs});stats.push({...mem});frame++;
 }
}
assert(steps.some(r=>r.visible>0));const last=stats.at(-1),min=Math.min(...stats.map(x=>x.savedVsLegacyBytes)),max=Math.max(...stats.map(x=>x.savedVsLegacyBytes));assert(last.directRows>0&&last.directUpdates>0);
const median=a=>a.slice().sort((a,b)=>a-b)[a.length>>1],p95=a=>a.slice().sort((a,b)=>a-b)[Math.floor((a.length-1)*.95)],maxTime=a=>Math.max(...a);eager.g.userData.dispose();lazy.g.userData.dispose();
console.log(JSON.stringify({actualBoundDEM:true,actualRoadAndBuildingObstacleClearance:true,trees:totals.trees,clusters:records.length,legacyExactTransformRows:exact,actualForestCameraComparisons:steps.length,locations:locations.length,legacyMatrixColorBytes:last.legacyMatrixColorBytes,minimumSavedBytes:min,maximumSavedBytes:max,final:last,buildMs:{eager:eager.ms,lazy:lazy.ms},updateMedianMs:{eager:median(steps.map(x=>x.eagerMs)),lazy:median(steps.map(x=>x.lazyMs))},updateP95Ms:{eager:p95(steps.map(x=>x.eagerMs)),lazy:p95(steps.map(x=>x.lazyMs))},updateMaxMs:{eager:maxTime(steps.map(x=>x.eagerMs)),lazy:maxTime(steps.map(x=>x.lazyMs))},steps,scope:'Actual mapped forest candidates with measured terrain, road clearance and geographic building obstacle index. Procedural holder matrix/color and root geometry byte-exact; authored models not loaded in this CPU fixture. Actual browser/GL and physical phone memory pending. No geometry/density changes.'},null,2));
