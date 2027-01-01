import assert from 'node:assert/strict';
import {f,w} from '../verification/native-fdm/native-harness.mjs';
import {createJetCruiseAssist} from '../src/core/jet-cruise-assist.js';
import {createFreeFlightAutopilot} from '../src/core/free-flight-autopilot.js';
import {createAccessibleController} from '../src/core/accessible-command.js';
import {createSession} from '../src/core/session.js';
import {createInput} from '../src/core/input.js';
import {updateFreeFlightAutopilotButton} from '../src/ui/free-flight-autopilot.js';
const D=Math.PI/180,env={weather:'clear'},wrap=x=>Math.atan2(Math.sin(x),Math.cos(x));
const make=(mode,high=true)=>{const s=f.spawn({departure:'coast',aircraft:'jet',mode});if(high)s.y=1600;return s};
const stepper=(s,e)=>{const acc=createAccessibleController(n=>w.aircraftProfiles[n]);return cmd=>f.step(s,{...f.environmentCommand(s,e),...acc(s,cmd)},1/60)};
const ready=(mode,high=true,e=env)=>{const s=make(mode,high),step=stepper(s,e);for(let i=0;i<180;i++)step({pitch:0,roll:0});return {s,step}};
// Both real game physics modes: capture heading/altitude, recover from a
// deliberately perturbed game-state test, and preserve bounded speed.
for(const mode of ['accessible','full'])for(const weather of ['clear','maritime']){
 const {s,step}=ready(mode,true,{weather}),a=createJetCruiseAssist();assert(a.toggle(s),JSON.stringify({mode,weather,near:s.near,vertical:s.vertical,warning:s.warning}));const t=a.target;
 let maxAltitudeError=0,maxHeadingError=0,maxSpeedError=0,minNear=Infinity;
 for(let i=0;i<60*180;i++){
  if(i===1800){s.heading+=.05;s.y+=30}
  const cmd=a.command(s,{});assert(a.enabled,JSON.stringify({mode,weather,time:s.time,state:s.phase,warning:s.warning,near:s.near}));
  step(cmd);assert.equal(s.phase,'airborne');assert.equal(s.crashes,0);
  maxAltitudeError=Math.max(maxAltitudeError,Math.abs(s.y-t.altitude));maxHeadingError=Math.max(maxHeadingError,Math.abs(wrap(s.heading-t.heading)/D));maxSpeedError=Math.max(maxSpeedError,Math.abs(s.speed-t.speed));minNear=Math.min(minNear,s.near)
 }
 const final={altitudeError:Math.abs(s.y-t.altitude),headingError:Math.abs(wrap(s.heading-t.heading)/D),speedError:Math.abs(s.speed-t.speed)};
 assert(final.altitudeError<15,JSON.stringify({mode,weather,final}));assert(final.headingError<1,JSON.stringify({mode,weather,final}));assert(final.speedError<3,JSON.stringify({mode,weather,final}));assert(maxAltitudeError<65&&maxHeadingError<8&&maxSpeedError<12);
 console.log(JSON.stringify({mode,weather,seconds:180,target:t,final,maxAltitudeError,maxHeadingError,maxSpeedError,minNear,crashes:s.crashes}));
}
// Actual unmodified coastal start must expose a usable AP after initial solve.
for(const mode of ['accessible','full']){
 const {s,step}=ready(mode,false);const a=createJetCruiseAssist();assert(a.toggle(s),JSON.stringify({mode,near:s.near,vertical:s.vertical}));
 let held=0;for(let i=0;i<60*12;i++){const cmd=a.command(s,{});if(!a.enabled)break;step(cmd);held++}
 assert(held>=60*10,JSON.stringify({mode,held,warning:s.warning,near:s.near}));assert.equal(s.phase,'airborne');a.cancel();assert(!a.enabled);
 console.log('PASS stock coastal start',mode,held/60);
}
// Composite selection preserves the original Touring Prop demonstration and
// rejects every other aircraft; the dedicated tutorial remains independent.
const prop=f.spawn({departure:'airport',aircraft:'prop',mode:'full'});prop.fdmModel='ac07-jsbsim';prop.groundSpeed=0;prop.wow=true;prop.throttle=0;
const composite=createFreeFlightAutopilot(f);assert.equal(composite.kind(prop),'demo');assert(composite.available(prop,env));assert(composite.toggle(prop,env));assert(composite.used);assert.equal(composite.phase,'takeoff');assert.equal(composite.command(prop,{}).brake,1);
const override={pitch:.3};assert.equal(composite.command(prop,override),override);assert(!composite.enabled);assert(composite.used);assert(!composite.toggle(prop,env));composite.reset();assert(!composite.toggle({...prop,aircraft:'concorde'},env));
const {s}=ready('full');for(const bad of [{phase:'parked'},{phase:'takeoff'},{phase:'landed'},{aircraft:'prop'},{aircraft:'concorde'},{near:50},{speed:60},{stall:true},{forwardRisk:true},{boundaryWarning:true},{roll:1},{gear:1},{flaps:.5},{vertical:20}])assert.equal(createJetCruiseAssist().toggle({...s,...bad}),false);
for(const bad of [{near:50},{speed:60},{stall:true},{forwardRisk:true},{boundaryLimited:true},{phase:'landed'},{gear:1},{pitch:1}]){
 const a=createJetCruiseAssist();assert(a.toggle(s));const raw={};assert.equal(a.command({...s,...bad},raw),raw);assert(!a.enabled);assert.equal(a.target,null)
}
for(const raw of [{pitch:.1},{roll:.1},{rudder:.1},{brake:true},{throttle:.1},{trim:1},{gearToggle:true},{flapsToggle:true},{throttleSet:0},{powerNudge:0}]){
 const a=createJetCruiseAssist();assert(a.toggle(s));assert.equal(a.command(s,raw),raw);assert(!a.enabled);assert(a.toggle(s),'explicit rearm');
}
// CPU session and actual input path (keyboard + independent touch pointer).
class Button extends EventTarget{constructor(){super();this.attrs=new Map();this.dataset={control:'brake'}}setAttribute(k,v){this.attrs.set(k,v)}getAttribute(k){return this.attrs.get(k)??null}hasAttribute(k){return this.attrs.has(k)}removeAttribute(k){this.attrs.delete(k)}}
const event=(node,type,p={})=>{const e=new Event(type,{cancelable:true});for(const [k,v] of Object.entries(p))Object.defineProperty(e,k,{value:v});node.dispatchEvent(e)};
let now=0,id=0,queue=new Map(),last;Object.defineProperty(globalThis,'performance',{configurable:true,value:{now:()=>now}});
globalThis.document=new EventTarget();document.hidden=false;document.hasFocus=()=>true;globalThis.window=new EventTarget();globalThis.requestAnimationFrame=cb=>{queue.set(++id,cb);return id};globalThis.cancelAnimationFrame=i=>queue.delete(i);
const button=new Button(),root={querySelector:()=>null,querySelectorAll:q=>q==='[data-control]'?[button]:[]};const input=createInput(root,{target:window});
let latest=structuredClone(s);const a=createFreeFlightAutopilot(f),updates=[];
const session=createSession({initialState:latest,flightAssist:a,onFlightAssistChange:info=>updates.push(info),flight:{...f,step(st,cmd,dt){last=cmd;f.step(st,cmd,dt)}},input,view:{draw(){},info(){},dispose(){},surfaceHeight:f.surfaceHeight,obstacleTop:()=>-Infinity},hud:{update(){},setRunning(){}}});
const frame=()=>{now+=17;const callbacks=[...queue.values()];queue.clear();callbacks.forEach(cb=>cb(now))};
session.start();frame();assert(!session.toggleFlightAssist());session.setFreeFlightAssistAllowed(true);assert(session.flightAssistStatus().kind==='cruise');assert(session.toggleFlightAssist());frame();assert(session.flightAssistStatus().enabled);
event(window,'keydown',{code:'KeyS'});frame();assert(!session.flightAssistStatus().enabled);assert(last.pitch>0);event(window,'keyup',{code:'KeyS'});session.reset(structuredClone(s));session.setFreeFlightAssistAllowed(true);assert(session.toggleFlightAssist());
event(button,'pointerdown',{button:0,pointerId:1});frame();assert(!session.flightAssistStatus().enabled);assert(last.brake===true);event(button,'pointerup',{pointerId:1});
for(const cancel of ['pause','blur','menu','environment','reset','stop']){
 if(session.snapshot().menuOpen)session.closePauseMenu();
 if(session.snapshot().paused){window.dispatchEvent(new Event('focus'));session.togglePause()}
 if(!session.snapshot().running)session.start();
 session.reset(structuredClone(s));session.setFreeFlightAssistAllowed(true);assert(session.toggleFlightAssist(),cancel);
 if(cancel==='pause')session.togglePause();if(cancel==='blur')window.dispatchEvent(new Event('blur'));if(cancel==='menu')session.openPauseMenu();if(cancel==='environment')session.setEnvironment(env);if(cancel==='reset')session.reset(structuredClone(s));if(cancel==='stop')session.stop();
 assert(!session.flightAssistStatus().enabled,cancel);
}
session.setFreeFlightAssistAllowed(false);assert(!session.toggleFlightAssist());assert.equal(session.flightAssistStatus().kind,null);
session.dispose();
const ui=new Button();updateFreeFlightAutopilotButton(ui,{allowed:true,kind:'cruise',available:true,enabled:true,target:{heading:1,altitude:1000}});assert.equal(ui.textContent,'AP ON');assert.match(ui.title,/Holding heading 057/);updateFreeFlightAutopilotButton(ui,{allowed:true,kind:'cruise',available:false,enabled:false});assert.equal(ui.textContent,'AP HOLD');assert(ui.disabled&&ui.hidden);updateFreeFlightAutopilotButton(ui,{allowed:false,kind:null});assert(ui.hidden);
console.log('PASS explicit airborne-only J-12 mode, keyboard/touch override same tick, reset/Story default off, pause/blur/menu/environment/stop cancellation, real AP UI');
