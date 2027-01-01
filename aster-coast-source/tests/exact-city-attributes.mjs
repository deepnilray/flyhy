import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import * as T from '../source-v19/vendor/three.module.min.js';
import {exactStaticFloatAttribute as pack} from '../source-v19/exact-static-float-attribute.js';
import {makeGeographicScenery} from '../source-v19/lofoten-scenery.js';
import {prepareOsmSource} from '../source-v19/lofoten-osm-data.js';
await prepareOsmSource();
for(const [values,Ctor] of [[[0,10,255],Uint8Array],[[-128,0,127],Int8Array],[[0,256,65535],Uint16Array],[[-32768,32767],Int16Array],[[1,0.125],Float32Array],[[-0,1],Float32Array],[[70000,0],Float32Array]]){
 const a=pack(values,1);assert(a.array instanceof Ctor);assert.equal(a.normalized,false);assert.equal(a.gpuType,T.FloatType);assert.deepEqual([...new Float32Array(a.array)],[...new Float32Array(values)]);
}
// Historical full-attribute baseline remains pinned. Road ribbons are
// explicitly disabled only in this test. Candidate topology has an independent
// digest and exact size; all packing and GPU-type assertions still apply.
globalThis.location={search:"?geoAttributePrune=off&geoSparseBacking=off"};
function measure(roadRibbons){
 const g=makeGeographicScenery({height:()=>4,land:()=>true,roadShoreFloor:()=>-Infinity,roadRibbons});
 const hs=crypto.createHash('sha256'),seen=new Set(),counts={};let total=0;
 g.traverse(o=>{if(!o.geometry||seen.has(o.geometry))return;seen.add(o.geometry);hs.update('mesh:'+seen.size);for(const k of ['geoKind','geoRoad','geoFacade']){const a=o.geometry.getAttribute(k);if(!a)continue;assert.equal(a.normalized,false);assert.equal(a.gpuType,T.FloatType);assert.equal(a.isInterleavedBufferAttribute,undefined);
  const r=counts[k]??={bytes:0,count:0,typed:{}};r.bytes+=a.array.byteLength;r.count++;r.typed[a.array.constructor.name]=(r.typed[a.array.constructor.name]??0)+1;total+=a.array.byteLength;
  hs.update(k+':'+a.itemSize+':'+a.count);const f=a.array instanceof Float32Array?a.array:new Float32Array(a.array);hs.update(Buffer.from(f.buffer,f.byteOffset,f.byteLength))}});
 return {digest:hs.digest('hex'),counts,total,geometries:seen.size};
}
const baseline=measure(false);assert.equal(baseline.digest,'beff1b2e56ea59c651405b31d9164db08da2a0dbc7c06479e124cfca879f6389');assert.equal(baseline.geometries,1082);assert.equal(baseline.total,31990476);
const candidate=measure(true);assert.equal(candidate.digest,'8d5330357b9da90758b7aef259aabce3d9349975105766e63db7e9bdbcbfca37');assert.equal(candidate.geometries,1082);assert.equal(candidate.total,31992432);
console.log(JSON.stringify({baseline,candidate,baselineBytes:56269104,saved:56269104-candidate.total}));
