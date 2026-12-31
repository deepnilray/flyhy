import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {makeFlightRelease} from '../src/adapters/flight-release.js';
import {createCampaignEngine} from '../src/story/campaign-engine.js';
import {createRadioVoice,spokenReport} from '../src/ui/radio-voice.js';
import {runwayLighting} from '../source-v19/rain-lighting.js';
import {createFlightSoundState,flightSoundFrame} from '../source-v19/flight-audio.js';

const engine=createCampaignEngine(makeFlightRelease().campaignWorld());
const receipts=JSON.parse(await readFile(new URL('../verification/campaign-actual-solver-results.json',import.meta.url))).story.completed;
assert.equal(engine.legs.length,8);
for(let i=0;i<8;i++){
 const {day,leg}=engine.legs[i];
 const state=engine.deserializeCampaign({version:1,day,leg,status:'ready',attempts:i,completed:receipts.slice(0,i)});
 const m=engine.currentMission(state);
 assert.equal(m.id,receipts[i].id);
 assert.equal(m.weather==='storm',i===7);
 if(i===7){
  assert.equal(m.departure,'leknes');assert.equal(m.destination,'airport');
  const launch=engine.startSortie(state,{aircraft:'jet'});
  assert.equal(launch.weather,'storm');assert.equal(launch.light,'golden');
  const resumed=engine.deserializeCampaign(engine.serializeCampaign(state));
  assert.equal(resumed.completed.length,7);
  assert.equal(engine.startSortie(resumed,{aircraft:'prop'}).weather,'storm');
 }
}
for(const dark of [true,false]){
 let prev=runwayLighting(0,.000015,dark);
 for(let i=1;i<=100;i++){
  const cur=runwayLighting(i/100,.000015+i*.000005,dark);
  for(const key of ['intensity','pixels','opacity'])assert(cur[key]>prev[key]);
  prev=cur;
 }
 assert(prev.pixels<7&&prev.opacity<=1.13);
 assert.deepEqual(runwayLighting(1,1,dark),runwayLighting(2,2,dark));
}
const rainGain=weather=>flightSoundFrame(createFlightSoundState(),{speed:45,time:3,cam:'cockpit',aircraft:'jet',phase:'airborne'},{active:true,weather,dt:.016}).rainGain;
assert(rainGain('storm')>rainGain('rain')&&rainGain('rain')>rainGain('clear'));
assert.equal(spokenReport('CONTROL: Coast 71, 0.8 NM, 2300 ft above.'),'Coast 7 1, 0.8 nautical miles, 2300 feet above.');
let spoken=[],cancelled=0,status;
const synth={getVoices:()=>[{lang:'en-GB',localService:true}],speak(line){spoken.push(line);line.onstart()},cancel(){cancelled++}};
const radio=createRadioVoice({host:{speechSynthesis:synth,SpeechSynthesisUtterance:class{constructor(text){this.text=text}}},status:x=>status=x});
radio.play('Wind 050 degrees.');assert.equal(spoken[0].text,'Wind 0 5 0 degrees.');
radio.play('Coast 71');assert.equal(cancelled,1);spoken[0].onend();assert.equal(status,'RECEIVING');
radio.setEnabled(false);assert.equal(cancelled,2);radio.play('silent');assert.equal(spoken.length,2);
radio.setEnabled(true);radio.play('Recheck');spoken.at(-1).onerror();assert.equal(status,'TEXT ONLY');
createRadioVoice({host:{},status:x=>status=x}).play('no engine');assert.equal(status,'TEXT ONLY');
console.log('PASS all eight mission selections, storm restart, lamp power, rain audio, radio handoff, cancellation, mute and fallback');
