import {f,w,dep,createRuntime} from './native-harness.mjs';
import {createAccessibleController} from '../../src/core/accessible-command.js';
import {pilotCommand} from '../../src/core/pilot-command.js';
import {writeFile} from 'node:fs/promises';
const R=180/Math.PI,delta=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b))*R;
const all=[];
for(const departure of ['airport','leknes'])for(const model of ['custom','native'])for(const mode of ['accessible','full'])for(const weather of ['clear','maritime']){
 const s=f.spawn({aircraft:'prop',mode,departure});
 s.physicsMode=mode;
 const n=model==='native'?await createRuntime(s,w,dep):null;
 const assist=createAccessibleController(a=>w.aircraftProfiles[a]);
 const start={x:s.x,z:s.z,heading:s.heading,trueHeadingDeg:s.trueHeadingDeg,ground:w.terrainHeight(s.x,s.z),y:s.y,pitch:s.pitch*R};
 const a=departure==='airport'?w.helle:w.leknes,cos=Math.cos(a.heading),sin=Math.sin(a.heading);
 const snap=()=>({t:s.time,phase:s.phase,cross:(s.x-a.x)*cos+(s.z-a.z)*sin,along:-(s.x-a.x)*sin+(s.z-a.z)*cos,heading:delta(s.heading,start.heading),track:delta(s.track??s.heading,start.heading),ias:model==='native'?s.iasKnots:f.instruments(s).iasKnots,gs:s.groundSpeed??s.speed,pitch:s.pitch*R,bank:s.roll*R,throttle:s.throttle,warning:s.warning??'',rudder:s.controlRudder??null});
 let air=null,rows=[],maxGround=0,prior=0;
 for(let k=0;k<60*55;k++){
  const ias=model==='native'?s.iasKnots:f.instruments(s).iasKnots;
  const cmd=pilotCommand({pitch:ias>=55?.35:0,roll:0,rudder:0,throttleSet:1,brake:0});
  // This is deliberately the same input script, not an aircraft-specific
  // autopilot. Match actual app runtime paths and weather dispatch.
  const raw={...f.environmentCommand(s,{weather}),...(n?cmd:assist(s,cmd)),surfaceHeight:f.surfaceHeight};
  if(n)n.step(s,raw,1/60);else f.step(s,raw,1/60);
  const row=snap();
  if(!air&&s.phase!=='airborne')maxGround=Math.max(maxGround,Math.abs(row.cross));
  if(!air&&s.phase==='airborne')air=row;
  if(k%300===0||s.phase==='crashed')rows.push(row);
  if(s.phase==='crashed'||air&&s.time-air.t>=18)break;
 }
 const result={departure,model,mode,weather,start,air,maxGround,final:snap(),trace:rows};all.push(result);n?.dispose();
 console.log(JSON.stringify({...result,trace:undefined}));
}
await writeFile(new URL('./airport-backend-control-matrix-result.json',import.meta.url),JSON.stringify(all,null,2)+'\n');
