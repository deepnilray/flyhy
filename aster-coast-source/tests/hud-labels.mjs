import assert from 'node:assert/strict';
import {createHUD} from '../src/ui/hud.js';
const nodes=new Map(),root={body:{dataset:{}},getElementById(id){if(!nodes.has(id))nodes.set(id,{textContent:'',title:'',hidden:false,style:{getPropertyValue(){return ''},setProperty(){}},attrs:new Map(),getAttribute(k){return this.attrs.get(k)??null},setAttribute(k,v){this.attrs.set(k,v)},removeAttribute(k){this.attrs.delete(k)}});return nodes.get(id)},querySelector(id){return this.getElementById(id)}};
const hud=createHUD(root),state={fdmModel:'ac07-jsbsim',phase:'parked',aircraft:'prop',physicsMode:'full',throttle:0,trimNorm:0,flaps:0,gear:1,speed:0};
let metrics={speedKind:'IAS',indicatedApproximate:false,speedKnots:0,groundSpeedKnots:0,altitudeFeet:17,headingDeg:194,trackDeg:170,verticalFpm:0,bankDeg:0,pitchDeg:0};
const update=patch=>{Object.assign(metrics,patch);hud.update(state,metrics,{paused:true});};
update({});assert.equal(nodes.get('speed-kind').title,'Indicated airspeed');assert.equal(nodes.get('heading-kind').textContent,'HDG · °');
update({speedKind:'IAS',indicatedApproximate:true});assert.equal(nodes.get('speed-kind').title,'Approximate indicated airspeed');
update({speedKind:'GS',indicatedApproximate:true,groundSpeedKnots:5});assert.equal(nodes.get('speed-kind').title,'Ground speed');assert.equal(nodes.get('heading-kind').textContent,'HDG · TRK 170');
update({speedKind:'TAS',indicatedApproximate:false,groundSpeedKnots:2.99});assert.equal(nodes.get('speed-kind').title,'True airspeed');assert.equal(nodes.get('heading-kind').textContent,'HDG · °');
console.log('Exact IAS, approximate IAS, GS/TAS semantics and undefined near-zero track PASS');

state.phase='airborne';update({});assert.equal(nodes.get('phase').hidden,true);
state.warning='TERRAIN AHEAD';update({});assert.equal(nodes.get('warning').textContent,'TERRAIN AHEAD · CLIMB');assert.equal(nodes.get('warning').hidden,false);
state.phase='landed';update({});assert.equal(nodes.get('phase').hidden,false);assert.equal(nodes.get('phase').textContent,'LANDED');
hud.status('Preparing Lofoten terrain…',{done:417,total:419});
const load=nodes.get('loading-text');assert.equal(load.textContent,'Preparing Lofoten terrain…');assert.equal(load.getAttribute('data-progress-now'),'417');assert.equal(load.getAttribute('data-progress-total'),'419');
hud.status('Preparing the flight deck…');assert.equal(load.getAttribute('data-progress-now'),null);assert.equal(load.getAttribute('data-progress-total'),null);
console.log('PASS redundant airborne hidden, grounded phase and terrain safety warning retained; actual terrain progress data separated from visible copy');

update({verticalFpm:-0.01,altitudeFeet:-0.1});
assert.equal(nodes.get('vs').textContent,'0');
assert.equal(nodes.get('alt').textContent,'0');
update({verticalFpm:-1234.25,altitudeFeet:1650.6});
assert.equal(nodes.get('vs').textContent,'-1,234');
assert.equal(nodes.get('alt').textContent,'1,651');
console.log('PASS rounded instrument zero, descent sign and thousands separators');

const prompt=fields=>{
 Object.assign(state,{warning:'',brake:false,brakePressure:0,phase:'takeoff'},fields);
 update({});
 const cue=nodes.get('pilot-cue');
 return cue.hidden?'':cue.textContent;
};
assert.equal(prompt({phase:'taxi',speed:1,iasKnots:60}),'RUDDER TO STEER');
assert.equal(prompt({iasKnots:54.9,speed:42}),'HOLD RUNWAY HEADING');
assert.equal(prompt({iasKnots:55}),'ROTATE GENTLY');
assert.equal(prompt({brakePressure:.7}),'HOLD RUNWAY HEADING');
assert.equal(prompt({warning:'TERRAIN AHEAD'}),'');
for(const [aircraft,rotation] of [['jet',53],['prop',46]]){
 const threshold=rotation*.82;
 assert.equal(prompt({aircraft,fdmModel:null,physicsMode:'full',speed:60,tas:threshold-.1}),'HOLD RUNWAY HEADING');
 assert.equal(prompt({tas:threshold}),'ROTATE GENTLY');
 assert.equal(prompt({physicsMode:'accessible',speed:threshold-.1}),'HOLD RUNWAY HEADING');
 assert.equal(prompt({speed:threshold}),'ROTATE GENTLY');
 assert.equal(prompt({brake:true}),'HOLD RUNWAY HEADING');
}
console.log('PASS taxi, acceleration and rotation cues for standard and native aircraft');

for(const [gear,gearTarget,expected] of [[1,1,'DN'],[.5,0,'↑ MOV'],[0,0,'UP'],[.4,1,'↓ MOV']]){
 Object.assign(state,{physicsMode:'full',aircraft:'jet',gear,gearTarget,flaps:.45,brakePressure:.7});
 update({});
 assert.equal(nodes.get('keyboard-gear').textContent,expected);
 assert.equal(nodes.get('keyboard-flap').textContent,'45%');
 assert.equal(nodes.get('keyboard-brake').textContent,'70%');
 for(const name of ['gear','flap','brake'])assert.equal(nodes.get('keyboard-'+name).textContent,nodes.get(name+'-state').textContent);
}
Object.assign(state,{aircraft:'prop',physicsMode:'accessible',brakePressure:0});
update({});
assert.equal(nodes.get('keyboard-gear').textContent,'FIXED');
assert.equal(nodes.get('keyboard-flap').textContent,'AUTO');
assert.equal(nodes.get('keyboard-brake').textContent,'OFF');
console.log('PASS keyboard and touch configuration readouts agree');

const rotation=(bankDeg,fields={})=>{
 metrics.bankDeg=bankDeg;
 return prompt({aircraft:'prop',physicsMode:'full',fdmModel:'ac07-jsbsim',iasKnots:70,wow:false,...fields});
};
assert.equal(rotation(1),'KEEP WINGS LEVEL');
assert.equal(rotation(6),'LEVEL WINGS · ROLL RIGHT');
assert.equal(rotation(4),'LEVEL WINGS · ROLL RIGHT');
assert.equal(rotation(2),'KEEP WINGS LEVEL');
assert.equal(rotation(-6),'LEVEL WINGS · ROLL LEFT');
assert.equal(rotation(-6,{warning:'PULL UP'}),'');
assert.equal(rotation(6,{phase:'taxi'}),'RUDDER TO STEER');
assert.equal(rotation(4,{wow:true}),'ROTATE GENTLY');
assert.equal(rotation(8,{brake:true}),'HOLD RUNWAY HEADING');
console.log('PASS AC-07 bank cue direction, deadband, wheel unloading and warning priority');
