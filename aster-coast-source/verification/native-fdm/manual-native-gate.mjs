import assert from 'node:assert/strict';
import {f,w,dep,createRuntime} from './native-harness.mjs';
import {createManualInceptors} from '../../src/core/manual-flight-input.js';
import {pilotCommand} from '../../src/core/pilot-command.js';
import {writeFile} from 'node:fs/promises';
const D=Math.PI/180,cl=(v,lo,hi)=>Math.max(lo,Math.min(hi,v)),wrap=x=>Math.atan2(Math.sin(x),Math.cos(x));
const snap=s=>({time:s.time,phase:s.phase,x:s.x,y:s.y,z:s.z,heading:s.heading,pitch:s.pitch,roll:s.roll,ias:s.iasKnots,vertical:s.vertical,warning:s.warning,controls:[s.controlPitch,s.controlRoll,s.controlRudder],throttle:s.throttle,trim:s.trimNorm,flaps:s.flaps,brake:s.brakePressure,landings:s.landings,crashes:s.crashes});
const scenarios=[
 ['neutral-clear','clear',30,t=>({})],['neutral-maritime','maritime',30,t=>({})],
 ['left','clear',3,t=>({roll:t<1?-.25:0})],['right','clear',3,t=>({roll:t<1?.25:0})],
 ['pull','clear',3,t=>({pitch:t<1?.25:0})],['push','clear',3,t=>({pitch:t<1?-.25:0})],
 ['pedal-left','clear',2,t=>({rudder:t<1?-.2:0})],['pedal-right','clear',2,t=>({rudder:t<1?.2:0})],
 ['trim-power','clear',3,t=>({trim:t<.4?.7:0,...(t<.02?{throttleSet:.53}:{})})]
];
let equality=[];
for(const [name,weather,seconds,commands] of scenarios){
 const all=[];
 for(const path of ['old-direct','independent-analog']){
  const s=f.spawn({aircraft:'prop',mode:'full',departure:'coast'});s.physicsMode='full';const n=await createRuntime(s,w,dep),c=createManualInceptors(),trace=[];
  for(let k=0;k<60*seconds;k++){
   const raw={pitch:0,roll:0,rudder:0,...commands(k/60)};
   const cmd=path==='old-direct'?raw:c.sample({held:new Set(),analog:{pitch:raw.pitch,roll:raw.roll,rudder:raw.rudder},trim:raw.trim,throttleSet:raw.throttleSet});
   n.step(s,{...pilotCommand(cmd),...f.environmentCommand(s,{weather})},1/60);trace.push(snap(s));if(s.phase==='crashed')break;
  }
  all.push(trace);n.dispose();
 }
 assert.deepEqual(all[0],all[1]);equality.push({name,ticks:all[0].length,final:all[1].at(-1)});
}
const keyboard=[];
for(const departure of ['airport','leknes'])for(const weather of ['clear','maritime']){
 const s=f.spawn({aircraft:'prop',mode:'full',departure});s.physicsMode='full';const n=await createRuntime(s,w,dep),controller=createManualInceptors(),a=departure==='airport'?w.helle:w.leknes,h=s.heading,co=Math.cos(a.heading),sn=Math.sin(a.heading);
 let prev={pitch:0,roll:0,rudder:0},desired={...prev},held=new Set(),air=null,trace=[],maxGround=0;
 const cross=()=> (s.x-a.x)*co+(s.z-a.z)*sn;
 for(let k=0;k<60*75;k++){
  // Separate deterministic QA pilot, not part of game controller. Decision
  // samples 20 Hz; all axes are spring-centred digital key commands.
  if(k%3===0){
   const err=wrap(h-s.heading),x=cross(),speed=s.iasKnots;
   if(!air||s.near<27){
    desired.pitch=cl(.09+4.5*((speed>55?.22:speed>35?.10:.18)-s.pitch)-s.fdmPitchRate*.55,-.7,.9);
    desired.rudder=cl((weather==='maritime'?4:1)*(err*2-x*.032-(s.vx*co+s.vz*sn)*.04-s.fdmYawRate*.25),-.95,.95);
    desired.roll=cl(1.4*(cl(.6*err-.003*x,-.15,.15)-s.fdmRoll)-s.fdmRollRate*.35,-.45,.45);
   }else{
    desired.rudder=cl(.04-.4*s.beta-.3*s.fdmYawRate,-.4,.4);
    desired.roll=cl(1.6*(cl(err*.75,-.22,.22)-s.fdmRoll)-.4*s.fdmRollRate,-.5,.5);
    const alpha=cl((2*1450*9.80665/(1.225*Math.max(27,s.ias)**2*17.5)-.24)/4.85,.03,.19),target=cl(alpha+Math.atan2(2.25,Math.max(20,s.groundSpeed)),.08,.22);
    desired.pitch=cl(.09+4.5*(target-s.pitch)-.55*s.fdmPitchRate,-.55,.8);
   }
   held=new Set();for(const [axis,pos,neg] of [['pitch','pull','push'],['roll','right','left'],['rudder','yawRight','yawLeft']]){
    if(desired[axis]>.02&&(prev[axis]<desired[axis]+.035))held.add(pos);
    else if(desired[axis]<-.02&&(prev[axis]>desired[axis]-.035))held.add(neg);
   }
  }
  const cmd=controller.sample({held,throttleSet:1});prev=cmd;n.step(s,{...pilotCommand(cmd),...f.environmentCommand(s,{weather})},1/60);
  if(!air){maxGround=Math.max(maxGround,Math.abs(cross()));if(s.phase==='airborne')air={...snap(s),cross:cross()}}
  if(k%60===0)trace.push({...snap(s),cross:cross(),held:[...held]});
  if(s.phase==='crashed'||air&&s.time-air.time>=18)break;
 }
 const data={departure,weather,air,maxGround,final:{...snap(s),cross:cross(),agl:s.near},trace};keyboard.push(data);n.dispose();console.log(JSON.stringify({...data,trace:undefined}));
}
for(const k of keyboard){assert(k.air);assert.equal(k.final.phase,'airborne');assert.equal(k.final.crashes,0);assert(k.maxGround<19)}
await writeFile(new URL('./manual-native-gate-result.json',import.meta.url),JSON.stringify({equality,keyboard},null,2)+'\n');
console.log('Actual native direct analog state equality',equality.map(x=>[x.name,x.ticks]),'digital test cases airborne',keyboard.filter(x=>x.final.phase==='airborne').length,'of',keyboard.length);
