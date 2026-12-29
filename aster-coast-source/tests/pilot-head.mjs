import assert from 'node:assert/strict';
import * as T from '../source-v19/vendor/three.module.min.js';
import {cockpitComposition} from '../source-v19/cockpit-view.js';
import {createPilotHead} from '../src/core/pilot-head.js';
import {createFlightSoundState,flightSoundFrame} from '../source-v19/flight-audio.js';

const still = {x:0,y:0,z:0,pitch:0};
const air = Object.freeze({time:0,phase:'airborne',cam:'cockpit',aircraft:'prop',speed:40,heading:0,load:1});
function contact(hz, sinkRate) {
  const head = createPilotHead();
  const audio = createFlightSoundState();
  const sample = Object.freeze({sinkRate,speed:40});
  const events=[];
  head(air,true);
  flightSoundFrame(audio,air);
  let lowest=0;
  for(let i=1;i<=hz;i++){
    const f=Object.freeze({...air,time:i/hz,phase:'landed',landings:1,vertical:0,landingSample:sample});
    const pose=head(f,true);
    lowest=Math.min(lowest,pose.y);
    assert(pose.y>=-.019 && pose.y<=0 && Math.abs(pose.pitch)<.004);
    if(i===hz)assert(Math.abs(pose.y)<1e-8);
    events.push(...flightSoundFrame(audio,f,{dt:1/hz}).events);
  }
  const hits=events.filter(e=>e.type==='touchdown');
  assert.equal(hits.length,1);
  return {mm:-1000*lowest,strength:hits[0].strength};
}
for(const hz of [30,60,120]){
  const soft=contact(hz,.84),firm=contact(hz,2.53);
  assert(soft.mm>4&&firm.mm>soft.mm&&firm.strength>soft.strength);
  assert(Math.abs(firm.mm-contact(120,2.53).mm)<1);
  console.log({hz,soft,firm});
}

const pref={matches:false},sample=createPilotHead(pref);
assert.deepEqual(sample(air,true),still);
let braking;
for(let i=1;i<=60;i++)braking=sample({...air,time:i/60,speed:40-5*i/60},true);
assert(braking.z<-.007 && braking.z>=-.012,'body moves forward under braking');
const frozen={...braking};
assert.deepEqual(sample({...air,time:1,speed:35},true),frozen,'stationary clock freezes pose');
assert.deepEqual(sample(air,true),still,'checkpoint rewind');
for(const off of [{photoMode:true},{groundScene:{}},{phase:'parked'},{phase:'crashed'},{aircraft:'jet'}]){
  sample(air,true);
  assert.deepEqual(sample({...air,time:.05,speed:30,...off},true),still);
}
assert.deepEqual(sample({...air,time:2,speed:25},true),still,'large time skip');
assert.deepEqual(sample({...air,time:2.1,speed:28},false),still,'clear and panel views');
pref.matches=true;
sample(air,true);
assert.deepEqual(sample({...air,time:.05,speed:30},true),still,'reduced motion');

const turn=createPilotHead(),bank=.4;
turn({...air,roll:bank},true);
for(let i=1;i<=120;i++){
  const heading=2*Math.PI-9.81*Math.tan(bank)/40*i/60;
  const pose=turn({...air,time:i/60,roll:bank,heading},true);
  assert(Math.abs(pose.x)<1e-6,'coordinated turn and heading wrap');
}
const s=createFlightSoundState();
let detents=0;
for(let i=0;i<=120;i++){
  const v=flightSoundFrame(s,{...air,time:i/60,flaps:Math.min(1,i/60),flapTarget:1},{dt:1/60});
  if(i===20)assert(v.gearGain>0);
  if(i===120)assert.equal(v.gearGain,0);
  detents+=v.events.filter(e=>e.type==='detent').length;
}
assert.equal(detents,1);
// Exercise the corners of the allowed eye box at the runway seat, including
// combinations which a single seat impulse would not normally produce.
for(const aspect of [1.25,1.78,2.16]){
  const c=cockpitComposition({profile:'prop',view:'wide',aspect,agl:1.5,phase:'landed'});
  for(const x of [-.011,.011])for(const y of [-.019,.019])for(const z of [-.012,.012]){
    const cam=new T.PerspectiveCamera(c.fov,aspect,c.near,65000);
    const offset=new T.Vector3(x,y,z);
    cam.position.fromArray(c.eye).add(offset);
    cam.lookAt(new T.Vector3(...c.look).add(offset));
    cam.rotateX(z*.21+y*.16);
    cam.updateMatrixWorld();
    const arch=new T.Vector3(0,1.54,-.50).project(cam);
    const gauge=new T.Vector3(0,.83,-.915).project(cam);
    assert(arch.z>-1,'windshield arch stays beyond near plane');
    assert(Math.abs(gauge.x)<1 && Math.abs(gauge.y)<1,'reference gauge stays visible');
  }
}
console.log('PASS bounded seat, contact, load, controls, resets, reduced motion, 24 eye-box corners');
