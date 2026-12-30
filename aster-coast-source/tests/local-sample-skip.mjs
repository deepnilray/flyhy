import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const s=readFileSync(new URL('../source-v19/atmosphere.js',import.meta.url),'utf8');
assert(s.includes("if(gate==0.)return vec3(0.);"));assert(s.includes("if(gate==0.)return 0.;"));assert(s.includes("uGeoWater>.5?vec3(0.):localTerrainAt(p)"));assert(s.includes("get('localSampleSkip')!=='off'"));
// Every source consumer is gated. Keep this test conservative if new shader
// callers are introduced rather than silently accepting an ungated use.
const calls=[...s.matchAll(/localTerrainAt\(/g)];assert.equal(calls.length,8);assert(s.includes('dem.z*smoothstep'));assert.equal([...s.matchAll(/land.z\*\(1.-smoothstep/g)].length,2);assert.equal([...s.matchAll(/mix\(0.,max\(0.,land.x\),land.z\)/g)].length,2);assert(s.includes('terrain.z*(1.-smoothstep'));assert(s.includes('(1.-smoothstep(5.,75.,terrain.y))*terrain.z'));
// Unorm byte atlas yields only finite heights/depths. At gate=0 every consumer
// contributes precisely zero, regardless of far-edge clamped texel contents.
const smooth=(a,b,x)=>{const d=Math.max(0,Math.min(1,(x-a)/(b-a)));return d*d*(3-2*d);};const uses=(land,p,y,t)=>[land[2]*smooth(-50-t*.006,32+t*.012,land[0]-y)*smooth(y+5,y+45,land[0]),land[2]*(1-smooth(-75,42,p-land[0])),Math.max(0,land[0])*land[2],(1-smooth(5,75,land[1]))*land[2],land[2]*(1-smooth(3,14,land[1]))];let checks=0;
for(let r=0;r<256;r++)for(let g=0;g<256;g+=17)for(const y of [-180,0,200,3000]){const land=[r/255*3000-180,g/255*180,0];assert.deepEqual(uses(land,120,y,440),uses([0,0,0],120,y,440));checks++;}
console.log(JSON.stringify({gatedCallsites:calls.length-2,checks,zeroContributionExact:true,scope:'CPU source/numeric contract; shader compilation and actual framebuffer verification required'}));
