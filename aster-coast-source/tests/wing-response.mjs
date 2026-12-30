import assert from 'node:assert/strict';
import {createFullFlightDynamics} from '../src/core/full-flight-dynamics.js';
import * as world from '../src/adapters/release-physics/chunk-Z7LI7W3I.js';
const sim=createFullFlightDynamics(world),rad=Math.PI/180;
for(const type of ['prop','jet']){
 const m=sim.models[type];
 for(const flap of [0,.5,1]){
  const sample=a=>sim.aeroCoefficients(m,a,flap,0,.1,500);
  const {stallAlpha:p,stallAlphaNeg:n}=sample(0);
  for (const [limit,sign] of [[p,1],[n,-1]]){
   const sep=d=>sim.separationResponse(m,sample(limit+d*sign*rad));
   assert.equal(sep(-1),0);assert.equal(sep(0),0);
   assert(sep(.01)<.001&&sep(5)>0&&sep(5)<1);assert.equal(sep(15),1);
   assert(Math.abs(sample(limit+sign*5*rad).cl)<Math.abs(sample(limit).cl));
   assert(!sample(limit-sign*.2*rad).stalled);
   assert(sample(limit+sign*.2*rad).stalled);
   console.log(type,flap,sign,'break',limit/rad,'CL at 5° past break',sample(limit+sign*5*rad).cl);
  }
 }
}
