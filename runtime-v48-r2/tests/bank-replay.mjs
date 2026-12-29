// Drive the shipped Full solver through the experimental source clock. This
// checks equal simulation time across different render cadences, not GPU FPS.
import assert from 'node:assert/strict'
import {N as spawn, P as step} from '../chunk-Z7LI7W3I.js'
import {SimulationClock} from '../../engine-next/src/core/clock.js'
const rates=[15,24,30,45,60,90,120,144]
const seconds=8
function readCommand(tick, time){
  const second=Math.floor(time)
  const roll=[.8,.4,0,-.8,-.4,0,-.4,.4][second]
  const pitch=[0,.1,.2,.1,0,-.05,0,.05][second]
  return {roll,pitch,rudder:-.05*roll}
}
let count=0
for(const type of ['jet','prop','concorde']){
  let reference
  for (const hz of rates) {
    const state=spawn('coast',type,'full')
    const clock=new SimulationClock({step,state,readCommand})
    clock.reset(0)
    for (let frame=1;frame<=seconds*hz;frame++) {
      clock.advance(1000*frame/hz)
      const pose=clock.renderPose()
      assert.equal(pose.phase,'airborne')
      assert(Math.abs(pose.pitch)<=85*Math.PI/180)
      assert(Number.isFinite(pose.roll+pose.heading))
    }
    assert.equal(clock.time,seconds)
    const position=[state.x,state.y,state.z,state.pitch,state.roll,state.heading,state.speed]
    assert(position.every(Number.isFinite))
    if(reference)assert.deepEqual(position,reference)
    else reference=position
    count++
  }
  console.log(type,reference.map(v=>v.toFixed(5)))
}
console.log(count,'bank input replays, identical final pose at all render rates')
