import {registerHooks} from 'node:module';
registerHooks({load(url,context,next){if(/\.(?:webp|png|jpg|jpeg|gz)(?:\?|$)/i.test(url))return {format:'module',source:'export default '+JSON.stringify(url),shortCircuit:true};return next(url,context)}});
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import * as T from '../source-v19/vendor/three.module.min.js';
import {terrainGridTopology} from '../source-v19/terrain-grid-topology.js';
import {makeFlightRelease} from '../src/adapters/flight-release.js';
import {bindRenderTerrain} from '../src/data/render-terrain-binding.js';
const bytes=a=>Buffer.from(a.buffer,a.byteOffset,a.byteLength);
function legacyGrid(n){
 const ix=[],edges=[Array.from({length:n+1},(_,i)=>i),Array.from({length:n+1},(_,i)=>i*(n+1)+n),Array.from({length:n+1},(_,i)=>n*(n+1)+n-i),Array.from({length:n+1},(_,i)=>(n-i)*(n+1))];
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){let a=j*(n+1)+i,b=a+n+1;ix.push(a,b,a+1,a+1,b,b+1);}
 for(let d=0;d<4;d++){const ids=edges[d],base=(n+1)*(n+1)+d*(n+1);for(let i=0;i<n;i++)ix.push(ids[i],base+i,ids[i+1],ids[i+1],base+i,base+i+1);}
 const g=new T.BufferGeometry();g.setIndex(ix);return {index:g.index.array,edges};
}
const fixtureCache=new Map(),levels=[1,3,8,16,32,64,128,256];
for(const n of levels){const expected=legacyGrid(n),actual=terrainGridTopology(n,fixtureCache);assert.equal(expected.index.constructor,actual.index.constructor);assert.equal(Buffer.compare(bytes(expected.index),bytes(actual.index)),0);assert.deepEqual(expected.edges,actual.edges);assert.equal(terrainGridTopology(n,fixtureCache),actual);assert(actual.edges.every(Object.isFrozen));}
const read=name=>fs.readFile(new URL('../public/'+name,import.meta.url));
const flight=makeFlightRelease(),manifest=JSON.parse(await read('data/full-terrain-manifest.json')),pack=await read('lofoten10m.fdtpack');
await flight.prepare({manifest,pack:new Blob([pack]),baseURL:'file:///unused/'});
bindRenderTerrain({rawHeight:flight.rawHeight,mappedSurface:flight.mappedSurface,detailResolution:flight.detailResolution});
const {Terrain,installTerrainErrorRows}=await import('../source-v19/terrain-stream.js');
installTerrainErrorRows(JSON.parse(await read('data/full-terrain-errors.json')));
function make(enabled){
 globalThis.location={search:'?terrainTopologyCache='+(enabled?'on':'off')};
 const t=Object.assign(Object.create(Terrain.prototype),{scene:new T.Scene(),mat:new T.MeshBasicMaterial(),map:new Map(),baseTiles:new Map(),baseSectors:[],interactiveLite:true});
 const start=performance.now();t.buildCoverage();return {t,ms:performance.now()-start};
}
const off=make(false),on=make(true);assert.equal(off.t.coverageStats.landTiles,954);assert.equal(on.t.coverageStats.landTiles,954);assert.equal(off.t.baseSectors.length,140);assert.equal(on.t.baseSectors.length,140);
const ae=off.t.baseSectors.flatMap(s=>s.entries),be=on.t.baseSectors.flatMap(s=>s.entries),attrs=['position','normal','uv','color','terrainAuxData'];const oldBuffers=new Set(),newBuffers=new Set(),newIndices=new Set(),oldEdges=new Set(),newEdges=new Set(),distribution={};const h=createHash('sha256');
function backing(set){return [...set].reduce((n,b)=>n+b.byteLength,0);}
for(let i=0;i<ae.length;i++){
 const a=ae[i],b=be[i],n=a.geometryLevel;assert.equal(a.cx,b.cx);assert.equal(a.cz,b.cz);assert.equal(n,b.geometryLevel);distribution[n]=(distribution[n]||0)+1;
 const ai=a.mesh.geometry.index,bi=b.mesh.geometry.index;oldBuffers.add(ai.array.buffer);newBuffers.add(bi.array.buffer);assert(!newIndices.has(bi),'never share BufferAttribute identity');newIndices.add(bi);
 assert.equal(ai.array.constructor,bi.array.constructor);assert.deepEqual([ai.count,ai.itemSize,ai.normalized,ai.usage],[bi.count,bi.itemSize,bi.normalized,bi.usage]);assert.equal(Buffer.compare(bytes(ai.array),bytes(bi.array)),0);h.update(bytes(bi.array));
 assert.equal(bi.array,on.t.terrainTopologyCache.get(n).index);
 for(const name of attrs){const x=a.mesh.geometry.attributes[name],y=b.mesh.geometry.attributes[name];assert.equal(Buffer.compare(bytes(x.array),bytes(y.array)),0);h.update(bytes(y.array));}
 for(let d=0;d<4;d++){const x=a.mesh.userData.terrain.borders[d],y=b.mesh.userData.terrain.borders[d];oldEdges.add(x.indices);newEdges.add(y.indices);assert.deepEqual(x.indices,y.indices);assert.equal(y.indices,on.t.terrainTopologyCache.get(n).edges[d]);}
 const x=a.cx*1450+417,z=a.cz*1450+701;assert.equal(off.t.sampleMesh(a.mesh,x,z),on.t.sampleMesh(b.mesh,x,z));
}
for(let i=0;i<off.t.baseSectors.length;i++){const a=off.t.baseSectors[i],b=on.t.baseSectors[i];assert.equal(Buffer.compare(bytes(a.mesh.geometry.index.array),bytes(b.mesh.geometry.index.array)),0);assert.equal(Buffer.compare(bytes(a.original),bytes(b.original)),0);assert(!newBuffers.has(b.mesh.geometry.index.array.buffer),'mutable sector separate from tile topology');}
const same=be.findIndex((e,i)=>i>0&&e.geometryLevel===be[0].geometryLevel);assert(same>0);
const first=be[0].mesh.geometry,second=be[same].mesh.geometry,ref=second.index.array,digest=createHash('sha256').update(bytes(ref)).digest('hex');assert(first.index!==second.index&&first.index.array===ref);first.dispose();assert.equal(second.index.array,ref);assert.equal(createHash('sha256').update(bytes(ref)).digest('hex'),digest);
assert.equal(newIndices.size,954);assert(newBuffers.size<=levels.length);assert(backing(newBuffers)<backing(oldBuffers));
const schedule=ae.map(e=>e.geometryLevel),rounds=5,legacyMs=[],cachedMs=[];const timed=(cached)=>{const start=performance.now(),cache=new Map();let n=0;for(const level of schedule){const t=cached?terrainGridTopology(level,cache):legacyGrid(level);n+=t.index.length;}assert(n>0);return performance.now()-start;};
timed(false);timed(true);for(let i=0;i<rounds;i++){if(i%2){cachedMs.push(timed(true));legacyMs.push(timed(false));}else{legacyMs.push(timed(false));cachedMs.push(timed(true));}}
const median=a=>a.slice().sort((a,b)=>a-b)[a.length>>1];
console.log(JSON.stringify({actualBoundDEM:true,landTiles:be.length,sectors:on.t.baseSectors.length,resolutions:distribution,legacyIndexBackings:oldBuffers.size,cachedIndexBackings:newBuffers.size,legacyIndexBytes:backing(oldBuffers),cachedIndexBytes:backing(newBuffers),savedIndexBytes:backing(oldBuffers)-backing(newBuffers),legacyBorderIndexArrays:oldEdges.size,cachedBorderIndexArrays:newEdges.size,separateBufferAttributes:newIndices.size,disposalPreserved:true,exactDigest:h.digest('hex'),actualBuildMs:{off:off.ms,on:on.ms},topologyOnlyBenchmark:{rounds,tilesPerRound:schedule.length,legacyMs,cachedMs,legacyMedianMs:median(legacyMs),cachedMedianMs:median(cachedMs)},scope:'Actual measured DEM geometry/index/attributes/sample parity. CPU shared backing only; one distinct BufferAttribute per mesh preserves GPU lifetime; CPU dispose check, actual browser verification pending. Topology-only benchmark excludes heights and material generation.'},null,2));
