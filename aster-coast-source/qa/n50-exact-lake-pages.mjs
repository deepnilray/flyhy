import assert from 'node:assert/strict';import crypto from 'node:crypto';import {gunzipSync,gzipSync} from 'node:zlib';
import {sharedN50,terrainDecodeStats} from '../src/data/shared-terrain-decode.js';import * as geo from '../src/data/shared-geography-b64.js';
const specs=[['packedGeo14',664*750,812],['packedGeo06',1018*903,1369],['packedGeo13',2760*2000,4774]];
let checked=0,sourceBytes=0,storageBytes=0,rows=[];
for(const [key,count,pageCount] of specs){const encoded=geo[key],raw=gunzipSync(Buffer.from(encoded,'base64')),before=terrainDecodeStats(),a=sharedN50(encoded,count),b=sharedN50(encoded,count);assert.strictEqual(a,b);const p=await a;assert.strictEqual(await b,p);assert.equal(p.n50.length,count);assert.equal(p.n50.buffer.byteLength,count);assert.equal(p.n50PageCount,pageCount);assert.equal(terrainDecodeStats().decodes-before.decodes,1);assert.equal(terrainDecodeStats().hits-before.hits,1);assert.throws(()=>sharedN50(encoded,count+1),/dimensions/);
 // Compare every value, including sentinel/default and non-lake cells,
 // to exact little-endian original source raster, not just sampled lakes.
 const v=new DataView(raw.buffer,raw.byteOffset+count,count*2),m=raw.subarray(0,count);let valid=0,outside=0;
 assert(Buffer.from(p.n50).equals(m),'classification changed');
 for(let i=0;i<count;i++){const expected=v.getInt16(i*2,true);assert.equal(p.lakeAt(i),expected);if(expected!==-32768){valid++;if(m[i]!==3)outside++;}checked++;}
 assert.equal(p.lakeAt(-1),undefined);assert.equal(p.lakeAt(count),undefined);assert.equal(p.lakeAt(.5),undefined);assert.equal(p.lakeAt(NaN),undefined);
 sourceBytes+=raw.byteLength;storageBytes+=p.n50StorageBytes;rows.push({key,count,pageCount,valid,outside,sha256:crypto.createHash('sha256').update(raw).digest('hex'),sourceBytes:raw.byteLength,storageBytes:p.n50StorageBytes});
}
assert.equal(checked,6937254);assert.equal(sourceBytes,20811762);assert.equal(storageBytes,8044286);
const invalid=Buffer.from('invalid N50 gzip').toString('base64'),old=terrainDecodeStats().cached;const f=sharedN50(invalid,1);assert.strictEqual(f,sharedN50(invalid,1));await assert.rejects(f);assert.equal(terrainDecodeStats().cached,old);
const example=gzipSync(Buffer.from([3,1,0x34,0x12,0,0x80])).toString('base64');await assert.rejects(sharedN50(example,1),/dimensions/);const ok=await sharedN50(example,2);assert.deepEqual([...ok.n50],[3,1]);assert.equal(ok.lakeAt(0),0x1234);assert.equal(ok.lakeAt(1),-32768);
console.log(JSON.stringify({pass:true,checked,sourceBytes,storageBytes,saved:sourceBytes-storageBytes,rows},null,2));
