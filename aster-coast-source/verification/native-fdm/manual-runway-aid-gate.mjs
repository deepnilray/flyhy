import assert from 'node:assert/strict';
import {f,w,dep,createRuntime} from './native-harness.mjs';
import {makeManualRunwayAid} from '../../src/fdm/manual-runway-aid.js';
import {createManualInceptors} from '../../src/core/manual-flight-input.js';
import {pilotCommand} from '../../src/core/pilot-command.js';
import {writeFile} from 'node:fs/promises';
const D=Math.PI/180,cl=(x,a,b)=>Math.max(a,Math.min(b,x)),wrap=x=>Math.atan2(Math.sin(x),Math.cos(x)),a=w.helle;
const aid=makeManualRunwayAid(w),base={x:a.x,z:a.z,heading:a.heading+.03,phase:'takeoff',departed:false,groundSpeed:20,vx:1,vz:-20,fdmYawRate:.02};
let command={pitch:.34,roll:.22,rudder:0,throttleSet:.7,trim:.1,brake:0};
const actual=aid(base,command);assert(actual.active);assert.deepEqual({...actual.command,rudder:0},command);
for(const override of [{...command,rudder:.03},{...command,rudder:-.03},{...command,brake:.5}]){
 const r=aid(base,override);assert.equal(r.active,false);assert.deepEqual(r.command,override);
}
for(const phase of ['airborne','landed','takeoff']){
 const r=aid({...base,phase,departed:true},command);assert.equal(r.active,false);assert.deepEqual(r.command,command);
}
const all=[];
for(const departure of ['airport','leknes'])for(const weather of ['clear','maritime']){
 const s=f.spawn({aircraft:'prop',departure,mode:'full'});s.physicsMode='full';s.controllerProfile='manual-fg';s.manualRunwayAid=true;
 const n=await createRuntime(s,w,dep),c=createManualInceptors(),airport=departure==='airport'?w.helle:w.leknes,h=s.heading,co=Math.cos(airport.heading),sn=Math.sin(airport.heading),cross=()=> (s.x-airport.x)*co+(s.z-airport.z)*sn;
 let air=null,maxGround=0,aidTicks=0,postAid=0;
 for(let k=0;k<60*70;k++){
  // Explicit external QA pilot rides the available ground steering aid;
  // pitch and roll remain pilot commanded and never provided by the aid.
  const err=wrap(h-s.heading),x=cross(), speed=s.iasKnots;
  let pitch=cl(.09+4.5*((speed>55?.22:speed>35?.10:.18)-s.pitch)-s.fdmPitchRate*.55,-.7,.9),roll=cl(1.4*(cl(.6*err-.003*x,-.15,.15)-s.fdmRoll)-s.fdmRollRate*.35,-.45,.45);
  let rudder=air?cl(.04-.45*s.beta-.3*s.fdmYawRate,-.4,.4):0;
  if(air&&s.near>27){const alpha=cl((2*1450*9.80665/(1.225*Math.max(27,s.ias)**2*17.5)-.24)/4.85,.03,.19),target=cl(alpha+Math.atan2(2.25,Math.max(20,s.groundSpeed)),.08,.22);pitch=cl(.09+4.5*(target-s.pitch)-.55*s.fdmPitchRate,-.55,.8);roll=cl(1.6*(cl(err*.75,-.22,.22)-s.fdmRoll)-.4*s.fdmRollRate,-.5,.5);}
  const input=c.sample({held:new Set(),analog:{pitch,roll,rudder},throttleSet:1});
  n.step(s,{...pilotCommand(input),...f.environmentCommand(s,{weather})},1/60);
  if(s.runwayAssistActive)aidTicks++;
  if(!air){maxGround=Math.max(maxGround,Math.abs(cross()));if(s.phase==='airborne')air={t:s.time,cross:cross(),ias:s.iasKnots,agl:s.near}}
  if(air&&s.runwayAssistActive)postAid++;
  if(s.phase==='crashed'||air&&s.time-air.t>=18)break;
 }
 const row={departure,weather,air,maxGround,aidTicks,postAid,final:{phase:s.phase,t:s.time,cross:cross(),agl:s.near,ias:s.iasKnots,warning:s.warning}};all.push(row);n.dispose();console.log(JSON.stringify(row));assert(air);assert(aidTicks>0);assert.equal(postAid,0);assert.equal(row.final.phase,'airborne');
}
await writeFile(new URL('./manual-runway-aid-gate-result.json',import.meta.url),JSON.stringify(all,null,2)+'\n');console.log('PASS ground-only explicit aid, all 4 takeoffs, no airborne steering, direct pedal and brake override');
