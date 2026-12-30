import assert from 'node:assert/strict';
import {createManualAxis,createInput,shapeStick,axisSettings,shapeDirectionalAxis,shapeIndependentStick,centerAxis} from '../src/core/input.js';
const approx=(a,b,eps=1e-9)=>assert(Math.abs(a-b)<eps,`${a} != ${b}`);
const snap=dt=>{let c=createManualAxis(3);for(let i=0;i<Math.round(.2/dt);i++)c.read({digital:1,digitalActive:true,dt});return c.read({digital:1,digitalActive:true,dt:0})};
for(const dt of [1/30,1/60,1/120,1/240])approx(snap(dt),.6);
let c=createManualAxis(3);approx(c.read({digital:1,digitalActive:true,pad:.75}),.05);assert.equal(c.read({pad:.75}),0);assert.equal(c.read({pad:0}),0);assert.equal(c.read({pad:-.65}),-.65);
approx(c.read({digital:-1,digitalActive:true,touch:.4,touchActive:true,pad:.75}),-.05);assert.equal(c.read({touch:.4,touchActive:true,pad:.75}),0);assert.equal(c.read({touch:0,touchActive:true,pad:.75}),0);assert.equal(c.read({touch:.2,touchActive:true,pad:.75}),.2);assert.equal(c.read({pad:.75}),0);assert.equal(c.read({pad:0}),0);assert.equal(c.read({pad:.2}),.2);
assert.equal(c.read({digital:0,digitalActive:true,pad:.9}),0);assert.equal(c.read({pad:.9}),0);c.reset();assert.equal(c.read({pad:NaN}),0);
class Node extends EventTarget{constructor(kind){super();this.kind=kind;this.attrs=new Map();this.css=new Map();this.style={setProperty:(k,v)=>this.css.set(k,v),getPropertyValue:k=>this.css.get(k)||'',removeProperty:k=>this.css.delete(k)}}
 getAttribute(k){return this.attrs.get(k)??null}setAttribute(k,v){this.attrs.set(k,String(v))}hasAttribute(k){return this.attrs.has(k)}removeAttribute(k){this.attrs.delete(k)}getBoundingClientRect(){return {left:0,top:0,width:120,height:120,bottom:120}}setPointerCapture(){}hasPointerCapture(){return false}}
const test=profile=>{
 const target=new Node('window'),stick=new Node('stick'),throttle=new Node('throttle'),rudder=new Node('rudder');const pad={id:'controller',index:0,connected:true,mapping:'standard',axes:[0,0],buttons:Array.from({length:16},()=>({value:0,pressed:false}))};
 target.navigator={getGamepads:()=>[pad]};target.localStorage={getItem:()=>null};const root={querySelector:()=>null,querySelectorAll:s=>({'[data-joystick]':[stick],'[data-rudder]':[rudder],'[data-throttle]':[throttle]})[s]||[]};
 const i=createInput(root,{target,profile});
 const event=(node,type,p)=>{const e=new Event(type,{cancelable:true});for(const [k,v] of Object.entries(p))Object.defineProperty(e,k,{configurable:true,value:v});node.dispatchEvent(e)};
 const key=(type,code)=>event(target,type,{code,repeat:false,altKey:false,metaKey:false}),pointer=(node,type,id,x,y)=>event(node,type,{pointerId:id,clientX:x,clientY:y,button:0});
 return {i,pad,key,pointer,stick,throttle,rudder};
};
const a=test('traditional'),b=test('instant');for(const x of [a,b]){x.i.read();x.key('keydown','KeyS')}
const traces={legacy:[],traditional:[]};for(let k=0;k<24;k++){traces.legacy.push(b.i.read().pitch);traces.traditional.push(a.i.read().pitch)}
assert.equal(traces.legacy[0],1);approx(traces.traditional[0],.0225);approx(traces.traditional[11],.27);approx(traces.traditional[19],.45);
a.key('keyup','KeyS');for(let i=0;i<16;i++)a.i.read();assert.equal(a.i.read().pitch,0);a.key('keydown','KeyA');a.key('keyup','KeyA');approx(a.i.read().roll,-.0225);assert.equal(a.i.read().roll,0);
a.pad.axes=[0,.6];a.i.read();a.key('keydown','KeyW');approx(a.i.read().pitch,-.0225);a.key('keyup','KeyW');assert.equal(a.i.read().pitch,0);a.pad.axes=[0,0];a.i.read();a.pad.axes=[0,.6];approx(a.i.read().pitch,shapeStick(0,.6).pitch);
a.pad.axes=[0,0];a.i.read();a.pointer(a.stick,'pointerdown',1,80,75);a.pointer(a.rudder,'pointerdown',2,88,60);a.pointer(a.throttle,'pointerdown',3,60,24);let q=a.i.read(),expected=shapeStick(20/(120*.38),15/(120*.38));approx(q.pitch,expected.pitch);approx(q.roll,expected.roll);approx(q.rudder,((28/(120*.4))-.06)/.94);approx(q.throttleSet,.8);
a.pointer(a.stick,'pointercancel',1,80,75);q=a.i.read();assert.equal(q.pitch,0);assert.equal(q.roll,0);assert(q.rudder>0);
a.pointer(a.rudder,'pointercancel',2,88,60);a.pointer(a.throttle,'pointerup',3,60,24);assert.equal(a.i.read().rudder,0);
a.pad.buttons[7].value=.6;a.i.read();a.key('keydown','KeyZ');assert.equal(a.i.read().throttle,-1);a.key('keyup','KeyZ');assert.equal(a.i.read().throttle,0);a.pad.buttons[7].value=0;a.i.read();a.pad.buttons[7].value=1;assert.equal(a.i.read().throttle,1);
a.i.releaseAll();assert.equal(a.i.read().throttle,0);a.pad.buttons[7].value=0;a.i.read();a.key('keydown','KeyX');assert.equal(a.i.read().powerNudge,.05);a.key('keyup','KeyX');assert.equal(a.i.read().throttle,0);
a.key('keydown','KeyQ');a.key('keydown','KeyE');assert.equal(a.i.read().rudder,0);a.key('keyup','KeyQ');approx(a.i.read().rudder,1.8/60);a.i.releaseAll();assert.equal(a.i.read().rudder,0);
a.i.setProfile('instant');a.key('keydown','KeyS');assert.equal(a.i.read().pitch,1);a.i.setProfile('traditional');assert.equal(a.i.read().pitch,0);
console.log(JSON.stringify({pass:true,traces,tests:['fixed-time slew invariance','neutral release','opposing key cancellation','short tap','same-axis override and rearm','three simultaneous analog contacts','independent pointer cancel','throttle priority','X/Z keys','held source clear on profile change']}));

// MSFS-style independent, bounded response curves and deliberate neutral calibration.
let axisCases=0;
for(const response of ['precise','linear','quick'])for(const dead of [.03,.05,.06,.10,.15,.20,.25]){
 const cfg={response,dead};let prior=-1;
 for(let i=-100;i<=100;i++){const v=i/100,q=shapeDirectionalAxis(v,cfg);assert(q>=prior-1e-12);assert(Math.abs(q)<=1);approx(q,-shapeDirectionalAxis(-v,cfg));prior=q;axisCases++}
 approx(shapeDirectionalAxis(1,cfg),1);approx(shapeDirectionalAxis(-1,cfg),-1);assert.equal(shapeDirectionalAxis(dead,cfg),0);
}
for(const center of [-.35,-.10,.10,.35]){assert.equal(centerAxis(center,center),0);approx(centerAxis(-1,center),-1);approx(centerAxis(1,center),1)}
const tuned=axisSettings({independent:true,pitch:{response:'precise',dead:.15},roll:{response:'quick',dead:.05},rudder:{response:'linear',dead:.10},gamepadRudder:'right-stick'});
const xy=shapeIndependentStick(.4,.4,tuned);assert(xy.roll>xy.pitch);assert(Math.hypot(xy.roll,xy.pitch)<=1);assert.equal(shapeIndependentStick(0,0,tuned).pitch,0);
const tunedTest=test('traditional');tunedTest.i.setAxisTuning(tuned);tunedTest.pad.axes=[.09,-.08,.12];assert((await tunedTest.i.calibrateGamepad()).ok);assert.deepEqual(tunedTest.i.monitor().output,[0,0,0]);assert.deepEqual(tunedTest.i.monitor().raw,[-.08,.09,.12]);assert.equal(tunedTest.i.read().rudder,0);
tunedTest.pad.axes=[.09,-.08,.55];assert(tunedTest.i.read().rudder>.3&&tunedTest.i.read().rudder<1);assert.equal(tunedTest.i.read().roll,0);assert.equal(tunedTest.i.read().pitch,0);
tunedTest.pad.axes=[.09,-.08,.12];assert.equal(tunedTest.i.read().rudder,0);tunedTest.pad.axes=[1,-.08,.12];assert.equal((await tunedTest.i.calibrateGamepad()).ok,false);tunedTest.pad.axes=[.09,-.08,.12];tunedTest.pad.buttons[7].value=.5;assert.equal((await tunedTest.i.calibrateGamepad()).ok,false);
tunedTest.pad.buttons[7].value=0;tunedTest.i.clearCalibration();assert(!tunedTest.i.monitor().calibrated);
tunedTest.pad.axes=[0,0,.8];assert.equal(tunedTest.i.read().rudder,0);tunedTest.pad.axes=[0,0,0];assert.equal(tunedTest.i.read().rudder,0);tunedTest.pad.axes=[0,0,.5];approx(tunedTest.i.read().rudder,(.5-.1)/.9);
console.log('PASS '+axisCases+' independent response monotonic/symmetry/endpoints; neutral calibration, held-trigger rejection, proportional right-stick yaw and neutral rearm.');

const twin=test('traditional'),other={id:'second',index:1,connected:true,mapping:'standard',axes:[0,0],buttons:Array.from({length:16},()=>({value:0,pressed:false}))};
const pickRoot={querySelector:()=>null,querySelectorAll:()=>[]},pickTarget=new EventTarget();let devices=[twin.pad,other];pickTarget.navigator={getGamepads:()=>devices};pickTarget.localStorage={getItem:()=>null};const selected=createInput(pickRoot,{target:pickTarget,profile:'traditional'});
assert.equal(selected.listGamepads().devices.length,2);assert(selected.selectGamepad('1|second'));selected.read();other.axes=[.5,0];assert(selected.read().roll>.3);twin.pad.axes=[-.8,0];devices=[twin.pad];assert.equal(selected.read().roll,0);assert.equal(selected.listGamepads().selected,'1|second');assert.equal(selected.selectGamepad('9|missing'),false);
devices=[twin.pad,other];assert.equal(selected.read().roll,0);other.axes=[0,0];selected.read();other.axes=[.5,0];assert(selected.read().roll>.3);assert(selected.selectGamepad(null));assert.equal(selected.read().roll,0);twin.pad.axes=[0,0];selected.read();twin.pad.axes=[-.5,0];assert(selected.read().roll<0);
console.log('PASS explicit standard controller selection; disconnected selected device cannot silently transfer authority.');

const jitter=test('traditional');jitter.pad.axes=[.02,0,0];const promise=jitter.i.calibrateGamepad();setTimeout(()=>jitter.pad.axes=[.10,0,0],75);assert.equal((await promise).ok,false);
jitter.pad.axes=[0,0,0];const cancelled=jitter.i.calibrateGamepad();setTimeout(()=>jitter.i.releaseAll(),75);assert.equal((await cancelled).ok,false);
const yawNear=test('traditional');yawNear.i.setAxisTuning({gamepadRudder:'right-stick',rudder:{dead:.06,response:'linear'}});yawNear.pad.axes=[0,0,.08];assert.equal(yawNear.i.read().rudder,0);yawNear.pad.axes=[0,0,0];assert.equal(yawNear.i.read().rudder,0);yawNear.pad.axes=[0,0,.08];assert(yawNear.i.read().rudder>0);
console.log('PASS stable multiframe calibration, jitter/interruption rejection and exact shaped-yaw neutral rearm.');
