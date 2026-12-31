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
for(const departure of ['airport','leknes'])for(const weather of ['clear','overcast','storm']){
 const s=await f.spawnAc07({aircraft:'prop',fdm:'jsbsim',mode:'accessible',departure});
 let liftoff=null;
 for(let i=0;i<45*60;i++){
  const pitch=liftoff?0:s.iasKnots>60?.6:0;
  f.step(s,{weather,throttleSet:1,brake:false,pitch,roll:0,rudder:0},1/60);
  if(s.phase==='airborne'&&!liftoff)liftoff=[i/60,s.iasKnots];
  if(s.phase==='crashed'||s.near>80)break
 }
 assert(liftoff,departure+" "+weather);assert.equal(s.phase,"airborne");assert(s.near>30);assert.equal(s.crashes,0);
 console.log(JSON.stringify({departure,weather,phase:s.phase,liftoff,speed:s.iasKnots,x:s.x,z:s.z,near:s.near,reason:s.warning}));f.disposeState(s);
}
