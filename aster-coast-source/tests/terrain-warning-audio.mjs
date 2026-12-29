import assert from 'node:assert/strict';import {createFlightSoundState,flightSoundFrame} from '../source-v19/flight-audio.js';
const s=createFlightSoundState();let time=0;
function tick(warning){const f={aircraft:'prop',phase:'airborne',warning,near:200,speed:55,time:time+=.05,throttle:.7};flightSoundFrame(s,f,{active:true,dt:.05});return s.events.filter(x=>x.type==='terrain');}
tick('');assert.equal(tick('TERRAIN AHEAD').length,1,'first warning immediate');
let flicker=0;for(let i=0;i<10;i++){flicker+=tick('').length;flicker+=tick('TERRAIN AHEAD').length;}assert.equal(flicker,0,'short boundary flicker must not spam each sample');
assert.equal(tick('PULL UP').length,1,'urgent escalation immediate');
let sustained=0;for(let i=0;i<65;i++)sustained+=tick('PULL UP').length;assert(sustained>=2&&sustained<=3,'sustained genuine alert continues at normal cadence');
for(let i=0;i<40;i++)tick('');assert.equal(tick('TERRAIN AHEAD').length,1,'new alert after clear period immediate');
for(let i=0;i<40;i++)tick('');assert.equal(tick('TERRAIN · CLIMB').length,1,'Full-mode climb warning immediate');assert.equal(tick('TERRAIN · CLIMB').length,0,'Full-mode warning preserves cooldown');
console.log('PASS immediate genuine caution, urgent escalation, sustained warning and no flicker spam');
