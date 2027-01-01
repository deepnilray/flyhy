import assert from 'node:assert/strict';
import {f,w,dep,createRuntime,campaign} from '../verification/native-fdm/native-harness.mjs';
import {pilotCueText} from '../src/ui/hud.js';
import {landingPracticeCue} from '../src/core/landing-practice-brake.js';
import {routeGuidance,routeTerrainLevel,afisNavigation} from '../src/ui/afis-guidance.js';
import {offlineVoicePlan} from '../src/ui/afis-voice.js';
const c=campaign.newCampaign(),opts=campaign.startSortie(c,{aircraft:'prop'}),mission=campaign.currentMission(c);
const env={missionId:opts.missionId,weather:opts.weather,light:opts.light},a=w.helle;
const D=180/Math.PI,clamp=(v,m,M)=>Math.max(m,Math.min(M,v)),wrap=v=>Math.atan2(Math.sin(v),Math.cos(v));
const snap=s=>({time:s.time,phase:s.phase,IAS:s.iasKnots,groundSpeed:s.groundSpeed,near:s.near,alt:s.y,cross:(s.x-a.x)*Math.cos(a.heading)+(s.z-a.z)*Math.sin(a.heading),along:(s.x-a.x)*Math.sin(a.heading)-(s.z-a.z)*Math.cos(a.heading),heading:s.heading*D,vertical:s.vertical,warning:s.warning});
const rows=[];
for(const mode of ['accessible','full']){
 const s=f.spawn({...opts,mode});s.physicsMode=mode;const n=await createRuntime(s,w,dep);let before=null,after=null;
 try{
 for(let i=0;i<60*30;i++){
  const m=f.instruments(s);
  const oldRotate=s.phase!=='parked'&&(mode==='full'||s.speed>=46*.82);
  if(!before&&oldRotate)before=snap(s);
  if(!after&&pilotCueText(s,m).startsWith('ROTATE GENTLY'))after=snap(s);
  n.step(s,{...f.environmentCommand(s,env),pitch:0,roll:0,rudder:0,throttleSet:1,brake:0},1/60);
  assert.notEqual(s.phase,'airborne');assert.notEqual(s.phase,'crashed');
 }
 assert(before&&after);assert(after.IAS>=55&&after.IAS<55.15);if(mode==='accessible')assert(before.IAS>=60&&before.time>after.time);else assert(before.IAS<20&&before.time<after.time);
 rows.push({mode,before,after,neutralFinal:snap(s)});
 }finally{n.dispose()}
}
// Demonstrate that the current actual game solver can build clearance; only
// the Accessible test follows the simple player cue. Full mode deliberately
// uses the existing bounded game test steering/attitude script, not a new
// autopilot or change to manual physics.
for(const mode of ['accessible','full']){
 const s=f.spawn({...opts,mode});s.physicsMode=mode;const n=await createRuntime(s,w,dep);
 let air=null,rotation=false,climb=false,maxGroundCross=0;
 try{
 for(let i=0;i<60*100;i++){
  rotation ||=pilotCueText(s,f.instruments(s)).startsWith('ROTATE GENTLY');
  let pitch=rotation?.35:0,roll=0,rudder=0;
  if(mode==='full'){
   const target=!climb?s.iasKnots>55?.22:s.iasKnots>35?.10:.18:.22;
   pitch=clamp(.09+4.5*(target-s.pitch)-s.fdmPitchRate*.55,-.7,.9);
   const err=wrap(a.heading-s.heading),cross=s.x;
   rudder=clamp(4*(err*2-cross*.018-s.fdmYawRate*.25),-.95,.95);
   roll=-clamp(1.4*(clamp(.6*err-.003*cross,-.15,.15)-s.fdmRoll)-s.fdmRollRate*.35,-.45,.45);
  }
  n.step(s,{...f.environmentCommand(s,env),pitch,roll,rudder,throttleSet:1,brake:0},1/60);
  if(!air){maxGroundCross=Math.max(maxGroundCross,Math.abs(snap(s).cross));if(s.phase==='airborne')air=snap(s)}
  if(s.near>27)climb=true;
  if(s.phase==='crashed'||air&&s.time-air.time>=45)break;
 }
 assert.equal(s.phase,'airborne');assert(air&&a.runwayLength/2-air.along>50);assert(s.near>100);assert.equal(s.warning,'');assert(maxGroundCross<2);assert(!s.stall);
 rows.push({mode,rotation:true,air,remaining:a.runwayLength/2-air.along,final:snap(s),maxGroundCross});
 }finally{n.dispose()}
}
// Existing actual game terrain for first mission, not a fake route level.
const target=campaign.navigationTarget(c,{x:0,z:a.z}),start=performance.now();let routeSamples=0;
const level=routeTerrainLevel(mission.from,target,(x,z)=>{routeSamples++;return w.terrainHeight(x,z)});
const cost=performance.now()-start;
assert.equal(level,2400);assert(routeSamples<=1503);
const departure=routeGuidance({x:0,z:462.5,phase:'parked'},mission,target,{routeLevel:level});
assert.equal(departure.routeLevel,2400);assert.match(departure.text,/Suggested route level 2,400 ft after climb/);
assert(departure.voiceKeys.includes('guide-level'));assert(!departure.voiceKeys.includes('guide-altitude'),'Do not describe direct route as a checkpoint in existing recorded voice');
const landing={...target,x:w.leknes.x+1000,z:w.leknes.z},approachState={...landing,phase:'airborne'};
const axis=afisNavigation(approachState,w.leknes).runway;assert.deepEqual(axis,['029°T','209°T']);
const arrival=routeGuidance(approachState,mission,target,{routeLevel:level,runwayAxis:axis});
assert.equal(arrival.stage,'approach');assert.equal(arrival.routeLevel,null);assert.match(arrival.text,/Runway axis 029°T \/ 209°T/);assert.equal(routeGuidance(approachState,{...mission,id:'harbour-2'},target,{routeLevel:level}),null);
assert(offlineVoicePlan({airport:'leknes',weather:'clear',guidance:arrival}).includes('guide-approach'));
assert.equal(routeTerrainLevel({x:0,z:0},{x:0,z:0},()=>0),null);assert.equal(routeTerrainLevel({x:0,z:0},{x:1000,z:0},()=>NaN),null);
assert.match(landingPracticeCue({wow:true,throttle:.2},false),/Ctrl/);assert.match(landingPracticeCue({wow:true,throttle:0},false),/Hold BRK/);
assert.match(landingPracticeCue({near:4,stall:true,iasKnots:50},false),/W \/ ↑/);assert.match(landingPracticeCue({near:12,roll:.12,iasKnots:75},false),/D \/ →/);
assert.match(landingPracticeCue({near:12,roll:-.12,iasKnots:75},false),/A \/ ←/);assert.match(landingPracticeCue({near:6,roll:0,iasKnots:75},false),/S \/ ↓/);
const proof={rows,route:{level,routeSamples,costMs:cost,departure,arrival},manualLandingPrompts:'single action incl stall priority, roll direction, power, flare and binary brake'};
console.log(JSON.stringify(proof,null,2));console.log('PASS IAS-based cues, actual native takeoff/climb clearance, measured game route and arrival axis, unchanged final mission and recorded voice, actionable landing controls');
