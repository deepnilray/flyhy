import assert from 'node:assert/strict';
import * as m from './chunk-Z7LI7W3I.js';
const {a:units,b:mtr,N:spawn,P:step,r:position,q:local,D:elevation}=m
const clamp=(a,l=-1,h=1)=>Math.max(l,Math.min(h,a));
for (let field of [m.x,m.p]) for(let mode of ['accessible','full'])for(let type of ['jet','prop'])for(let wind of [0,-5,5])for(const dir of [1,-1]){
 const r=spawn(field.id,type,mode), v=type==='jet'?57:39, hd=field.heading+(dir===1?0:Math.PI), sink=-v*Math.tan(3*Math.PI/180), distance=100, start=dir*(field.threshold+units(distance)), touchdown=dir*(field.threshold-units(60)), pitch=(type==='jet'?.08:.13);
 Object.assign(r,position(field,0,start),{phase:'airborne',departed:true,heading:hd-Math.asin(wind/v),pitch,speed:v,tas:v,groundSpeed:v,vx:Math.sin(hd)*v,vz:-Math.cos(hd)*v,vy:sink,vertical:sink,gamma:Math.atan2(sink,v),throttle:.3,engineSpool:.3});
 const end=position(field,0,touchdown);r.y=elevation(end.x,end.z)+units(1.7+Math.tan(3*Math.PI/180)*(distance+60))
 let warnings=0, samples=[];
 for(let i=0;i<60*15&&r.phase==='airborne';i++){
   let dz=mtr(dir*(local(field,r.x,r.z).z-touchdown)), alt=mtr(r.y-elevation(end.x,end.z))-1.7, gamma=r.gamma??Math.atan2(r.vy,r.speed), vs=r.vertical??r.vy, flare=Math.max(0,Math.min(1,(8-alt)/8)), desiredSink=-Math.max(1.5,Math.min(3,(r.speed||v)*Math.tan(3*Math.PI/180)))*(1-.25*flare)+clamp((Math.max(0,dz)*.0524-alt)*.1,-1,1);
   let desiredPitch=clamp(pitch+(desiredSink-vs)*.05,-.10,.27);
   let cmd=clamp((desiredPitch-r.pitch)*4);
   let thr=clamp(.25+(v-r.speed)*.06,0,1);
   step(r,{pitch:cmd,throttleSet:thr,wind:{x:Math.cos(hd)*wind,y:0,z:Math.sin(hd)*wind}},1/60);
   if(r.warning.includes('PULL UP')||r.warning.includes('TERRAIN'))warnings++;
   if(i%120===0)samples.push([Math.round(dz),Math.round(alt),r.speed.toFixed(1),r.vertical.toFixed(1),r.pitch.toFixed(2),r.warning]);
 } assert.equal(warnings,0,[field.id,mode,type,wind,dir,r.phase,r.warning]);assert.equal(r.landings,1,[field.id,mode,type,wind,dir,r.phase]);assert.notEqual(r.phase,'crashed'); console.log(field.id,mode,type,wind,dir,r.phase,'t',r.time.toFixed(2),'warnings',warnings,'land',r.landingSample?.sinkRate?.toFixed(2),JSON.stringify(samples))
}
// Unsafe approaches must still warn or crash, including unsafe conditions over pavement.
for(const field of [m.x,m.p])for(const mode of ['accessible','full'])for(const type of ['jet','prop']){
 const v=type==='jet'?57:39, hd=field.heading;
 const start=field.runwayLength/2+units(40);
 for(const fault of ['off-axis','wrong-heading','steep-sink','undershoot','bank','terrain','obstacle',...(mode==='full'?['gear-up']:[])]){
  const r=spawn(field.id,type,mode);
  const x=fault==='off-axis'?units(30):0;
  const angle=fault==='wrong-heading'?.6:0;
  const h=hd+angle;
  const sink=fault==='steep-sink'?-10:-v*Math.tan(3*Math.PI/180);
  Object.assign(r,position(field,x,start),{phase:'airborne',departed:true,heading:h,pitch:type==='jet'?.08:.13,roll:fault==='bank'?.4:0,speed:v,tas:v,groundSpeed:v,vx:Math.sin(h)*v,vz:-Math.cos(h)*v,vy:sink,vertical:sink,gamma:Math.atan2(sink,v),throttle:.3,engineSpool:.3});
  r.y=elevation(r.x,r.z)+units(fault==='undershoot'?2:8);
  if(fault==='gear-up'){r.gear=r.gearTarget=0;}
  const hazard=position(field,0,start-units(15));
  const surface=(x,z)=>Math.hypot(x-hazard.x,z-hazard.z)<units(9)?r.y+units(15):-Infinity;
  const input=fault==='terrain'?{surfaceHeight:surface}:fault==='obstacle'?{obstacleTop:surface}:{};
  let seen=false;for(let i=0;i<5&&r.phase==='airborne';i++){step(r,input,1/120);seen ||= /PULL UP|TERRAIN|STALL|LOW AIRSPEED/.test(r.warning)||r.phase==='crashed';}
  assert.ok(seen,[field.id,mode,type,fault,r.warning,r.phase].join(' '));
 }
}
console.log('All unsafe approach warnings preserved');
// The full-size map moves the surveyed outer terrain farther from the unchanged
// physical aircraft. Confirm the original DEM elevation, then move the actual
// wing-adjacent injected hazard to the current 1:1 wing footprint.
for(const mode of ['accessible','full']){
 const field=m.p, r=spawn(field.id,'jet',mode), hd=field.heading, v=57;
 Object.assign(r,position(field,12.9,-40),{phase:'airborne',departed:true,heading:hd,pitch:.08,speed:v,tas:v,groundSpeed:v,vx:Math.sin(hd)*v,vz:-Math.cos(hd)*v,vy:-1.2,vertical:-1.2,gamma:-Math.asin(1.2/v),throttle:.25,engineSpool:.25});
 const natural=position(field,21.7,-58),center=position(field,0,-58);
 assert.ok(mtr(elevation(natural.x,natural.z)-elevation(center.x,center.z))>.07);
 r.y=elevation(r.x,r.z)+units(2.2);
 const safe=structuredClone(r);step(safe,{},1/120);
 assert.ok(!/PULL UP|TERRAIN/.test(safe.warning),mode+' natural clearance '+safe.warning);
 for(const kind of ['surfaceHeight','obstacleTop']){
  const hazard=position(field,18.85,-46);
  const test=structuredClone(r), originalY=r.y;
  const height=(x,z)=>Math.hypot(x-hazard.x,z-hazard.z)<units(3)?originalY+units(2):-Infinity;
  step(test,{[kind]:height},1/120);
  assert.match(test.warning,/PULL UP|TERRAIN/,mode+' edge '+kind);
 }
}
console.log('Real-DEM edge clearance and four wing-adjacent hazard cases passed');
