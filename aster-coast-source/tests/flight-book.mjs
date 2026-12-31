import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createFlightPlan,legData,runwayData} from '../src/core/flight-plan.js';
import {stationClips,createController} from '../src/ui/radio-voice.js';
import {opening,arrival,epilogue} from '../src/story/last-light.js';
const field={id:'airport',heading:0,x:0,z:-1852};
let mission=null;
const plan=createFlightPlan([field],{navigation:()=>mission,informationRoute:()=>mission});
assert.equal(plan.route(),null);
assert(plan.setDirect('airport'));assert.equal(plan.route().destination,field.id);
assert.equal(plan.information().direct,true);
assert(!plan.setDirect('bogus'));
plan.reset();assert.equal(plan.information(),null);
mission={destination:'leknes'};assert(!plan.setDirect('airport'));assert.equal(plan.route(),mission);
const state={x:0,z:0,vx:0,vz:-20,heading:0};
assert.equal(legData(state,field).seconds,93);
assert.equal(legData({...state,vz:20},field).seconds,null);
assert.equal(legData({...state,z:-1852},field).course,null);
assert.equal(runwayData(field,{speedKnots:10,fromDeg:100}).cross,10);
assert.equal(runwayData(field,{speedKnots:10,fromDeg:180}).head,10);
const clips=stationClips({airport:'airport',weather:'storm',wind:{fromDeg:0,speedKnots:23}});
assert.deepEqual(clips,['helle','storm','wind','3','6','0','degrees','2','3','knots']);
const catalog=JSON.parse(await readFile('public/radio/transcript.json'));
for(const key of [...clips,'0','1','2','3','4','5','6','7','8','9','calm','maritime','leknes','rain','clear','snow','overcast','traffic','roger','outside']){
 assert(catalog[key+'.mp3']);assert((await readFile('public/radio/'+key+'.mp3')).length>500);
}
const started=[],stopped=[];
class Context{
 currentTime=0;resume(){} close(){return Promise.resolve()}
 decodeAudioData(){return {duration:1}}
 createBufferSource(){return {connect(){},disconnect(){},stop(){stopped.push(1)},start(t){started.push(t)}}}
}
const controller=createController({status:()=>{}},{AudioContext:Context,fetch:async()=>({ok:true,arrayBuffer(){}}),document:{baseURI:'https://example.invalid/aster-coast/'}});
await controller.play('call',clips);assert.equal(started.length,clips.length);
assert(Math.abs(started[2]-started[1]-1.30)<.001);
controller.setEnabled(false);assert.equal(stopped.length,clips.length);
await controller.play('silent',clips);assert.equal(started.length,clips.length);controller.dispose();
const prior={get:id=>({'d5-account':'protected','d7-crew':'alternatives'})[id]};
const last={id:'harbour-2',completedTime:652.7};
assert(opening(last,prior).some(x=>x.text.includes('protecting')));
assert(arrival(last,prior).some(x=>x.text.includes('10 minutes, 53 seconds')));
assert(arrival(last,prior).some(x=>x.text.includes('standing by')));
assert(epilogue(prior).some(x=>x.id==='epilogue-seat'));
console.log('PASS flight book, destination lock, wind, radio scheduling, audio assets and story callbacks');
