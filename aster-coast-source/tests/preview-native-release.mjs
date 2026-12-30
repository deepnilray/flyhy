import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {makeFlightRelease} from '../src/adapters/flight-release.js';
const baseURL=new URL('../public/',import.meta.url).href;
// File-backed HTTP equivalent for the exact published runtime; no WebGL needed.
Object.defineProperty(globalThis,'document',{value:{baseURI:baseURL},configurable:true});
const original=globalThis.fetch;
globalThis.fetch=async (input,options)=>{const url=new URL(typeof input==='string'?input:input.href??input.url);return url.protocol==='file:'?new Response(await fs.readFile(url)):original(input,options)};
const f=makeFlightRelease();
const manifest=JSON.parse(await fs.readFile(new URL('data/full-terrain-manifest.json',baseURL),'utf8'));
const pack=await fs.readFile(new URL('lofoten10m.fdtpack',baseURL));
await f.prepare({manifest,pack:new Blob([pack]),baseURL});
for(const departure of ['airport','leknes','coast','approach-helle','approach-leknes'])for(const mode of ['accessible','full']){
 const opts={aircraft:'prop',fdm:'jsbsim',departure,mode};
 const preview=await f.spawnAc07(opts);const state=structuredClone(preview),instruments=f.instruments(preview);
 const atStart=f.runtimeInfo();assert.equal(atStart.nativeLive,1);
 f.disposeState(preview);assert.deepEqual(preview,state);assert.deepEqual(f.instruments(preview),instruments);assert.equal(f.runtimeInfo().nativeLive,0);
 f.disposeState(preview);assert.equal(f.runtimeInfo().nativeDisposed,atStart.nativeDisposed+1);
 assert.throws(()=>f.step(preview,{},1/60),/no live runtime/);
 const launch=await f.spawnAc07(opts);assert.equal(f.runtimeInfo().nativeLive,1);assert.deepEqual(launch,state);assert.deepEqual(f.instruments(launch),instruments);
 f.step(launch,{weather:'clear',throttleSet:.1},1/60);assert(launch.time>state.time,'native runtime must advance');f.disposeState(launch);assert.equal(f.runtimeInfo().nativeLive,0);
 console.log('PASS '+departure+'/'+mode+' exact frozen native pose, instrument parity, fresh live step; '+JSON.stringify(f.runtimeInfo()));
}

// Full session ownership at actual native runtime: pause retains the owner,
// stop/restart and renderer fatal error release it exactly once.
const {createSession}=await import('../src/core/session.js');
const listeners=()=>({addEventListener(){},removeEventListener(){}});
let now=0,queue=new Map(),id=0;
Object.defineProperty(globalThis,'performance',{configurable:true,value:{now:()=>now}});
Object.assign(globalThis.document,listeners(),{hidden:false});globalThis.window=listeners();
globalThis.requestAnimationFrame=fn=>{queue.set(++id,fn);return id};globalThis.cancelAnimationFrame=i=>queue.delete(i);
const opts={aircraft:'prop',fdm:'jsbsim',departure:'airport',mode:'full'};
const frozen=await f.spawnAc07(opts);f.disposeState(frozen);
const session=createSession({flight:f,initialState:frozen,input:{read:()=>({}),releaseAll(){},dispose(){}},view:{draw(){},info(){},dispose(){}},hud:{update(){},setRunning(){}}});
const frame=ms=>{now=ms;const work=[...queue.values()];queue.clear();assert.equal(work.length,1);work[0](ms)};
let launched=await f.spawnAc07(opts);assert(session.reset(launched));session.start();frame(17);frame(34);
assert(launched.time>0);session.togglePause();const paused=structuredClone(launched);frame(80);assert.deepEqual(launched,paused);assert.equal(f.runtimeInfo().nativeLive,1);
session.togglePause();frame(97);frame(114);assert(launched.time>paused.time);
const state=structuredClone(launched),hud=f.instruments(launched);session.stop();assert.equal(f.runtimeInfo().nativeLive,0);assert.deepEqual(launched,state);assert.deepEqual(f.instruments(launched),hud);frame(130);assert.deepEqual(launched,state);assert(session.suspendPresentation(true));
const before=f.runtimeInfo();session.stop();assert.deepEqual(f.runtimeInfo(),before);
let next=await f.spawnAc07(opts);assert(session.suspendPresentation(false));assert(session.reset(next));session.start();frame(147);frame(164);assert(next.time>0);assert.equal(f.runtimeInfo().nativeLive,1);
session.abort(Error('simulated renderer failure'));assert.equal(f.runtimeInfo().nativeLive,0);assert.equal(session.snapshot().failed,true);
session.dispose();assert.equal(f.runtimeInfo().nativeCreated,f.runtimeInfo().nativeDisposed);
console.log('PASS actual native session pause/resume retains owner; stop/menu release exact; fresh reset advances; fatal cleanup idempotent');
