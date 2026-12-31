import assert from 'node:assert/strict';
import {createInput} from '../src/core/input.js';
import {createSession} from '../src/core/session.js';
class Node extends EventTarget {constructor(action){super();this.dataset=action?{control:action}:{};this.attrs=new Map();this.css=new Map();this.style={setProperty:(k,v)=>this.css.set(k,v),removeProperty:k=>this.css.delete(k),getPropertyValue:k=>this.css.get(k)||''};}getBoundingClientRect(){return {left:0,top:0,width:120,height:120,bottom:120}}getAttribute(k){return this.attrs.get(k)??null}setAttribute(k,v){this.attrs.set(k,String(v))}hasAttribute(k){return this.attrs.has(k)}removeAttribute(k){this.attrs.delete(k)}setPointerCapture(){}hasPointerCapture(){return false}}
const event=(node,type,p={})=>{const e=new Event(type,{cancelable:true});for(const [k,v] of Object.entries(p))Object.defineProperty(e,k,{value:v,configurable:true});node.dispatchEvent(e)};
const ptr=(node,type,pointerId,x=60,y=20)=>event(node,type,{pointerId,clientX:x,clientY:y,button:0});
function inputRig(profile='instant'){const target=new Node(),lever=new Node(),plus=new Node('powerUp'),minus=new Node('powerDown'),gear=new Node('gear'),flaps=new Node('flaps'),trimUp=new Node('trimUp'),trimDown=new Node('trimDown'),controls=[plus,minus,gear,flaps,trimUp,trimDown];target.navigator={getGamepads:()=>[]};target.localStorage={getItem:()=>null};const root={querySelector:()=>null,querySelectorAll:s=>s==='[data-control]'?controls:s==='[data-throttle]'?[lever]:[]};return {i:createInput(root,{target,profile}),target,lever,plus,minus,gear,flaps,trimUp,trimDown};}
function sessionRig(initialFocus=true){let now=0,id=0,queue=new Map(),focused=initialFocus,steps=0;Object.defineProperty(globalThis,'performance',{configurable:true,value:{now:()=>now}});globalThis.document=new EventTarget();document.hidden=false;document.hasFocus=()=>focused;globalThis.window=new EventTarget();globalThis.requestAnimationFrame=fn=>{queue.set(++id,fn);return id};globalThis.cancelAnimationFrame=i=>queue.delete(i);const ss=createSession({initialState:{phase:'airborne',time:0,aircraft:'prop',physicsMode:'full',x:0,y:100,z:0,near:100},input:{read:()=>({}),releaseAll(){},dispose(){}},flight:{step(s,c,dt){steps++;s.time+=dt},instruments(){return{}},terrainInfo(){}},view:{draw(){},info(){},dispose(){}},hud:{update(){},setRunning(){}}});const frame=ms=>{now=ms;let f=[...queue.values()];queue.clear();f.forEach(x=>x(ms))};return {ss,frame,steps:()=>steps,focus(value){focused=value;event(window,value?'focus':'blur')},hidden(value){document.hidden=value;event(document,'visibilitychange')}};}
const observations={};for(const profile of ['instant','traditional']){const t=inputRig(profile),r=t.i;ptr(t.lever,'pointerdown',1,60,24);ptr(t.lever,'lostpointercapture',1);const a=r.read();ptr(t.plus,'pointerdown',2);ptr(t.plus,'pointercancel',2);const b=r.read();ptr(t.gear,'pointerdown',3);ptr(t.gear,'lostpointercapture',3);const c=r.read();ptr(t.flaps,'pointerdown',4);ptr(t.flaps,'pointercancel',4);const d=r.read();observations[profile]={canceledAbsolute:a.throttleSet,canceledNudge:b.powerNudge,canceledGear:c.gearToggle,canceledFlaps:d.flapsToggle};r.dispose();}
{const a=sessionRig();a.hidden(true);a.ss.start();a.frame(1000);a.frame(1100);observations.hiddenLaunch={paused:a.ss.snapshot().paused,steps:a.steps()};a.ss.dispose();const b=sessionRig();b.focus(false);b.ss.start();b.frame(1000);b.frame(1100);observations.blurLaunch={paused:b.ss.snapshot().paused,steps:b.steps()};b.ss.dispose();const c=sessionRig();c.ss.start();c.frame(17);c.hidden(true);c.ss.togglePause();c.frame(150);observations.hiddenResume={paused:c.ss.snapshot().paused,steps:c.steps()};c.ss.dispose();}
console.log(JSON.stringify(observations,null,2));for(const [k,r] of Object.entries(observations))if(k==='instant'||k==='traditional'){assert.equal(r.canceledAbsolute,undefined);assert.equal(r.canceledNudge,undefined);assert.equal(r.canceledGear,false);assert.equal(r.canceledFlaps,false)}for(const k of ['hiddenLaunch','blurLaunch','hiddenResume'])assert.equal(observations[k].paused,true,k);assert.equal(observations.hiddenLaunch.steps,0);assert.equal(observations.blurLaunch.steps,0);assert.equal(observations.hiddenResume.steps,1);

for(const profile of ['instant','traditional']){
 const t=inputRig(profile),r=t.i;
 ptr(t.lever,'pointerdown',1,60,24);ptr(t.lever,'pointerup',1);assert.equal(r.read().throttleSet,.8);assert.equal(r.read().throttleSet,undefined);
 ptr(t.plus,'pointerdown',2);ptr(t.plus,'pointerup',2);assert.equal(r.read().powerNudge,.05);assert.equal(r.read().powerNudge,undefined);
 ptr(t.gear,'pointerdown',3);ptr(t.gear,'pointerup',3);assert.equal(r.read().gearToggle,true);assert.equal(r.read().gearToggle,false);
 ptr(t.flaps,'pointerdown',4);assert.equal(r.read().flapsToggle,true);ptr(t.flaps,'lostpointercapture',4);assert.equal(r.read().flapsToggle,false);
 ptr(t.plus,'pointerdown',5);ptr(t.minus,'pointerdown',6);ptr(t.minus,'pointercancel',6);assert.equal(r.read().powerNudge,.05);ptr(t.plus,'pointerup',5);
 r.dispose();
}
{
 const a=sessionRig();a.focus(false);a.ss.start();a.frame(1000);assert.equal(a.steps(),0);a.focus(true);a.frame(1100);assert.equal(a.steps(),0);a.ss.togglePause();a.frame(1117);assert.equal(a.ss.snapshot().paused,false);assert.ok(a.steps()<=2);assert.ok(a.steps()>0);a.ss.dispose();
}
console.log('Deliberate commands, cancellation isolation and explicit focused resume passed');

// Independent reviewer regressions: actual shaped yaw must be zero before
// arming, cancellation of an absolute input cannot erase unrelated nudges,
// and a session created visibly without focus must remain paused.
for(const profile of ['instant','traditional']){
 const t=inputRig(profile), r=t.i;
 const pad={mapping:'standard',connected:true,index:0,id:'test-pad',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({value:0,pressed:false}))};
 t.target.navigator.getGamepads=()=>[pad];
 pad.buttons[5].value=.02;
 assert.equal(r.read().rudder,0,'tiny held bumper must not leak on re-arm');
 pad.buttons[5].value=1;
 assert.equal(r.read().rudder,0,'pad remains unarmed until neutral');
 pad.buttons[5].value=0;r.read();
 pad.buttons[5].value=1;assert.ok(r.read().rudder>0,'deliberate bumper works after neutral');
 r.releaseAll();t.target.navigator.getGamepads=()=>[];
 ptr(t.plus,'pointerdown',7);ptr(t.plus,'pointerup',7);
 ptr(t.lever,'pointerdown',8,60,24);ptr(t.lever,'pointercancel',8);
 assert.equal(r.read().powerNudge,.05,'canceled absolute lever must preserve earlier genuine nudge');
 ptr(t.plus,'pointerdown',9);ptr(t.plus,'pointerup',9);ptr(t.lever,'pointerdown',10,60,24);ptr(t.lever,'pointerup',10);
 const absolute=r.read();assert.equal(absolute.throttleSet,.8);assert.equal(absolute.powerNudge,undefined);assert.equal(r.read().powerNudge,undefined);
 r.dispose();
}
{
 const a=sessionRig(false);a.ss.start();a.frame(1000);assert.equal(a.ss.snapshot().paused,true);assert.equal(a.steps(),0);a.focus(true);a.ss.togglePause();a.frame(1017);assert.ok(a.steps()>0);a.ss.dispose();
}
console.log('Neutral bumper re-arm, canceled lever arbitration and initially unfocused session PASS');

for(const profile of ['instant','traditional']){
 const t=inputRig(profile),r=t.i;
 ptr(t.trimUp,'pointerdown',1);ptr(t.trimUp,'pointerup',1);
 ptr(t.trimUp,'pointerdown',2);ptr(t.trimUp,'pointerup',2);
 assert.equal(r.read().trim,1);assert.equal(r.read().trim,1);assert.equal(r.read().trim,0);
 ptr(t.trimDown,'pointerdown',3);ptr(t.trimDown,'pointerup',3);
 ptr(t.trimDown,'pointerdown',4);ptr(t.trimDown,'pointercancel',4);
 assert.equal(r.read().trim,-1);assert.equal(r.read().trim,0);
 ptr(t.trimUp,'pointerdown',5);ptr(t.trimUp,'pointerup',5);
 r.releaseAll();assert.equal(r.read().trim,0);r.dispose();
}
console.log('Trim taps retained across physics ticks, cancellation and release verified');

for(const profile of ['instant','traditional']){
 const t=inputRig(profile),r=t.i;
 // Same browser pointer ID can be recycled before a physics tick. The first
 // deliberate command's unique source record must survive cancellation.
 ptr(t.lever,'pointerdown',1,60,96);ptr(t.lever,'pointerup',1);
 ptr(t.lever,'pointerdown',1,60,24);ptr(t.lever,'pointercancel',1);
 assert.equal(r.read().throttleSet,.2);assert.equal(r.read().throttleSet,undefined);
 event(t.lever,'keydown',{key:'End'});
 ptr(t.lever,'pointerdown',2,60,96);ptr(t.target,'pointercancel',2);
 assert.equal(r.read().throttleSet,1);assert.equal(r.read().throttleSet,undefined);
 ptr(t.lever,'pointerdown',3,60,96);ptr(t.lever,'pointerup',3);
 ptr(t.lever,'pointerdown',4,60,24);ptr(t.lever,'pointerup',4);
 assert.equal(r.read().throttleSet,.8);assert.equal(r.read().throttleSet,undefined);
 ptr(t.lever,'pointerdown',5,60,24);ptr(t.lever,'pointermove',5,60,60);
 assert.equal(r.read().throttleSet,.5);ptr(t.lever,'pointercancel',5);
 assert.equal(r.read().throttleSet,undefined);r.dispose();
}
console.log('Absolute throttle source identity, cancellation restoration and last valid ownership PASS');
