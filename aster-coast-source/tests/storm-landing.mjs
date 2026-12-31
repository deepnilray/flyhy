// Regression pilot for the measured island route. Test-only controller.
import assert from 'node:assert/strict';
import {makeFlightRelease} from '../src/adapters/flight-release.js';
import {createAccessibleController} from '../src/core/accessible-command.js';
import {pilotCommand} from '../src/core/pilot-command.js';
import {createCampaignEngine} from '../src/story/campaign-engine.js';
import {readFile} from 'node:fs/promises';

const f=makeFlightRelease();await f.prepare({manifest:JSON.parse(await readFile('./public/data/full-terrain-manifest.json')),pack:new Blob([await readFile('./public/lofoten10m.fdtpack')]),baseURL:'file:///unused/'});
const w=f.campaignWorld(),eng=createCampaignEngine(w),receipts=JSON.parse(await readFile('verification/campaign-actual-solver-results.json')).story.completed;
const clamp=(x,a=-1,b=1)=>Math.max(a,Math.min(b,x)),wrap=x=>Math.atan2(Math.sin(x),Math.cos(x)),D=Math.PI/180,dt=1/60;
const batch=[{speed:63,td:375},{speed:65,td:400,rate:.037}];
for(const {speed=63,td=375,rate=0.039,cutoff=2120,lead=1450,verbose=false,rotate=60,rollGain=0.29,aircraft='jet',gust=.0} of batch){
const campaign=eng.deserializeCampaign({version:1,day:7,leg:1,status:'ready',attempts:7,completed:receipts.slice(0,7)});
const opts=eng.startSortie(campaign,{aircraft}),s=f.spawn({...opts,mode:'accessible'}),control=createAccessibleController(a=>w.aircraftProfiles[a]);
assert.equal(opts.weather,'storm');assert.equal(campaign.completed.length,7);
let phase='takeoff',lastWarning='',events=[],result,limit=0,landing=null;
function set(n){if(phase!==n){phase=n;events.push([phase,Math.round(s.time),Math.round(s.x),Math.round(s.y),Math.round(s.z),Math.round(s.speed)])}}
const cmd=()=>{
 let pitch=0,roll=0,brake=false,t=1,rudder=0;
 if(phase==='takeoff'){pitch=s.speed>=rotate?.9:0;if(s.phase==='airborne')set('climb')}
 if(phase==='climb'){
  const head=s.y<90?.281:1.47;roll=clamp(wrap(head-s.heading)/.5);pitch=.95;
  if(s.y>1100)set('transit');
 }
 if(phase==='transit'&&s.x>-lead)set('intercept');
 if(phase==='intercept'&&s.z<6900&&Math.abs(s.x)<200&&Math.abs(wrap(s.heading))<18*D)set('approach');
 if(['transit','intercept','approach'].includes(phase)){
  let along=s.z,cross=s.x;
  let head=phase==='transit'?Math.atan2(-cross,along-12000):Math.atan2(-cross,Math.max(480,Math.min(1200,along+200)));
  head+=wrap(s.heading-(s.track??s.heading));
  roll=clamp(wrap(head-s.heading)/rollGain);
  let wanted=phase==='transit'?Math.min(1100,580+Math.max(0,-cross-5500)*.046):Math.min(580,73+Math.max(0,along-2100)*.050);
  if(phase==='approach'&&along<cutoff)wanted=6.2484+1.43+along*.00567+Math.max(0,along-td)*rate;
  const targetSpeed=phase==='transit'&&cross<-22000?93:speed;
  t=clamp(.27+(targetSpeed-s.speed)*.055,0,1);
  let vDemand=clamp((wanted-s.y)*.12,-8,5);
  if(phase!=='transit'&&along<12500&&along>2100)vDemand=clamp((wanted-s.y)*.12-4.2,-8.8,2);
  if(phase==='approach'&&along<cutoff)vDemand=clamp((wanted-s.y)*.18-rate*speed-.6,-4.8,-1.45);
  pitch=clamp(Math.asin(clamp((vDemand-gust*(s.vertical-s.speed*Math.sin(s.gamma)))/Math.max(20,s.speed),-.35,.35))/(8*D));
 }
 if(s.phase==='landed'){set('rollout');brake=true;t=0;roll=0;pitch=0}
 return {pitch,roll,brake,throttleSet:t,rudder};
};
eng.updateSortie(campaign,s);
for(let i=0;i<60*1300;i++){
 const raw=cmd(), c=control(s,pilotCommand(raw));f.step(s,{...f.environmentCommand(s,{weather:opts.weather}),...c,surfaceHeight:f.surfaceHeight},dt);result=eng.updateSortie(campaign,s);
 if(s.phase==='landed'&&phase!=='rollout')landing={vx:s.vx,vz:s.vz,heading:s.heading,track:s.track};
 if(phase==='rollout'&&landing&&!landing.second){landing.second={vx:s.vx,vz:s.vz,heading:s.heading,track:s.track};landing.jump=Math.hypot(s.vx-landing.vx,s.vz-landing.vz);}
 if(s.boundaryLimited)limit++;
 if(s.warning!==lastWarning){events.push([s.warning,Math.round(s.time),Math.round(s.x),Math.round(s.y),Math.round(s.z)]);lastWarning=s.warning;}
 if(verbose&&(i%1800===0 || s.z<2000 && i%120===0 || s.z<490&&s.z>-500&&i%30===0))console.log('trace',phase,...[s.time,s.x,s.y,s.z,s.speed,s.vertical,s.near,s.heading/D,s.track/D,s.pitch/D,s.roll/D].map(z=>+z.toFixed(2)));
 if(result.legCompleted||result.failed||s.phase==='crashed'||s.phase==='landed'&&s.speed<.1)break;
}
console.log(JSON.stringify({speed,td,rate,cutoff,lead,aircraft,limit,transition:landing,phase:s.phase,time:s.time,x:s.x,z:s.z,y:s.y,speedEnd:s.speed,vertical:s.vertical,roll:s.roll/D,track:s.track/D,pitch:s.pitch/D,heading:s.heading/D,status:campaign.status,reason:campaign.reason,landing:s.landingSample,receipt:campaign.completed[7],events:verbose?events.slice(-14):[]}));
 {
  assert(landing?.jump<.25,'abrupt crosswind velocity change at rollout');
  assert(Math.abs(landing.second.heading-landing.heading)<.025,'abrupt nose rotation');
  assert.equal(eng.currentMission(campaign).completedTime,campaign.completed.at(-1).time);
  assert.equal(s.phase,'landed');assert.equal(campaign.status,'finished');assert.equal(campaign.completed.length,8);
  assert.equal(s.crashes,0);assert.equal(s.landings,1);assert.equal(limit,0);assert.equal(campaign.completed.at(-1).id,'harbour-2');
  assert.equal(eng.deserializeCampaign(eng.serializeCampaign(campaign)).status,'finished');
  assert(s.speed<=.65&&s.throttle<=.08&&s.brake);assert(Math.abs(s.landingSample.lateralOffset)<10);assert(s.landingSample.sinkRate<3);
  for(let i=0;i<60&&s.speed>.001;i++)f.step(s,{...f.environmentCommand(s,{weather:opts.weather}),...control(s,pilotCommand(cmd())),surfaceHeight:f.surfaceHeight},dt);
  assert.equal(s.speed,0);assert.equal(s.phase,'landed');console.log('PASS stopped at',s.x,s.z,'remaining runway metres',474.5+s.z);
 }
}
