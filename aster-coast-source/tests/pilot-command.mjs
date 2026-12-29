import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {makeFlightRelease} from '../src/adapters/flight-release.js';
import {pilotCommand} from '../src/core/pilot-command.js';
const manifest=JSON.parse(await fs.readFile(new URL('../public/data/full-terrain-manifest.json',import.meta.url)));
const pack=await fs.readFile(new URL('../public/lofoten10m.fdtpack',import.meta.url));
const f=makeFlightRelease();await f.prepare({manifest,pack:new Blob([pack]),baseURL:'file:///unused/'});
const angle=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
for(const mode of ['accessible','full'])for(const aircraft of ['jet','prop'])for(const side of [-1,1]){
 const state=f.spawn({departure:'coast',mode,aircraft});state.y=2000;state.pitch=.02;state.gamma=0;state.roll=0;
 const h=state.heading;for(let i=0;i<150;i++)f.step(state,{...pilotCommand({roll:side*.45}),surfaceHeight:f.surfaceHeight},1/60);
 assert(side*state.roll<0,JSON.stringify({mode,aircraft,side,roll:state.roll}));assert(side*angle(state.heading,h)>0,JSON.stringify({mode,aircraft,side,heading:angle(state.heading,h)}));
 assert.equal(state.phase,'airborne');console.log('PASS',mode,aircraft,side,Math.round(state.roll*180/Math.PI),Math.round(angle(state.heading,h)*180/Math.PI))
 const ground=f.spawn({departure:'airport',mode,aircraft});const g0=ground.heading;
 for(let i=0;i<120;i++)f.step(ground,{...pilotCommand({roll:side*.7,rudder:mode==='full'?side*.7:0,throttle:.3}),surfaceHeight:f.surfaceHeight},1/60);
 assert(side*angle(ground.heading,g0)>0,JSON.stringify({mode,aircraft,side,heading:angle(ground.heading,g0)}));
}
