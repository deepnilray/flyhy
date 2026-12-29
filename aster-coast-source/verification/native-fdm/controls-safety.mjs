import {f,w,dep,createRuntime} from './native-harness.mjs';import {pilotCommand} from './src/core/pilot-command.js';import {toWorld} from './src/data/world-frame.js';import {writeFile} from 'node:fs/promises';
const D=Math.PI/180,wrap=h=>((h+540)%360)-180,samples=[];
const snap=s=>({t:s.time,xyz:[s.x,s.y,s.z],dist:s.dist,ias:s.iasKnots,gs:s.groundSpeed,pitch:s.pitch/D,roll:s.roll/D,nativeRoll:s.fdmRoll/D,heading:s.trueHeadingDeg,alpha:s.alpha/D,throttle:s.throttle,trim:s.trimNorm,flaps:s.flaps,vertical:s.vertical,phase:s.phase,warning:s.warning,stall:s.stall,el:s.elevatorPos,ail:s.aileronPos,rud:s.rudderPos,controls:[s.controlPitch,s.controlRoll,s.controlRudder]});
async function run(name,mode,script,seconds=3,fixture=null){const s=f.spawn({aircraft:'prop',mode,departure:'coast'});Object.assign(s,{physicsMode:mode},fixture||{});const n=await createRuntime(s,w,dep);const initial=snap(s),rows=[];let warnings={},maxY=0,maxIAS=0;
for(let i=0;i<60*seconds;i++){const t=i/60,cmd=script(t,s);n.step(s,pilotCommand({pitch:0,roll:0,rudder:0,weather:'clear',...cmd}),1/60);if(s.warning)warnings[s.warning]=(warnings[s.warning]||0)+1;maxY=Math.max(maxY,Math.abs(s.y-initial.xyz[1]));maxIAS=Math.max(maxIAS,Math.abs(s.iasKnots-initial.ias));if(i%30===29||s.phase==='crashed')rows.push(snap(s));if(s.phase==='crashed')break}
const final=snap(s);let row={name,mode,initial,final,maxY,maxIAS,warnings,deltas:{pitch:final.pitch-initial.pitch,bank:final.nativeRoll-initial.nativeRoll,heading:wrap(final.heading-initial.heading),alt:final.xyz[1]-initial.xyz[1],ias:final.ias-initial.ias,throttle:final.throttle-initial.throttle,trim:final.trim-initial.trim},rows};samples.push(row);n.dispose();console.log(name,mode,JSON.stringify({...row,rows:undefined}));return row}
for(const mode of ['full','accessible']){
 await run('neutral-40s',mode,()=>({}),40);
 for(const [name,cmd] of [['pull',{pitch:.35}],['push',{pitch:-.35}],['right',{roll:.35}],['left',{roll:-.35}],['right-rudder',{rudder:.35}],['left-rudder',{rudder:-.35}],['trim-up',{trim:1}],['trim-down',{trim:-1}]])await run(name,mode,()=>cmd,2);
 await run('power-nudges',mode,t=>t===0?{throttleSet:0}:t===1||t===2?{powerNudge:.05}:{},3);
 await run('maritime-neutral',mode,(_,s)=>f.environmentCommand(s,{weather:'maritime'}),30);
}
for(const pull of [.3,.45,.6,.8]){
 let onset=null,recovered=null;
 const row=await run('stall-recovery-'+pull,'full',(t,s)=>{if(!onset&&s.stall)onset={t,ias:s.iasKnots,y:s.y,alpha:s.alpha};if(onset&&!recovered&&!s.stall&&s.iasKnots>75&&s.alpha<12*D)recovered={t,ias:s.iasKnots,y:s.y,alpha:s.alpha};if(!onset)return{pitch:pull,throttleSet:0};if(s.alpha>8*D||s.iasKnots<75)return{pitch:-.22,throttleSet:1};const pt=Math.atan2(-s.vertical,45)+.06;return{pitch:Math.max(-.4,Math.min(.4,.07+2.2*(pt-s.pitch)-.55*s.fdmPitchRate)),throttleSet:1}},32);row.onset=onset;row.recovered=recovered;
}
// Source-authentic measured terrain ridge. No fake terrain or collision callback.
const x=-2000,z=-1000,y=80;await run('actual-measured-ridge','full',()=>({}),30,{x,z,y,heading:Math.PI*1.5,phase:'airborne',departed:true});
// Initialize 100m inside projected measured domain, heading east in geographic frame.
const e=toWorld(497900,7565000);await run('measured-domain-edge','full',()=>({}),10,{...e,y:1200,heading:Math.PI/2-.223133453,phase:'airborne',departed:true});
await writeFile('controls-safety.json',JSON.stringify({terrain:f.terrainInfo(),samples},null,2))
