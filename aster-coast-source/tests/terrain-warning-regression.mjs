import assert from 'node:assert/strict';import {makeFlightRelease} from '../src/adapters/flight-release.js';import {readFile,writeFile} from 'node:fs/promises';import {createAccessibleController} from '../src/core/accessible-command.js';
const f=makeFlightRelease();await f.prepare({manifest:JSON.parse(await readFile('./public/data/full-terrain-manifest.json')),pack:new Blob([await readFile('./public/lofoten10m.fdtpack')]),baseURL:'file:///unused/'});
const A=f.airfields[1],hdg=(262-12.47)*Math.PI/180,v=116/1.943844,hy=667/3.28084,vs=19/196.8504,dir=[Math.sin(hdg),-Math.cos(hdg)];let count=0,risk=0,maxSolid=-Infinity,locations=[];
for(let range=44550;range<=44650;range+=10)for(let a=0;a<2*Math.PI;a+=.0005){
 let x=A.x+range*Math.sin(a),z=A.z+range*Math.cos(a);
 if(Math.hypot(x,z)>2500)continue;
 const g=f.surfaceHeight(x,z);if(g>=hy)continue;
 let samples=[1.5,3,4.5,6].map(t=>f.surfaceHeight(x+dir[0]*v*t,z+dir[1]*v*t));count++;
 maxSolid=Math.max(maxSolid,g,...samples);
 if(samples.some((h,i)=>h>hy+vs*(i+1)*1.5-35))risk++;
 if(Math.hypot(x,z)>800&&g<3&&samples.every(h=>h<3))locations.push([x,z]);
}
assert(count>0&&risk===0);assert(locations.length);
const [x,z]=locations[Math.floor(locations.length/2)], control=createAccessibleController(a=>f.campaignWorld().aircraftProfiles[a]);
function trial(name,extra={},addedSurface){
 const s=f.spawn({departure:'coast',mode:'accessible',aircraft:'prop'});
 const profile=f.campaignWorld().aircraftProfiles.prop,density=Math.min(1.12,Math.exp(-(hy-445)/8700)),liftQ=density*(v/profile.stall)**2*.46/1.44,trimAlpha=Math.max(-.135,Math.min(.16,(.46/Math.max(.33,liftQ)-.46)/3.2));
 Object.assign(s,{x,z,y:hy,speed:v,heading:hdg,roll:0,pitch:trimAlpha+Math.asin(vs/v),gamma:Math.asin(vs/v),vertical:vs,phase:'airborne',departed:true,throttle:.45,...extra});
 const sample=(xx,zz)=>Math.max(f.surfaceHeight(xx,zz),addedSurface?.(xx,zz)??-Infinity);
 for(let n=0;n<6;n++)f.step(s,{...control(s,{pitch:0,roll:0,throttleSet:s.throttle}),surfaceHeight:sample},1/60);
 return {name,warning:s.warning,forwardRisk:s.forwardRisk,near:s.near,vertical:s.vertical,phase:s.phase}
}
const open=trial('Measured water, user TAS/HDG/ALT/FPM'),conflict=trial('Synthetic ridge 180m ahead at 190m',{},(xx,zz)=>{let ahead=(xx-x)*dir[0]+(zz-z)*dir[1];return ahead>60&&ahead<220?190:-Infinity}),descent=trial('Synthetic steep descent over same measured water',{gamma:-.68,pitch:-.49,vertical:v*Math.sin(-.68)});
assert.equal(open.warning,'');assert.equal(open.forwardRisk,false);assert.equal(conflict.forwardRisk,true);assert.equal(conflict.warning,'TERRAIN AHEAD');assert(descent.forwardRisk===true||descent.warning.includes('STALL'));
let result={screenshotPose:{count,maxSolid,risk,distanceRoundedKm:44.6,heading:262,tasKnots:116,altFt:667,vsFpm:19},open,conflict,descent,limitation:'Candidate measured-ground locations, not the exact player position; synthetic ridge/descent fixtures explicitly separate.'};console.log(JSON.stringify(result,null,2));await writeFile('verification/warning-regression.json',JSON.stringify(result,null,2));
