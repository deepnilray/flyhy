import assert from 'node:assert/strict';
import {f,w,dep,createRuntime} from '../verification/native-fdm/native-harness.mjs';
import {createLandingPracticeAssist} from '../src/core/landing-practice-assist.js';
import {landingPracticeBrake,landingPracticeCue} from '../src/core/landing-practice-brake.js';
import {createInput} from '../src/core/input.js';
import {pilotCommand} from '../src/core/pilot-command.js';
class Btn extends EventTarget {
 constructor(){super();this.dataset={control:'brake'};this.attrs=new Map()}
 getAttribute(k){return this.attrs.get(k)??null} setAttribute(k,v){this.attrs.set(k,v)}
 hasAttribute(k){return this.attrs.has(k)} removeAttribute(k){this.attrs.delete(k)}
}
const event=(node,type,p={})=>{const e=new Event(type,{cancelable:true});for(const [k,v] of Object.entries(p))Object.defineProperty(e,k,{value:v});node.dispatchEvent(e)};
const a=f.airfields[1],sn=Math.sin(a.heading),cs=Math.cos(a.heading);
for(const device of ['keyboard','touch']){
 const target=new EventTarget(),btn=new Btn(),root={querySelector:()=>null,querySelectorAll:s=>s==='[data-control]'?[btn]:[]};
 const input=createInput(root,{target});
 const state=f.spawn({aircraft:'prop',mode:'full',departure:a.id});
 Object.assign(state,{x:a.x-1000*sn,z:a.z+1000*cs,y:f.surfaceHeight(a.x-300*sn,a.z+300*cs)+1.3+700*Math.tan(Math.PI/60),heading:a.heading,phase:'airborne',approachStart:true});
 const n=await createRuntime(state,w,dep),ap=createLandingPracticeAssist(f);
 const step=cmd=>n.step(state,{...f.environmentCommand(state,{weather:'clear'}),...cmd},1/60);
 try{
  assert(ap.toggle(state));let contact=null;
  for(let i=0;i<60*90;i++){
   step(ap.command(state,{}));
   if(state.phase==='crashed')break;
   if(state.wow&&state.phase==='landed'){contact={time:state.time,gs:state.groundSpeed,phase:state.phase};break}
  }
  assert(contact,'demo touchdown');
  const press=()=>device==='keyboard'?event(target,'keydown',{code:'Space'}):event(btn,'pointerdown',{pointerId:1,button:0});
  const release=()=>device==='keyboard'?event(target,'keyup',{code:'Space'}):event(btn,'pointerup',{pointerId:1,button:0});
  press();let raw=pilotCommand(input.read());assert.equal(raw.brake,true);ap.command(state,raw);assert.equal(ap.enabled,false);
  let maxBrake=0;
  for(let i=0;i<60*90;i++){
   raw=pilotCommand(input.read());assert.equal(raw.brake,true);
   const cmd=landingPracticeBrake(state,raw);
   maxBrake=Math.max(maxBrake,cmd.brake);assert(cmd.brake<=.32||state.groundSpeed<.2);
   step(cmd);
   if(state.phase==='crashed'||state.groundSpeed<.2)break;
  }
  assert.equal(state.phase,'landed');assert(state.groundSpeed<.2);
  assert.match(landingPracticeCue(state,false),/Hold BRK/);
  const result={device,contact,stop:{time:state.time,gs:state.groundSpeed,runway:state.landingSample?.runway},maxBrake};
  release();const off=landingPracticeBrake(state,pilotCommand(input.read()));assert.equal(off.brake,false);step(off);assert.equal(state.brakePressure,0);
  console.log(JSON.stringify(result));
 }finally{input.dispose();n.dispose()}
}
