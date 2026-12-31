import assert from 'node:assert/strict';
import {createTilt,screenGravity,tiltBasis,relativeTilt} from '../src/core/tilt.js';
import {createInput} from '../src/core/input.js';
const neutral={roll:0,pitch:0};
const invert=(b,g,a)=>relativeTilt(screenGravity(b,g,a),tiltBasis(screenGravity(60,0,0)));
assert.equal(screenGravity(null,0),null);
assert.equal(tiltBasis([1,0,0]),null);
assert(invert(60,18,0).roll>0);
assert(invert(75,0,0).pitch>0);
assert(invert(45,0,0).pitch<0);
for(const [angle,b,g,rb,rg,pb,pg] of [[90,0,60,-15,60,0,75],[270,0,-60,15,-60,0,-75]]){
 const basis=tiltBasis(screenGravity(b,g,angle));
 assert(relativeTilt(screenGravity(rb,rg,angle),basis).roll>0,'landscape bank');
 assert(relativeTilt(screenGravity(pb,pg,angle),basis).pitch>0,'landscape pitch');
}
class Target extends EventTarget{
 constructor(){super();this.ms=0;this.performance={now:()=>this.ms};this.screen={orientation:{angle:0}};this.document=new EventTarget();this.document.hidden=false;this.document.hasFocus=()=>true;this.isSecureContext=true;this.DeviceOrientationEvent=class{};this.navigator={getGamepads:()=>[]};this.localStorage={getItem:()=>null,setItem(){}};}
 emit(type,fields={}){const e=new Event(type,{cancelable:true});for(const [k,v] of Object.entries(fields))Object.defineProperty(e,k,{value:v});this.dispatchEvent(e)}
 motion(beta,gamma,delta=30){this.ms+=delta;this.emit('deviceorientation',{beta,gamma});}
 steady(beta=60,gamma=0){for(let i=0;i<6;i++)this.motion(beta,gamma);}
}
const t=new Target(),tilt=createTilt({target:t});
t.steady();assert.deepEqual(tilt.read(),neutral);
assert(await tilt.enable());t.steady();assert.deepEqual(tilt.read(),neutral);
for(let i=0;i<10;i++)t.motion(72,45);
assert(tilt.read().roll>.2&&tilt.read().pitch>.3);
for(let i=0;i<10;i++){t.ms+=100;t.emit('devicemotion',{rotationRate:{alpha:0,beta:0,gamma:0}})}assert(tilt.read().roll>.2,'steady held command remains live with motion heartbeat');
t.ms+=20;t.emit('devicemotion',{rotationRate:{alpha:15,beta:0,gamma:0}});
for(let i=0;i<6;i++){t.ms+=100;t.emit('devicemotion',{rotationRate:{alpha:0,beta:0,gamma:0}})}
assert.deepEqual(tilt.read(),neutral,'rotation followed by only steady gyro cannot hold stale pose');
t.steady(60,0);for(let i=0;i<10;i++)t.motion(72,45);assert(tilt.read().roll>.2);
t.ms+=501;t.emit('devicemotion',{rotationRate:{alpha:0,beta:0,gamma:0}});assert.deepEqual(tilt.read(),neutral);
t.steady(72,45);assert.deepEqual(tilt.read(),neutral);
tilt.blur();t.steady(30,-20);assert.deepEqual(tilt.read(),neutral);
tilt.focus();t.steady(30,-20);assert.deepEqual(tilt.read(),neutral);
t.screen.orientation.angle=90;t.steady(0,60);assert.deepEqual(tilt.read(),neutral);
for(let i=0;i<10;i++)t.motion(-15,60);assert(tilt.read().roll>.2);
tilt.disable();t.steady();assert.deepEqual(tilt.read(),neutral);assert.equal(tilt.isEnabled(),false);
const single=new Target();const st=createTilt({target:single});assert(await st.enable());single.motion(60,0);single.ms+=130;assert.deepEqual(st.read(),neutral);assert.equal(st.state().status,'Tilt active');st.dispose();
const denied=new Target();denied.DeviceOrientationEvent.requestPermission=async()=> 'denied';const dt=createTilt({target:denied});assert.equal(await dt.enable(),false);assert.deepEqual(dt.read(),neutral);
const blocked=new Target();blocked.isSecureContext=false;assert.equal(await createTilt({target:blocked}).enable(),false);
const race=new Target();let reply;race.DeviceOrientationEvent.requestPermission=()=>new Promise(r=>reply=r);const rt=createTilt({target:race});const pending=rt.enable();rt.disable();reply('granted');assert.equal(await pending,false);assert.equal(rt.isEnabled(),false);
class UI extends EventTarget{constructor(){super();this.attrs={};this.disabled=false;this.textContent='';}setAttribute(k,v){this.attrs[k]=v;}}
const inputTarget=new Target(),toggle=new UI(),center=new UI(),status=new UI();
const root={querySelectorAll(s){return s==='[data-tilt-toggle]'?[toggle]:s==='[data-tilt-center]'?[center]:s==='[data-tilt-status]'?[status]:[]},querySelector(){return null}};
const input=createInput(root,{target:inputTarget});
toggle.dispatchEvent(new Event('click'));inputTarget.steady();for(let i=0;i<10;i++)inputTarget.motion(72,45);
const motion=input.read();assert(motion.roll>.1&&motion.pitch>.2);assert.equal(motion.throttle,0);assert.equal(motion.rudder,0);
inputTarget.emit('keydown',{code:'KeyA',key:'a'});inputTarget.emit('keydown',{code:'KeyD',key:'d'});
const oppose=input.read();assert.equal(oppose.roll,0);assert.equal(oppose.pitch,0);
inputTarget.emit('keyup',{code:'KeyD',key:'d'});const keyboard=input.read();assert.equal(keyboard.roll,-1);assert.equal(keyboard.pitch,0);
inputTarget.emit('keyup',{code:'KeyA',key:'a'});assert.equal(input.read().roll,0);inputTarget.steady();for(let i=0;i<10;i++)inputTarget.motion(72,45);assert(input.read().roll>.1);
input.releaseAll();assert.equal(input.read().pitch,0);assert.equal(input.read().roll,0);
inputTarget.steady();for(let i=0;i<10;i++)inputTarget.motion(72,45);inputTarget.emit('blur');assert.equal(input.read().roll,0);assert.equal(input.read().pitch,0);
inputTarget.emit('focus');inputTarget.steady(72,45);assert.equal(input.read().pitch,0);
toggle.dispatchEvent(new Event('click'));assert.equal(input.read().roll,0);assert.equal(toggle.attrs['aria-pressed'],'false');input.dispose();
console.log('PASS portrait and both landscape signs, stable calibration, stale/blur/pause/disable neutral, permission deny/race, keyboard override, independent power/rudder.');
