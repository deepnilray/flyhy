// V36 regression: accessible Citation X mild/full pitch, both real runways, weather and delays.
import assert from 'node:assert/strict';
import * as m from '../runtime-v36/chunk-Z7LI7W3I.js';
let passed=0;
for(const dep of ['airport','leknes'])for(const weather of ['clear','rain','maritime','storm'])for(const pitch of [.25,.4,.75,1])for(const delay of [0,8,10]){
 const a=m.N(dep,'jet','accessible');let peak=0,initial=m.b(a.y),liftoff=null;
 for(let i=0;i<35*60;i++){
   const wx=weather==='maritime'?m.f({time:a.time,x:a.x,z:a.z,season:'auto'}):null;
   m.P(a,{pitch:a.time>=delay?pitch:0,throttle:1,weather,...wx?{wind:wx.wind,wetness:wx.wet}:{}},1/60);
   if(a.phase==='airborne'&&!liftoff)liftoff=a.time;
   peak=Math.max(peak,m.b(a.y)-initial);
   assert.equal(a.crashes,0,JSON.stringify({dep,weather,pitch,delay,phase:a.phase}));
   assert.equal(a.landings,0,JSON.stringify({dep,weather,pitch,delay,phase:a.phase}));
 }
 assert(liftoff&&peak>=60&&a.phase==='airborne',JSON.stringify({dep,weather,pitch,delay,liftoff,peak,phase:a.phase}));
 passed++;
}
console.log(passed+' accessible wind and delayed-rotation regressions passed.');
