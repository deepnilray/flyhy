import assert from 'node:assert/strict';
import {f,w,dep,createRuntime,campaign} from '../verification/native-fdm/native-harness.mjs';
import {pilotCommand} from '../src/core/pilot-command.js';
import {writeFile} from 'node:fs/promises';
const baseline=process.env.INTRO_BASELINE==='1',output=process.env.INTRO_RESULT;
const opts=campaign.startSortie(campaign.newCampaign(),{aircraft:'prop'}),a=w.helle,h=a.heading,D=180/Math.PI;
assert.equal(opts.missionId,'letters-1');assert.equal(opts.departure,'airport');assert.equal(opts.weather,'maritime');
const wrap=x=>Math.atan2(Math.sin(x),Math.cos(x));
const rows=[];
async function run(mode,env,{scenario='neutral',seconds=30}={}){
 const s=f.spawn({...opts,mode});s.physicsMode=mode;
 const native=await createRuntime(s,w,dep);let maxCross=0,maxHeading=0,maxRudder=0,maxManual=0,air=null,low=null,windStart=null,windEnd=null,trace=[],postRelease=null;
 const snap=()=>({time:s.time,phase:s.phase,crossTrack:(s.x-a.x)*Math.cos(h)+(s.z-a.z)*Math.sin(h),along:(s.x-a.x)*Math.sin(h)-(s.z-a.z)*Math.cos(h),headingError:wrap(s.heading-h)*D,groundSpeed:s.groundSpeed,IAS:s.iasKnots,controlRudder:s.controlRudder,controlRoll:s.controlRoll,controlPitch:s.controlPitch,rudderPosition:s.rudderPos,yawRate:s.fdmYawRate,appliedWind:windEnd,throttle:s.throttle});
 try{
 for(let i=0;i<60*seconds;i++){
  const rudder=scenario==='manual'&&i>=120&&i<138?.15:0,pitch=scenario==='rotate'&&s.iasKnots>=55?(mode==='accessible'?.35:.75):0;
  const ec=f.environmentCommand(s,env);if(!windStart)windStart=ec.wind;windEnd=ec.wind;
  native.step(s,{...ec,...pilotCommand({pitch,roll:0,rudder,...(scenario==='keyboard'?{throttle:1}:{throttleSet:1}),brake:0}),surfaceHeight:f.surfaceHeight},1/60);
  const q=snap();
  if(!air&&s.phase!=='airborne'){maxCross=Math.max(maxCross,Math.abs(q.crossTrack));maxHeading=Math.max(maxHeading,Math.abs(q.headingError));maxRudder=Math.max(maxRudder,Math.abs(q.controlRudder))}
  if(rudder)maxManual=Math.max(maxManual,s.controlRudder);
  if(i===159)postRelease=q;
  if(i===299)low=q;
  if(!air&&s.phase==='airborne')air=q;
  if((i+1)%300===0||s.phase==='crashed'||(air&&air.time===q.time))trace.push(q);
  if(s.phase==='crashed'||(scenario==='rotate'&&air&&s.time-air.time>2))break;
 }
 const result={mode,scenario,env,windStart,windEnd,maxCross,maxHeading,maxRudder,maxManual,postRelease,low,air,final:snap(),trace};
 rows.push(result);console.log(JSON.stringify({...result,trace:undefined,postRelease:result.postRelease&&{controlRudder:result.postRelease.controlRudder,phase:result.postRelease.phase},low:result.low&&{cross:result.low.crossTrack,heading:result.low.headingError,gs:result.low.groundSpeed}}));return result;
 }finally{native.dispose()}
}
const env={missionId:opts.missionId,weather:opts.weather,light:opts.light};
for(const mode of ['accessible','full']){
 const r=await run(mode,env);
 if(!baseline){assert.notEqual(r.final.phase,'crashed');assert.equal(r.final.phase,'takeoff','throttle-only must not trigger automatic rotation');assert(r.final.time>=29.99);assert(r.maxCross<.5,mode+' cross track');assert(r.maxHeading<1,mode+' heading');assert(r.low&&Math.abs(r.low.crossTrack)<.1);assert(r.windStart.x<.5);assert(r.final.throttle===1);}
 const keyboard=await run(mode,env,{scenario:'keyboard'});
 if(!baseline){assert.equal(keyboard.final.phase,'takeoff');assert(keyboard.maxCross<.5);assert(keyboard.maxHeading<1);assert.equal(keyboard.final.throttle,1);}
 const m=await run(mode,env,{scenario:'manual',seconds:3});
 if(!baseline){assert(m.maxManual>=.1499,mode+' manual rudder reaches exact request');if(mode==='full')assert(Math.abs(m.postRelease.controlRudder)<.001,'Full pilot once-steered control stays direct after manual release');}
 const t=await run(mode,env,{scenario:'rotate',seconds:35});
 if(!baseline&&mode==='accessible'){assert(t.air,'intentional accessible rotation remains possible');assert.notEqual(t.final.phase,'crashed');}
}
if(!baseline){
 const s={x:a.x,z:a.z,y:a.height,time:0,phase:'parked',aircraft:'prop',departed:false};
 const raw=f.environmentCommand(s,{weather:'maritime'}),later=f.environmentCommand(s,{weather:'maritime',missionId:'clinic-1'}),intro=f.environmentCommand(s,env);
 assert.deepEqual(later,raw,'later mission wind/command unchanged');assert(!raw.introGroundSteering);assert(intro.introGroundSteering);assert(Math.abs(intro.wind.x-.05*raw.wind.x)<1e-8);assert.equal(intro.wind.z,raw.wind.z);assert.equal(intro.wind.y,raw.wind.y);
 assert.deepEqual(f.environmentCommand({...s,y:a.height+300},env).wind,f.environmentCommand({...s,y:a.height+300},{weather:'maritime'}).wind);
 const far={...s,x:a.x+4200};
 assert.deepEqual(f.environmentCommand(far,env).wind,f.environmentCommand(far,{weather:'maritime'}).wind);
 assert(!f.environmentCommand({...s,departed:true,phase:'airborne'},env).introGroundSteering);
 assert.equal(f.maritimeWeather(s,env).wind.x,intro.wind.x,'radio and flight wind share the actual mission-local model');
 const mid={...s,y:a.height+187.5};const v=f.environmentCommand(mid,env).wind;assert(v.x>intro.wind.x&&v.x<raw.wind.x);
 console.log('PASS mission-one introductory departure wind, neutral throttle ground path, immediate manual authority, weather fade, later/free-flight parity, airport information wind and no automatic rotation');
}
if(output)await writeFile(output,JSON.stringify(rows,null,2)+'\n');
