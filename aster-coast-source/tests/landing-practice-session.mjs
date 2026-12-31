import assert from 'node:assert/strict';
import {createSession} from '../src/core/session.js';
import {createLandingPracticeAssist} from '../src/core/landing-practice-assist.js';
import {f,w,dep,createRuntime} from '../verification/native-fdm/native-harness.mjs';
let now=0,id=0,queue=new Map(),manual={},disposed=0,observed=0;const runtimes=new WeakMap();
Object.defineProperty(globalThis,'performance',{configurable:true,value:{now:()=>now}});
globalThis.document=new EventTarget();document.hidden=false;document.hasFocus=()=>true;
globalThis.window=new EventTarget();globalThis.requestAnimationFrame=fn=>{queue.set(++id,fn);return id};globalThis.cancelAnimationFrame=i=>queue.delete(i);
const a=f.airfields[1],sn=Math.sin(a.heading),cs=Math.cos(a.heading);
async function spawn(){const s=f.spawn({aircraft:'prop',mode:'full',departure:a.id});Object.assign(s,{x:a.x-1000*sn,z:a.z+1000*cs,y:f.surfaceHeight(a.x-300*sn,a.z+300*cs)+1.3+700*Math.tan(Math.PI/60),heading:a.heading,phase:'airborne',approachStart:true});runtimes.set(s,await createRuntime(s,w,dep));return s}
const flight={campaignWorld:()=>w,step(s,c,dt){runtimes.get(s).step(s,c,dt)},environmentCommand:(s,e)=>f.environmentCommand(s,e),instruments:s=>f.instruments(s),terrainInfo:()=>({}),disposeState(s){const n=runtimes.get(s);if(n){n.dispose();runtimes.delete(s);disposed++}}};
const ap=createLandingPracticeAssist(f),first=await spawn(),s=createSession({flight,view:{draw(){},info(){},dispose(){},surfaceHeight:f.surfaceHeight,obstacleTop:()=>-Infinity},input:{read:()=>manual,releaseAll(){manual={}},dispose(){}},hud:{update(){},setRunning(){}},initialState:first,flightAssist:ap,onStep(){observed++}});
function frame(dt=1000/60){now+=dt;const pending=[...queue.values()];queue.clear();pending.forEach(fn=>fn(now))}
s.start();assert.equal(s.flightAssistStatus().allowed,false);assert.equal(s.toggleFlightAssist(),false);s.setFreeFlightAssistAllowed(true);assert.equal(s.toggleFlightAssist(),true);assert(s.flightAssistStatus().enabled);
manual={pitch:.5};frame();assert(!s.flightAssistStatus().enabled);assert(s.flightAssistStatus().used);assert.equal(s.toggleFlightAssist(),false);
s.togglePause();const frozen=s.snapshot().state;frame(200);assert.deepEqual(s.snapshot().state,frozen);s.togglePause();assert(!s.flightAssistStatus().enabled);
const second=await spawn();assert(s.reset(second));assert.equal(disposed,1);assert.equal(s.flightAssistStatus().allowed,false);assert.equal(s.toggleFlightAssist(),false);s.setFreeFlightAssistAllowed(true);assert(s.toggleFlightAssist());
for(let i=0;i<60*100;i++){frame();if(second.phase==='crashed'||second.phase==='landed'&&second.groundSpeed<.2)break}
assert.equal(second.phase,'landed');assert(second.groundSpeed<.2);assert.equal(second.landingSample.runway,'leknes');assert(second.time<40);assert(observed>0);
s.stop();assert.equal(disposed,2);assert.equal(s.flightAssistStatus().enabled,false);assert.equal(s.flightAssistStatus().allowed,false);s.dispose();
console.log(JSON.stringify({pass:true,manualCancelSameTick:true,resetDefaultDenied:true,pausedNoAdvance:true,final:{time:second.time,phase:second.phase,groundSpeed:second.groundSpeed,runway:second.landingSample.runway}}));
