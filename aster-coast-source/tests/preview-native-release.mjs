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
