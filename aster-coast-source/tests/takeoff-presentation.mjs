import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {makeFlightRelease} from '../src/adapters/flight-release.js';
import {createAccessibleController} from '../src/core/accessible-command.js';
import {SimulationClock,departurePoseInterpolation} from '../src/core/clock.js';
import {createRuntime} from '../src/fdm/ac07-runtime.js';
import {makeProjection} from '../src/fdm/ac07-bridge.js';
import {JSBSimSdk} from '../public/fdm/sdk/index.js';
import moduleFactory from '../public/fdm/sdk/wasm/jsbsim_wasm.mjs';
import '../public/fdm/proj4.js';
const f=makeFlightRelease();
await f.prepare({manifest:JSON.parse(await readFile('./public/data/full-terrain-manifest.json')),pack:new Blob([await readFile('./public/lofoten10m.fdtpack')]),baseURL:'file:///unused/'});
const world=f.campaignWorld(),hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const manual=s=>({pitch:s.speed>41?.83:0,roll:0,rudder:0,brake:false,throttleSet:1,weather:'clear',surfaceHeight:f.surfaceHeight});
const nativeModule=await moduleFactory({wasmBinary:await readFile('./public/fdm/sdk/wasm/jsbsim_wasm.wasm'),print(){},printErr(){}});
const deps={JSBSimSdk,moduleFactory:async()=>nativeModule,projection:makeProjection(globalThis.proj4),loadFile:name=>readFile('public/fdm/original-ac07/'+name,'utf8'),controlFrame:'core-solver'};
async function run(departure,mode,enable){
 const state=f.spawn({departure,mode:mode==='native'?'accessible':mode,aircraft:'prop'}),controller=createAccessibleController(a=>world.aircraftProfiles[a]);
 let native=null;
 if(mode==='native'){state.physicsMode='accessible';native=await createRuntime(state,world,deps)}
 let departed=false,prior=state.phase,nextDraw=0,frames=[],physical=[];
 const clock=new SimulationClock({state,readCommand:()=>native?{...manual(state),pitch:state.iasKnots>65?.35:0}:manual(state),step:(s,c,d)=>native?native.step(s,c,d):f.step(s,controller(s,c),d),canInterpolate:enable?(p,c)=>departurePoseInterpolation(p,c,world.onRunway,departed):undefined,onStep:s=>{if(prior!=='airborne'&&s.phase==='airborne')departed=true;if(s.phase!=='airborne')departed=false;prior=s.phase;
 physical.push([s.x,s.y,s.z,s.pitch,s.roll,s.speed,s.time,s.phase]);}});
 clock.advance(0);
 for(let i=1;i<144*70;i++){
  const now=i*1000/144+Math.sin(i*1.31)*1.7;clock.advance(now);
  if(now>=nextDraw-1e-6){let p=clock.renderPose();frames.push([now/1000,p.x,p.y,p.z,p.pitch,p.phase,p.time]);nextDraw+=1000/30}
  if(state.phase==='crashed'||state.near>=45)break;
 }
 native?.dispose();
 assert(state.near>=45,departure+' '+mode+' did not take off');
 return {frames,physical,state};
}
// RMS second-difference of velocity projected onto runway direction in the
// final 4 seconds before liftoff: smoothness of pose sampling, not physics.
function measure(run){
 const airborne=run.frames.findIndex(r=>r[5]==='airborne'),v=[];
 for(let i=airborne-120;i<airborne;i++){
  const a=run.frames[i-1],b=run.frames[i],dt=b[0]-a[0];v.push(Math.hypot(b[1]-a[1],b[3]-a[3])/dt);
 }
 return Math.sqrt(v.slice(1).reduce((s,x,i)=>s+(x-v[i])**2,0)/(v.length-1));
}
for(const dep of ['airport','leknes'])for(const mode of ['accessible','full','native']){
 const before=await run(dep,mode,false),after=await run(dep,mode,true);
 assert.equal(hash(before.physical),hash(after.physical),'authoritative trajectory drift');
 assert.equal(before.state.phase,after.state.phase);
 const b=measure(before),a=measure(after);
 assert(a<b*.18,'presentation velocity jitter improvement too small '+[b,a]);
 console.log(JSON.stringify({airport:dep,mode,physicsHash:hash(before.physical),frames:before.frames.length,beforeRms:b,afterRms:a,reduction:1-a/b,finalAGL:after.state.near}));
}
const prev={phase:'takeoff',time:1,x:0,y:10,z:0,speed:40,near:0},cur={...prev,phase:'airborne',time:1+1/60,z:-.65};
assert(departurePoseInterpolation(prev,cur,()=>true,true));
assert(!departurePoseInterpolation(prev,{...cur,phase:'crashed'},()=>true,true));
assert(!departurePoseInterpolation({...prev,phase:'airborne'},{...cur,phase:'landed'},()=>true,true));
assert(!departurePoseInterpolation(prev,{...cur,z:1000},()=>true,true));
assert(!departurePoseInterpolation(prev,cur,()=>false,true));
assert(!departurePoseInterpolation({...prev,phase:'airborne'},{...cur,wow:true},()=>true,true));
assert(!departurePoseInterpolation({...prev,phase:'airborne',wow:true},cur,()=>true,true));
console.log('PASS measured takeoff presentation parity, runway guard, crash and touchdown snap');
