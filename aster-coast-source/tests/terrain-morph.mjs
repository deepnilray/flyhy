import assert from 'node:assert/strict';
import {morphIndices,captureSurface,blendSurface} from '../source-v19/terrain-morph.js';
const tile=n=>({userData:{terrain:{n}},geometry:{attributes:{
 normal:{array:new Int16Array(3*(n+1)**2).fill(-1000)},color:{array:new Uint8Array(3*(n+1)**2).fill(100)}
}}});
const a=tile(256),b=tile(8),id=255*257+255,ids=morphIndices(256,[1+257,id]);
assert.equal(ids[1],65790);assert(morphIndices(128,[1]) instanceof Uint16Array);
b.geometry.attributes.normal.array.fill(2000);b.geometry.attributes.color.array.fill(200);
const m={ids,surface:captureSurface(a,b,ids)},v=a.geometry.attributes;
for(const u of [0,.5,1,0,1]){
 blendSurface(m,u);
 assert.equal(v.normal.array[id*3],2000-3000*u);
 assert.equal(v.color.array[id*3],200-100*u);
 assert.equal(v.normal.array[(id%65536)*3],-1000);
}
console.log('PASS last interior row, packed normal and color blend, cancellation and restoration');
