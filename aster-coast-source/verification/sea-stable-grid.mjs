import assert from 'node:assert/strict';
import * as T from '../source-v19/vendor/three.module.min.js';
import {createSeaGrid} from '../source-v19/sea-grid.js';
const grid=createSeaGrid(T),position=grid.geometry.attributes.position,index=grid.geometry.index.array,original=position.array.slice();
assert.equal(grid.triangleCount,1536);assert.equal(position.count,801);
const edge=new Map();
for(let i=0;i<index.length;i+=3)for(const [a,b] of [[index[i],index[i+1]],[index[i+1],index[i+2]],[index[i+2],index[i]]]){
 const k=a<b?a+':'+b:b+':'+a;edge.set(k,(edge.get(k)||0)+1);
}
assert.equal([...edge.values()].filter(n=>n===1).length,64);assert([...edge.values()].every(n=>n===1||n===2));
for(const h of [45000,66000,129000,200000,45000]){
 grid.updateHalf(h);let areaSum=0;
 for(let i=0;i<index.length;i+=3){
  const a=index[i],b=index[i+1],c=index[i+2],u=position.getX(b)-position.getX(a),v=position.getY(b)-position.getY(a),p=position.getX(c)-position.getX(a),q=position.getY(c)-position.getY(a),area=(u*q-v*p)/2;
  assert(area>=0);areaSum+=area;
 }
 assert.equal(areaSum,4*h*h);assert.equal(grid.half,h);
 assert.deepEqual(position.array.slice(0,-64*3),original.slice(0,-64*3));
 assert.equal(grid.geometry.boundingSphere.radius,Math.SQRT2*h);
 assert.deepEqual(grid.geometry.boundingBox.min.toArray(),[-h,-h,0]);assert.deepEqual(grid.geometry.boundingBox.max.toArray(),[h,h,0]);
}
console.log('PASS sea grid manifold edge counts, exact area, nonnegative winding, fixed inner vertices and bounds over five extents; one indexed mesh, '+grid.triangleCount+' triangles');
