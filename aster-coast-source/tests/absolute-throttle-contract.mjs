import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {makeFlightRelease} from '../src/adapters/flight-release.js';
const load=name=>fs.readFile(new URL('../public/'+name,import.meta.url));
const manifest=JSON.parse(await load('data/full-terrain-manifest.json')),pack=await load('lofoten10m.fdtpack');
const bridge=makeFlightRelease();await bridge.prepare({manifest,pack:new Blob([pack]),baseURL:'file:///unused/'});let cases=0;
for(const aircraft of ['prop','jet','concorde']){
 const s=bridge.spawn({departure:'coast',aircraft,mode:'accessible'}),before=s.throttle;
 for(let i=0;i<60;i++)bridge.step(s,{throttleSet:.8,roll:0,pitch:0},1/60);
 assert(Math.abs(s.throttle-.8)<1e-6,`${aircraft} throttle ${s.throttle}`);
 for(let i=0;i<60;i++)bridge.step(s,{},1/60);assert(Math.abs(s.throttle-.8)<1e-6);
 for(let i=0;i<30;i++)bridge.step(s,{throttleSet:.25},1/60);assert(Math.abs(s.throttle-.25)<1e-6);
 bridge.step(s,{throttleSet:2},1/60);assert(s.throttle<=1&&s.throttle>=0);
 bridge.step(s,{throttleSet:-2},1/60);assert(s.throttle<=1&&s.throttle>=0);
 console.log(JSON.stringify({aircraft,before,absolute:.8,latched:true,clamped:true,spool:s.engineSpool}));cases++;
}
assert.equal(cases,3);
