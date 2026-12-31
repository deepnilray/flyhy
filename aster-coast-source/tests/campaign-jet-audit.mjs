import assert from 'node:assert/strict';
import {makeFlightRelease} from '../src/adapters/flight-release.js';
import {createAccessibleController} from '../src/core/accessible-command.js';
import {createCampaignEngine} from '../src/story/campaign-engine.js';
import {readFile,writeFile} from 'node:fs/promises';
const f=makeFlightRelease();await f.prepare({manifest:JSON.parse(await readFile('./public/data/full-terrain-manifest.json')),pack:new Blob([await readFile('./public/lofoten10m.fdtpack')]),baseURL:'file:///unused/'});
const w=f.campaignWorld(),eng=createCampaignEngine(w),campaign=eng.newCampaign(),iLeg=Number(process.env.LEG||2),prior=JSON.parse(await readFile('./verification/campaign-actual-solver-results.json')).story.completed;
campaign.day=prior[iLeg].day; campaign.leg=prior[iLeg].leg; campaign.completed=prior.slice(0,iLeg); campaign.attempts=iLeg;
const mission=eng.currentMission(campaign),opts=eng.startSortie(campaign,{aircraft:'jet'}),s=f.spawn({...opts,mode:'accessible'}),control=createAccessibleController(a=>w.aircraftProfiles[a]),A=f.airfields.find(a=>a.id===opts.destination),B=f.airfields.find(a=>a.id===opts.departure);
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),wrap=x=>Math.atan2(Math.sin(x),Math.cos(x)),D=Math.PI/180,dt=1/60;
const coords=(along,lateral=0)=>[A.x-Math.sin(A.heading)*along+Math.cos(A.heading)*lateral,A.z+Math.cos(A.heading)*along+Math.sin(A.heading)*lateral];
const west=opts.destination==='leknes';
let phase='takeoff',lastWarning='',events=[],trail=[],mins=1e9,wasGround=true,result,throttle=1;
const cmd=()=>{let pitch=0,roll=0,brake=false,t=1;
if(phase==='takeoff'){pitch=s.speed>=64?.9:0;if(s.phase==='airborne')phase='climb'}
if(phase==='climb'){
 const head=s.y<80?B.heading:(west?Math.PI/2:B.heading);roll=-clamp(wrap(head-s.heading)/(.5),-1,1);pitch=.90;
 if(s.y>1300)phase='transit';
}
if(phase==='transit'||phase==='intercept'||phase==='approach'){
 let target=phase==='transit'?coords(west?23000:19000,0):phase==='intercept'?coords(9000,0):coords(-3000,0);
 const dist=Math.hypot(s.x-target[0],s.z-target[1]),along=(s.z-A.z)*Math.cos(A.heading)-(s.x-A.x)*Math.sin(A.heading),cross=(s.x-A.x)*Math.cos(A.heading)+(s.z-A.z)*Math.sin(A.heading);
 let head=Math.atan2(target[0]-s.x,-(target[1]-s.z));
 if(phase==='transit'&&dist<1500){phase='intercept';events.push({switch:phase,time:s.time,along,cross});}
 if(phase==='intercept'&&along<17500&&Math.abs(cross)<450&&Math.abs(wrap(s.heading-A.heading))<18*D){phase='approach';events.push({switch:phase,time:s.time,along,cross});}
 if(phase==='approach')head=A.heading+Math.atan2(-cross,Math.max(330,Math.min(1100,along+400)))+wrap(s.heading-(s.track??s.heading));
 roll=-clamp(wrap(head-s.heading)/(.32),-1,1);
 let wanted=west?1100:950;
 if(phase!=='transit'){
  // Game test path: crest clearance, energy stabilization before final, then committed descent.
  wanted=A.height+1.35+Math.max(0,along-460)*.056; if(west&&along>9500&&along<11200)wanted=Math.max(wanted,500); if(along<800)wanted=A.height+1.35+Math.max(0,along-460)*.032;
 }
 let targetSpeed=phase==='approach'?65:phase==='intercept'?86:120;if(along<4500&&phase!=='transit')targetSpeed=65;
 let error=targetSpeed-s.speed;t=clamp(.45+error*.045,0,1);
 let vDemand=clamp((wanted-s.y)*.09,-6,5);
 if(phase!=='transit'&&along>800)vDemand=clamp((wanted-s.y)*.22-(s.groundSpeed??s.speed)*.056,-8,4);
 if(phase==='approach'&&along<800)vDemand=clamp((wanted-s.y)*.28-1.6,-7.0,-.55);
 pitch=clamp(Math.asin(clamp(vDemand/Math.max(20,s.speed),-.35,.35))/(vDemand>=0?10*D:8*D),-1,1);if(phase==='approach'&&s.near<.35)pitch=0;
}
if(s.phase==='landed'){phase='rollout';brake=true;t=0;roll=0;pitch=0}
return {pitch,roll,brake,throttleSet:t};
};
eng.updateSortie(campaign,s);
for(let i=0;i<60*2200;i++){
 const raw=cmd(), c=control(s,raw);f.step(s,{...f.environmentCommand(s,{weather:opts.weather}),...c,surfaceHeight:f.surfaceHeight},dt);result=eng.updateSortie(campaign,s);
 if(s.warning!==lastWarning){events.push({time:s.time,phase,warning:s.warning,x:s.x,z:s.z,y:s.y,heading:s.heading,vertical:s.vertical,near:s.near,forwardRisk:s.forwardRisk});lastWarning=s.warning}
 if(s.phase==='airborne')mins=Math.min(mins,s.near);
 if(i%600===0){let q={time:s.time,phase,phys:s.phase,x:s.x,y:s.y,z:s.z,speed:s.speed,heading:s.heading,pitch:s.pitch,vertical:s.vertical,warning:s.warning,raw};trail.push(q);if(i%3600===0)console.log(JSON.stringify(q))}
 if(result.legCompleted||result.failed||s.phase==='crashed'||s.phase==='landed'&&s.speed<.1)break;
}
console.log(JSON.stringify({final:s,campaign:campaign.status,reason:campaign.reason,result,events:events.slice(-20)},null,2));await writeFile('campaign-jet-'+iLeg+'.json',JSON.stringify({trail,events,final:s,campaign,result},null,2));

assert.equal(campaign.status,iLeg===7?'finished':'day-complete');assert.equal(campaign.completed.length,iLeg+1);assert.equal(s.phase,'landed');assert(s.speed<=.65);assert.equal(s.landings,1);assert.equal(s.crashes,0);assert(s.landingSample.sinkRate<3);assert(Math.abs(s.landingSample.lateralOffset)<10);
