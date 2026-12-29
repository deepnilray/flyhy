import assert from 'node:assert/strict';
import {SimulationClock} from '../src/core/clock.js';
import {instrumentReadout,analogNeedle} from '../src/core/instruments.js';
import {toWorld,toProjected,FRAME} from '../src/data/world-frame.js';
import {triangleHeight} from '../src/data/terrain-safety.js';
for(const [e,n] of [[FRAME.east,FRAME.north],[415215,7528215],[497985,7588185],[491349,7582392]]){
 const v=toWorld(e,n),p=toProjected(v.x,v.z);assert(Math.hypot(e-p.east,n-p.north)<1e-7)
}
const state={phase:'parked',physicsMode:'full',aircraft:'jet',speed:30,groundSpeed:25,y:1000,vertical:-2,heading:0,throttle:.4,near:100};
const air={tasKnots:58,iasKnots:51};
let m=instrumentReadout(state,air);assert.equal(m.speedKind,'GS');assert.equal(m.speedKnots,25*1.943844);
state.phase='airborne';m=instrumentReadout(state,air);assert.equal(m.speedKind,'IAS');assert.equal(m.speedKnots,51);assert(m.indicatedApproximate);
state.physicsMode='accessible';m=instrumentReadout(state,air);assert.equal(m.speedKind,'TAS');assert.equal(m.speedKnots,58);assert.equal(m.altitudeFeet,3280.84);assert.equal(m.headingDeg,12.470000000000027);
assert.equal(analogNeedle(0,0,20000),Math.PI*.75);assert.equal(analogNeedle(10000,0,20000),0);assert.equal(analogNeedle(20000,0,20000),-Math.PI*.75);
assert.equal(triangleHeight([0,10,20,30],1,0,0,1,.5,.5),15);
const s={x:0,y:100,z:0,near:100,phase:'airborne',heading:0};
const c=new SimulationClock({state:s,step:(state,cmd,dt)=>state.x+=dt*60});
c.advance(1000);for(let i=1;i<=60;i++)c.advance(1000+1000*i/60);assert.equal(c.tick,60);assert.equal(s.x,60);
c.setPaused(true,2000);c.advance(10000);assert.equal(c.tick,60);c.setPaused(false,10000);c.advance(10100);assert.equal(c.tick,66);
console.log('PASS metre frame, typed instruments, gauge calibration, indexed triangle surface, fixed-step clock and pause contracts');
