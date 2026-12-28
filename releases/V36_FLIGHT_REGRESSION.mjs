// Run: node releases/V34_FLIGHT_REGRESSION.mjs
// Calls the actual shipped physics with its default terrain/runway geometry. No flat-world substitute.
import assert from 'node:assert/strict';
import * as sim from '../runtime-v36/chunk-Z7LI7W3I.js';
let passed=0;
for(const departure of ['airport','leknes']) for(const aircraft of ['jet','prop']) for(const pitch of [.35,.65,1]){
  const a=sim.N(departure,aircraft,'accessible'), initial=sim.b(a.y);
  let liftoff=null, peak=0;
  for(let i=0;i<35*60;i++){
    sim.P(a,{pitch,roll:0,rudder:0,throttle:1,brake:false,weather:'maritime'},1/60);
    if(a.phase==='airborne'&&!liftoff) liftoff=a.time;
    assert.equal(a.crashes,0,departure+' '+aircraft+' pitch='+pitch+' crash');
    assert.equal(a.landings,0,departure+' '+aircraft+' pitch='+pitch+' false landing');
    peak=Math.max(peak,sim.b(a.y)-initial);
  }
  assert(liftoff&&peak>60&&a.phase==='airborne',JSON.stringify({departure,aircraft,pitch,liftoff,peak,phase:a.phase}));
  passed++;
}
for(const departure of ['airport','leknes']) for(const aircraft of ['jet','prop']) for(const rotation of [.65,.8,1]){
  const a=sim.N(departure,aircraft,'full'), initial=sim.b(a.y);
  let liftoff=null,peak=0;
  for(let i=0;i<45*60;i++){
    const airborne=a.phase==='airborne', age=liftoff===null?0:a.time-liftoff;
    // Full mode requires relaxing pitch after rotation; holding full elevator is not a climb command.
    const pitch=!airborne?rotation:age<2?.2:Math.max(-.3,Math.min(.3,(.11-a.gamma)*2-.45*a.pitchRate));
    sim.P(a,{pitch,throttle:1,gear:!airborne||age<3,flaps:airborne&&age>10?0:.45,weather:'maritime'},1/60);
    if(a.phase==='airborne'&&liftoff===null) liftoff=a.time;
    assert.equal(a.crashes,0,departure+' '+aircraft+' rotation='+rotation+' crash');
    assert.equal(a.landings,0,departure+' '+aircraft+' rotation='+rotation+' false landing');
    peak=Math.max(peak,sim.b(a.y)-initial);
  }
  assert(liftoff&&peak>100&&a.phase==='airborne',JSON.stringify({departure,aircraft,rotation,liftoff,peak,phase:a.phase}));
  passed++;
}
console.log(passed+' departure-to-climb regressions passed.');
