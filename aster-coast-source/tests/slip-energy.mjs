import assert from 'node:assert/strict';
import {createFullFlightDynamics} from '../src/core/full-flight-dynamics.js';
import * as world from '../src/adapters/release-physics/chunk-Z7LI7W3I.js';
const sim=createFullFlightDynamics(world);
const close=(x,y)=>assert(Math.abs(x-y)<1e-8,`${x} vs ${y}`);
for(const type of ['prop','jet']){
 const m=sim.models[type],speed=type==='jet'?95:48;
 const run=(angle,roll=0,pitch=.05,wind=0)=>sim.forceSnapshot({
  phase:'airborne',heading:0,pitch,roll:0,y:500,
  vx:speed*Math.sin(angle)+wind,vz:-speed*Math.cos(angle),controlRoll:roll
 },{wind:{x:wind,y:0,z:0}},m,0);
 const neutral=run(0),angle=Math.PI/18,a=run(angle),b=run(-angle);
 close(a.drag,b.drag);close(a.drag,run(angle,0,.05,10).drag);
 close(a.drag-neutral.drag,a.q*m.area*.9*m.sideSlope*Math.sin(angle)**2);
 assert(a.drag>run(angle/2).drag&&run(angle/2).drag>neutral.drag);
 const left=run(0,1),right=run(0,-1);
 assert(left.drag>neutral.drag&&left.aileron.yaw>0);
 close(left.drag,right.drag);close(left.aileron.yaw,-right.aileron.yaw);
 assert(run(0,1,-.15).aileron.yaw<0);
 close(run(0,1,.75).aileron.yaw,0);
 close(neutral.aileron.yaw,0);close(neutral.aileron.drag,0);
 for(const f of [a,b,neutral,left,right]){
  const power=f.force.reduce((v,t,i)=>v+t*f.av[i],0);
  close(power/speed,f.thrust*f.axes.f.reduce((v,t,i)=>v+t*f.av[i],0)/speed-f.drag);
 }
 console.log(type,'drag N straight / 10-degree slip',neutral.drag,a.drag,'adverse yaw coefficient',left.aileron.yaw);
}
