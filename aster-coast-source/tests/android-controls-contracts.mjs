import assert from 'node:assert/strict';
import {createInput} from '../src/core/input.js';
import {createHUD} from '../src/ui/hud.js';
class Node extends EventTarget{
 constructor({action,kind}={}){super();this.dataset=action?{control:action}:{};this.kind=kind;this.attrs=new Map();this.css=new Map();this.disabled=false;this.style={setProperty:(k,v)=>this.css.set(k,v),getPropertyValue:k=>this.css.get(k)||'',removeProperty:k=>this.css.delete(k)};this.textContent='';this.hidden=false;}
 closest(q){if(this.kind==='editable'&&q.startsWith('input,'))return this;if(this.kind==='settings'&&q==='.stick-settings')return this;if(this.dataset.control&&q==='button[data-control]')return this;if(this.dataset.control&&q==='button')return this;return null}
 getBoundingClientRect(){return {left:0,top:0,width:120,height:120,bottom:120}}
 getAttribute(k){return this.attrs.get(k)??null}setAttribute(k,v){this.attrs.set(k,String(v))}hasAttribute(k){return this.attrs.has(k)}removeAttribute(k){this.attrs.delete(k)}setPointerCapture(){}hasPointerCapture(){return false}
}
const target=new Node(),body=new Node(),lever=new Node({kind:'throttle'}),rudder=new Node({kind:'rudder'}),stick=new Node({kind:'stick'}),plus=new Node({action:'trimUp'}),minus=new Node({action:'trimDown'}),flaps=new Node({action:'flaps'}),gear=new Node({action:'gear'}),brake=new Node({action:'brake'}),editable=new Node({kind:'editable'}),settings=new Node({kind:'settings'});target.navigator={};target.localStorage={getItem:()=>null};const controls=[plus,minus,flaps,gear,brake],nodes=new Map();const root={body,querySelectorAll(s){return {'[data-control]':controls,'[data-throttle]':[lever],'[data-rudder]':[rudder],'[data-joystick]':[stick]}[s]||[]},querySelector(s){return {'[data-throttle]':lever,'[data-control="gear"]':gear,'[data-control="flaps"]':flaps,'[data-control="brake"]':brake}[s]||null},getElementById(id){if(!nodes.has(id))nodes.set(id,new Node());return nodes.get(id)}};
const input=createInput(root,{target});
function evt(type,props){const e=new Event(type,{cancelable:true});for(const [k,v] of Object.entries(props))Object.defineProperty(e,k,{value:v,configurable:true});return e}
function key(type,code,focused=body,key=code){target.dispatchEvent(evt(type,{code,key,target:focused,altKey:false,metaKey:false,repeat:false}))}
for(let slider of [lever,rudder]){for(const [code,field,value] of [['KeyS','pitch',1],['KeyA','roll',-1],['KeyQ','rudder',-1],['Space','brake',true],['BracketRight','trim',1]]){key('keydown',code,slider);assert.equal(input.read()[field],value);key('keyup',code,slider);assert.equal(input.read()[field],field==='brake'?false:0)}key('keydown','KeyF',slider);key('keyup','KeyF',slider);assert.equal(input.read().flapsToggle,true);assert.equal(input.read().flapsToggle,false)}
for(let n of [editable,settings]){key('keydown','KeyS',n);assert.equal(input.read().pitch,0)}
key('keydown','BracketRight');key('keyup','BracketRight');assert.equal(input.read().trim,1);assert.equal(input.read().trim,0);key('keydown','BracketLeft');assert.equal(input.read().trim,-1);assert.equal(input.read().trim,-1);key('keyup','BracketLeft');assert.equal(input.read().trim,0);
const pe=(node,type,id)=>node.dispatchEvent(evt(type,{button:0,pointerId:id,clientX:60,clientY:60}));pe(plus,'pointerdown',1);pe(plus,'pointerup',1);assert.equal(input.read().trim,1);assert.equal(input.read().trim,0);pe(plus,'pointerdown',2);pe(plus,'pointercancel',2);assert.equal(input.read().trim,0);pe(minus,'pointerdown',3);assert.equal(input.read().trim,-1);pe(minus,'lostpointercapture',3);assert.equal(input.read().trim,0);key('keydown','BracketRight');input.releaseAll();assert.equal(input.read().trim,0);key('keyup','BracketRight');
const hud=createHUD(root);const metrics={speedKind:'IAS',speedKnots:82,altitudeFeet:1200,headingDeg:123,verticalFpm:500};const clock={paused:false};const state={phase:'airborne',aircraft:'prop',physicsMode:'accessible',fdmModel:'ac07-jsbsim',throttle:.57,trimNorm:-.32,flaps:.49,flapTarget:.5,gear:1,brakePressure:.52};hud.update(state,metrics,clock);assert.equal(root.body.dataset.manualConfig,'true');assert.equal(nodes.get('trim-state').textContent,'-32%');assert.equal(nodes.get('flap-state').textContent,'49%');assert.equal(flaps.disabled,false);assert.equal(gear.disabled,true);assert.equal(nodes.get('brake-state').textContent,'52%');assert.equal(brake.getAttribute('data-engaged'),'true');hud.update({...state,trimNorm:.27,brakePressure:0},metrics,clock);assert.equal(nodes.get('trim-state').textContent,'+27%');assert.equal(nodes.get('brake-state').textContent,'OFF');
hud.update({...state,fdmModel:null,trimAlpha:.1},metrics,clock);assert.equal(root.body.dataset.manualConfig,'false');assert.equal(nodes.get('trim-state').textContent,'+5.7°');assert.equal(nodes.get('flap-state').textContent,'AUTO');assert.equal(flaps.disabled,true);
console.log('PASS focused visible sliders preserve flight keys; editable/settings protect local keys; held and between-tick trim presses, cancellation, blur; native Accessible signed trim, actual flap/brake position and fixed gear; legacy accessible automatic preserved');

hud.update({...state,pitch:.21,roll:-.72},{...metrics,pitchDeg:12.4,bankDeg:-42.6},clock);assert.equal(nodes.get('pitch-readout').textContent,'+12°');assert.equal(nodes.get('bank-readout').textContent,'R43°');
hud.update({...state,pitch:-.21,roll:.72},{...metrics,pitchDeg:-12.4,bankDeg:42.6},clock);assert.equal(nodes.get('pitch-readout').textContent,'-12°');assert.equal(nodes.get('bank-readout').textContent,'L43°');
hud.update({...state,pitch:0,roll:0},{...metrics,pitchDeg:0,bankDeg:0},clock);assert.equal(nodes.get('pitch-readout').textContent,'0°');assert.equal(nodes.get('bank-readout').textContent,'0°');console.log('PASS true signed native pitch/bank; left/right bank convention and zero state');

// Reproduce the prop parked frame at 0.25 s and the signed zero seen at taxi.
// Instrument telemetry is read-only. Moving and airborne descent must survive.
for (const [phase, speedKnots, verticalFpm, shown] of [
 ['parked', .14, -84, '0'],
 ['parked', 1, -84, '-84'],
 ['taxi', 2, -.12, '0'],
 ['airborne', 0, -84, '-84'],
 ['airborne', 75, -1234.3, '-1,234'],
 ['landed', 61, 34, '34']
]) {
 const reading=Object.freeze({...metrics,speedKind:phase==='airborne'?'IAS':'GS',speedKnots,verticalFpm,altitudeFeet:-.1});
 hud.update(Object.freeze({...state,phase}),reading,clock);
 assert.equal(nodes.get('vs').textContent,shown,phase+' V/S');
 assert.equal(nodes.get('alt').textContent,'0');
}
console.log('PASS parked settling, signed zero, live descent and rollout HUD values');
