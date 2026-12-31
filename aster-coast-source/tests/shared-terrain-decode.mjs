import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import {gzipSync, gunzipSync} from 'node:zlib';
import {sharedTerrainBuffer,sharedLakeHeights,sharedN50,terrainDecodeStats} from '../src/data/shared-terrain-decode.js';
import * as geo from '../src/data/shared-geography-b64.js';
import {toWorld} from '../src/data/world-frame.js';
const hash=x=>crypto.createHash('sha256').update(x).digest('hex');
const before=terrainDecodeStats();
const flight=await import('../src/adapters/flight-release.js');
const physicsStats=terrainDecodeStats();
assert.equal(physicsStats.decodes-before.decodes,18);
const renderer=await import('../source-v19/lofoten-terrain.js');
const raster=await import('../source-v19/lofoten-data.js');
const physics=await import('../src/adapters/release-physics/chunk-Z7LI7W3I.js');
const rendererStats=terrainDecodeStats();
assert.equal(rendererStats.decodes,physicsStats.decodes,'renderer must not decode packed geography again');
assert.equal(rendererStats.hits-physicsStats.hits,16);
for(const [p,r] of [[physics.h,raster.DEM_WIDE],[physics.i,raster.DEM_NEAR],[physics.g,raster.DEM_REGION]]){
 assert.strictEqual(p.raw.buffer,r.raw.buffer);
 assert.strictEqual(p.n50.buffer,r.n50.buffer);
 assert.strictEqual(p.lakeAt,r.lakeAt);
 assert.equal(p.n50.byteLength,p.width*p.height);
 assert.equal(p.n50.buffer.byteLength,p.n50.byteLength);
}
let bytes=0;const refs=[];
for(const [key,encoded] of Object.entries(geo)){
 const original=gunzipSync(Buffer.from(encoded,'base64')),buf=await sharedTerrainBuffer(encoded);
 assert.equal(hash(Buffer.from(buf)),hash(original),key);bytes+=buf.byteLength;refs.push({key,buf,sha:hash(original)});
}
assert.equal(refs.length,16);assert.equal(bytes,39187177);
const aligned=new Uint8Array([1,2,3,4]);assert.strictEqual(sharedLakeHeights(aligned).buffer,aligned.buffer);
const unaligned=new Uint8Array([0,1,2,3,4]).subarray(1);assert.deepEqual([...sharedLakeHeights(unaligned)],[...new Int16Array(Uint8Array.from(unaligned).buffer)]);
const valid=gzipSync(Buffer.from('new unique concurrent test')).toString('base64');
const p=sharedTerrainBuffer(valid),q=sharedTerrainBuffer(valid);assert.equal(p,q);assert.strictEqual(await p,await q);
const bad=Buffer.from('invalid gzip test').toString('base64'),old=terrainDecodeStats().cached;const f=sharedTerrainBuffer(bad);assert.equal(f,sharedTerrainBuffer(bad));await assert.rejects(f);assert.equal(terrainDecodeStats().cached,old);const retry=sharedTerrainBuffer(bad);assert.notEqual(retry,f);await assert.rejects(retry);assert.equal(terrainDecodeStats().cached,old);
const load=n=>fs.readFile(new URL('../public/'+n,import.meta.url));
const b=flight.makeFlightRelease(),manifest=JSON.parse(await load('data/full-terrain-manifest.json')),pack=await load('lofoten10m.fdtpack');
await b.prepare({manifest,pack:new Blob([pack]),baseURL:'file:///unused/'});
let random=39;const rand=()=>((random=(Math.imul(random,1664525)+1013904223)>>>0)/4294967296),terrain=crypto.createHash('sha256');
for(let i=0;i<12000;i++){const pos=toWorld(415215+82770*rand(),7528215+59970*rand());terrain.update(JSON.stringify([b.rawHeight(pos.x,pos.z),b.mappedSurface(pos.x,pos.z),b.detailResolution(pos.x,pos.z)]));renderer.baseLofotenHeight(pos.x,pos.z)}
const terrainHash=terrain.digest('hex');assert.equal(terrainHash,'016cf1aea376798030f3c85690b3c186eb01161d311b03bf88ae9b0d270d8c8b');
// V8 versions can differ in the final bits of trigonometric results.
// Compare every numeric flight sample at 1e-8 absolute resolution; keep
// exact phase/warning strings and the terrain/buffer hashes above.
const traceBin=n=>{assert(Number.isFinite(n));const q=Math.round(n*1e8);assert(Number.isSafeInteger(q));return q};
const s=b.spawn({departure:'coast',aircraft:'prop',mode:'full'}),trace=crypto.createHash('sha256'),numericTrace=crypto.createHash('sha256');
for(let i=0;i<2400;i++){b.step(s,{...b.environmentCommand(s,{weather:'maritime'}),pitch:0.05*Math.sin(i/150),roll:0.08*Math.sin(i/300),throttleSet:.65,brake:false,surfaceHeight:b.surfaceHeight},1/60);const row=[s.x,s.y,s.z,s.heading,s.pitch,s.speed,s.vertical];trace.update(JSON.stringify([...row,s.phase,s.warning]));numericTrace.update(JSON.stringify([...row.map(traceBin),s.phase,s.warning]))}
const flightHash=trace.digest('hex'),numericFlightHash=numericTrace.digest('hex');assert.equal(numericFlightHash,'85462cafb11f6ecf602cb11a82f5085e5064d480852133f44f30f025b52cec0d');assert.equal(s.phase,'airborne');
for(const {key,buf,sha} of refs)assert.equal(hash(Buffer.from(buf)),sha,key+' mutated or detached');
console.log(JSON.stringify({physicsStats,rendererStats,sharedSourceBytes:bytes,terrainHash,flightHash,numericFlightHash,phase:s.phase,allSharedBuffersUnchanged:true}));
