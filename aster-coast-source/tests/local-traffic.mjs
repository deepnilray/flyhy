import assert from 'node:assert/strict';
import {circuitAt,trafficReport} from '../src/core/traffic.js';
for(const id of ['airport','leknes']){
 const field={id,x:0,z:0};
 for(let t=0;t<240;t+=3){
  const p=circuitAt(field,t),q=circuitAt(field,t+.01);
  assert(Math.abs((q.x-p.x)*100-p.speed*Math.sin(p.heading))<.02);
  assert(Math.abs((q.z-p.z)*100+p.speed*Math.cos(p.heading))<.02);
  assert.deepEqual(p,circuitAt(field,t));
  const own={x:p.x,z:p.z+1852,heading:0,time:t,y:p.y-304.8};
  const r=trafficReport(own,field);
  assert.equal(r.clock,12);assert.equal(r.height,1000);assert(Math.abs(r.distance-1852)<1e-8);
 }
}
console.log('PASS shared heading, movement, range, clock bearing, relative altitude, paused time');
