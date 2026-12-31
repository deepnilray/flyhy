import assert from 'node:assert/strict';
import {rainMotion} from '../source-v19/atmosphere.js';
import {coastalWind} from '../src/core/coastal-weather.js';
import {createFullFlightDynamics} from '../src/core/full-flight-dynamics.js';
import * as world from '../src/adapters/release-physics/chunk-Z7LI7W3I.js';

const solver=createFullFlightDynamics(world);
const pose={x:-404,z:26,y:230,phase:'airborne',heading:0,roll:0,pitch:0,
 speed:50,vertical:-2,vx:11,vz:-48,vy:-2,time:3600};
for(const weather of ['rain','storm']){
 const motion=rainMotion(pose,weather);
 const {wind}=solver.forceSnapshot(pose,{weather},solver.models.prop,0);
 assert.deepEqual([motion.wx,motion.wy,motion.wz],wind);
 assert.deepEqual([motion.vx,motion.vy,motion.vz],[11,-2,-48]);
}
const stations=[{x:-10,z:0,gust:3},{x:4,z:1,gust:1}];
const observed=coastalWind(pose,stations);
const first=rainMotion(pose,'rain',observed);
assert.deepEqual([first.wx,first.wy,first.wz],[observed.x,observed.y,observed.z]);
// Instantaneous wind changes affect the shutter angle but cannot move
// any drops during pause. Even after an hour, only one frame is integrated.
const next={x:12,y:-.5,z:7};
const dt=1/32;
const step=rainMotion(pose,'rain',next,first,pose.time+dt);
for(const k of ['x','y','z'])assert.equal(step[k],.5*dt*(observed[k]+next[k]));
const paused=rainMotion(pose,'rain',observed,step,step.time);
for(const k of ['x','y','z'])assert.equal(paused[k],step[k]);
const reset=rainMotion(pose,'rain',next,paused,0);
assert.deepEqual([reset.x,reset.y,reset.z],[0,0,0]);
const taxi=rainMotion({...pose,vz:0,vx:0,vertical:0},'storm');
assert.deepEqual([taxi.vx,taxi.vy,taxi.vz],[0,0,0]);
const fallback=rainMotion({track:Math.PI/2,groundSpeed:20},'rain',next,null,0);
assert.equal(fallback.vx,20);assert(Math.abs(fallback.vz)<1e-10);
console.log('PASS rain and storm solver parity, crosswind drift, gusts, pause, restart, parked and track fallback');
