import assert from 'node:assert/strict';
import {f,w,dep,createRuntime} from './native-harness.mjs';
import {createInput} from '../../src/core/input.js';
import {pilotCommand} from '../../src/core/pilot-command.js';
const D=Math.PI/180,cl=(v,lo,hi)=>Math.max(lo,Math.min(hi,v)),wrap=x=>Math.atan2(Math.sin(x),Math.cos(x));
const root={querySelector:()=>null,querySelectorAll:()=>[]};
function pilot(profile){let target=new EventTarget(),held=new Set();const pad={id:'testpad',index:0,connected:true,mapping:'standard',axes:[0,0],buttons:Array.from({length:16},()=>({value:0,pressed:false}))};target.navigator={getGamepads:()=>[pad]};target.localStorage={getItem:()=>null};const input=createInput(root,{target,profile});input.read();
 const update=next=>{for(const key of new Set([...held,...next])){if(held.has(key)===next.has(key))continue;let e=new Event(next.has(key)?'keydown':'keyup',{cancelable:true});for(const [k,v] of Object.entries({code:key,repeat:false,altKey:false,metaKey:false}))Object.defineProperty(e,k,{value:v});target.dispatchEvent(e)}held=new Set(next)};
 return {pad,input,update};
}
const snap=s=>({time:s.time,phase:s.phase,x:s.x,y:s.y,z:s.z,heading:s.heading,pitch:s.pitch,roll:s.roll,ias:s.iasKnots??f.instruments(s).iasKnots,vertical:s.vertical,warning:s.warning,controls:[s.controlPitch,s.controlRoll,s.controlRudder],throttle:s.throttle,trim:s.trimNorm,flaps:s.flaps,brake:s.brakePressure,landings:s.landings,crashes:s.crashes});
async function make(model,departure){const s=f.spawn({aircraft:'prop',mode:'full',departure});s.physicsMode='full';const n=model==='native'?await createRuntime(s,w,dep):null;return {s,step:(cmd,weather)=>{let raw={...pilotCommand(cmd),...f.environmentCommand(s,{weather}),surfaceHeight:f.surfaceHeight};n?n.step(s,raw,1/60):f.step(s,raw,1/60)},dispose:()=>n?.dispose()}}
let equal=[];
for(const model of ['native','custom'])for(const weather of ['clear','maritime']){
 const traces=[];
 for(const profile of ['instant','traditional']){const p=pilot(profile),r=await make(model,'coast'),trace=[];for(let k=0;k<600;k++){p.pad.axes=k<100?[0,0]:k<180?[.35,-.25]:k<300?[-.3,.22]:[0,0];p.pad.buttons[5].value=k>=320&&k<380?.35:0;p.pad.buttons[4].value=k>=400&&k<460?.35:0;let cmd=p.input.read();r.step(cmd,weather);trace.push(snap(r.s))}traces.push(trace);r.dispose()}
 assert.deepEqual(traces[0],traces[1]);equal.push({model,weather,ticks:600});
}
const tap=[];
for(const model of ['native','custom'])for(const field of ['pitch','roll','rudder'])for(const sign of [-1,1]){
 const out={model,field,sign};for(const profile of ['instant','traditional']){const p=pilot(profile),r=await make(model,'coast'),key={pitch:['KeyW','KeyS'],roll:['KeyA','KeyD'],rudder:['KeyQ','KeyE']}[field][sign>0?1:0];p.update(new Set([key]));let commands=[],start=snap(r.s);for(let k=0;k<6;k++){let cmd=p.input.read();commands.push(cmd[field]);r.step(cmd,'clear')}p.update(new Set());for(let k=0;k<16;k++)p.input.read();assert.equal(p.input.read()[field],0);out[profile]={commands,deltaPitch:(r.s.pitch-start.pitch)/D,deltaRoll:wrap(r.s.roll-start.roll)/D,deltaHeading:wrap(r.s.heading-start.heading)/D};r.dispose()}
 assert(Math.abs(out.traditional.commands[0])<Math.abs(out.instant.commands[0]));tap.push(out)
}
const keyboard=[];
for(const model of ['native','custom'])for(const departure of ['airport','leknes'])for(const weather of ['clear','maritime']){
 const r=await make(model,departure),s=r.s,p=pilot('traditional'),a=departure==='airport'?w.helle:w.leknes,h=s.heading,co=Math.cos(a.heading),sn=Math.sin(a.heading);let prev={pitch:0,roll:0,rudder:0},desired={...prev},air=null,maxGround=0;
 const cross=()=> (s.x-a.x)*co+(s.z-a.z)*sn;
 for(let k=0;k<60*75;k++){
  if(k%3===0){
   const err=wrap(h-s.heading),x=cross(),speed=s.iasKnots??f.instruments(s).iasKnots;
   const native=model==='native',ratePitch=s.fdmPitchRate??s.pitchRate??0,rateRoll=s.fdmRollRate??s.rollRate??0,rateYaw=s.fdmYawRate??s.yawRate??0,bank=s.fdmRoll??-s.roll,vy=s.beta??0;
   if(!air||s.near<27){
    desired.pitch=cl(.09+4.5*((speed>55?.22:speed>35?.10:.18)-s.pitch)-ratePitch*.55,-.7,.9);
    desired.rudder=cl((weather==='maritime'?4:1)*(err*2-x*.032-((s.vx??0)*co+(s.vz??0)*sn)*.04-rateYaw*.25),-.95,.95);
    desired.roll=cl(1.4*(cl(.6*err-.003*x,-.15,.15)-bank)-rateRoll*.35,-.45,.45);
   }else{
    desired.rudder=cl(.04-.4*vy-.3*rateYaw,-.4,.4);
    desired.roll=cl(1.6*(cl(err*.75,-.22,.22)-bank)-.4*rateRoll,-.5,.5);
    const alpha=cl((2*1450*9.80665/(1.225*Math.max(27,s.ias??s.speed)**2*17.5)-.24)/4.85,.03,.19),target=cl(alpha+Math.atan2(2.25,Math.max(20,s.groundSpeed??s.speed)),.08,.22);
    desired.pitch=cl(.09+4.5*(target-s.pitch)-.55*ratePitch,-.55,.8);
   }
   let held=new Set();for(const [axis,pos,neg] of [['pitch','KeyS','KeyW'],['roll','KeyD','KeyA'],['rudder','KeyE','KeyQ']]){if(desired[axis]>.02&&(prev[axis]<desired[axis]+.035))held.add(pos);else if(desired[axis]<-.02&&(prev[axis]>desired[axis]-.035))held.add(neg)}p.update(held);
  }
  const cmd=p.input.read();prev=cmd;r.step({...cmd,throttleSet:1},weather);
  if(!air){maxGround=Math.max(maxGround,Math.abs(cross()));if(s.phase==='airborne')air={...snap(s),cross:cross()}}
  if(s.phase==='crashed'||air&&s.time-air.time>=18)break;
 }
 keyboard.push({model,departure,weather,air:air&&{time:air.time,cross:air.cross,ias:air.ias},maxGround,final:{phase:s.phase,crashes:s.crashes,agl:s.near,cross:cross()}});r.dispose()
}
for(const k of keyboard){assert(k.air);assert.equal(k.final.phase,'airborne');assert.equal(k.final.crashes,0);assert(k.maxGround<19)}
console.log(JSON.stringify({directAnalogExact:equal,keyboardTapResponse:tap,manualQAKeyboard:keyboard},null,2));
