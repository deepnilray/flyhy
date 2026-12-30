import {registerHooks} from 'node:module';
registerHooks({load(url,context,next){if(/\.(?:webp|png|jpg|jpeg|gz)(?:\?|$)/i.test(url))return {format:'module',source:'export default '+JSON.stringify(url),shortCircuit:true};return next(url,context)}});
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import * as T from '../source-v19/vendor/three.module.min.js';
import {makeFlightRelease} from '../src/adapters/flight-release.js';
import {bindRenderTerrain} from '../src/data/render-terrain-binding.js';
const read=name=>fs.readFile(new URL('../public/'+name,import.meta.url));
const flight=makeFlightRelease(),manifest=JSON.parse(await read('data/full-terrain-manifest.json')),pack=await read('lofoten10m.fdtpack');
await flight.prepare({manifest,pack:new Blob([pack]),baseURL:'file:///unused/'});
bindRenderTerrain({rawHeight:flight.rawHeight,mappedSurface:flight.mappedSurface,detailResolution:flight.detailResolution});
const {Terrain,installTerrainErrorRows}=await import('../source-v19/terrain-stream.js');
installTerrainErrorRows(JSON.parse(await read('data/full-terrain-errors.json')));
globalThis.location={search:'?coarseAttributeViews=off'};
const terrain=Object.assign(Object.create(Terrain.prototype),{scene:new T.Scene(),mat:new T.MeshBasicMaterial(),map:new Map(),baseTiles:new Map(),baseSectors:[],interactiveLite:true});
terrain.buildCoverage();
assert.equal(terrain.coverageStats.landTiles,954);assert.equal(terrain.baseSectors.length,140);assert.equal(terrain.coverageStats.missingKnown,0);
const sectors=terrain.baseSectors,states=new Map(sectors.map(s=>[s,{legacy:s.mesh.geometry.index.array.slice(),gpu:s.mesh.geometry.index.array.slice()}]));
const bytes=a=>Buffer.from(a.buffer,a.byteOffset,a.byteLength);
const touched=new Set();let changes=0,flushes=0,compares=0,gpuChecks=0,mergedUploadBytes=0,legacyFullBytes=0;
function gpuUpload(){
 for(const s of touched){const index=s.mesh.geometry.index,st=states.get(s),ranges=index.updateRanges.map(r=>[r.start,r.start+r.count]).sort((a,b)=>a[0]-b[0]),merged=[];
  for(const r of ranges){const last=merged.at(-1);if(last&&r[0]<=last[1])last[1]=Math.max(last[1],r[1]);else merged.push(r.slice())}
  for(const [a,b] of merged){st.gpu.set(index.array.subarray(a,b),a);mergedUploadBytes+=(b-a)*index.array.BYTES_PER_ELEMENT;}
  assert.equal(Buffer.compare(bytes(st.gpu),bytes(index.array)),0,'GPU mirror entire index buffer');index.clearUpdateRanges();gpuChecks++;
 }
 touched.clear();
}
function apply(ops){
 const dirty=new Set();
 for(const [e,masked] of ops){if(e.masked===masked)continue;terrain.maskBase(e.cx+','+e.cz,masked);dirty.add(e.sector);changes++;}
 terrain.flushCoverage();flushes++;
 for(const s of dirty){const st=states.get(s),index=s.mesh.geometry.index;let n=0;for(const e of s.entries)if(!e.masked){const a=s.original.subarray(e.indexStart,e.indexStart+e.indexCount);st.legacy.set(a,n);n+=a.length;}
  legacyFullBytes+=st.legacy.byteLength;
  assert.equal(Buffer.compare(bytes(index.array),bytes(st.legacy)),0,'legacy complete index array parity');
  assert.equal(s.mesh.geometry.drawRange.start,0);assert.equal(s.mesh.geometry.drawRange.count,n);assert.equal(s.count,n);assert.equal(s.mesh.visible,n>0);compares++;touched.add(s);
 }
 if(flushes%7===0)gpuUpload();
}
for(const s of sectors){const e=s.entries.at(-1);apply([[e,true]]);apply([[e,false]]);}
const entries=sectors.flatMap(s=>s.entries);apply(entries.map(e=>[e,true]));apply(entries.map(e=>[e,false]));
let seed=0x6f1a8db9;const rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed;};
for(let i=0;i<1500;i++){const ops=[];for(let j=0;j<1+(rnd()%7);j++){const e=entries[rnd()%entries.length];ops.push([e,!!(rnd()&0x10000)]);}apply(ops);}
apply(entries.map(e=>[e,false]));gpuUpload();
assert.equal(terrain.coarseDirtySectors.size,0);assert.equal(terrain.coarseIndexStats.dirtySectors,compares);assert.equal(terrain.coarseIndexStats.legacyBytes,legacyFullBytes);assert(terrain.coarseIndexStats.drawRangeOnly>0);assert(terrain.coarseIndexStats.requestedRangeBytes<legacyFullBytes);
const rounds=7,calls=100000,legacyMs=[],newMs=[];
function bench(enabled){terrain.coarseIndexRanges=enabled;const t=performance.now();for(let i=0;i<calls;i++)terrain.flushCoverage();return performance.now()-t;}
// Warm both paths first; alternating measurement ordering limits drift.
bench(false);bench(true);for(let i=0;i<rounds;i++){if(i%2){newMs.push(bench(true));legacyMs.push(bench(false));}else{legacyMs.push(bench(false));newMs.push(bench(true));}}
terrain.coarseIndexRanges=true;
const median=a=>a.slice().sort((a,b)=>a-b)[a.length>>1];const h=createHash('sha256');for(const s of sectors)h.update(bytes(s.mesh.geometry.index.array));
console.log(JSON.stringify({actualBoundDEM:true,landTiles:entries.length,sectors:sectors.length,changes,flushes,dirtySectorComparisons:compares,gpuMirrorChecks:gpuChecks,fullIndexDigest:h.digest('hex'),legacyFullBytes,requestedRangeBytes:terrain.coarseIndexStats.requestedRangeBytes,mergedSimulatedUploadBytes:mergedUploadBytes,requestedSavingsPercent:100*(1-terrain.coarseIndexStats.requestedRangeBytes/legacyFullBytes),drawRangeOnly:terrain.coarseIndexStats.drawRangeOnly,emptyFlushBenchmark:{callsPerRound:calls,rounds,legacyMs,newMs,legacyMedianMs:median(legacyMs),newMedianMs:median(newMs)},scope:'Exact real production Terrain.buildCoverage, mask/flush hook, entire CPU buffer and delayed GPU update-range replay. Byte counters model requested GPU upload, not measured browser GL. Timing only idle flush CPU microbench, no FPS claim.'},null,2));
