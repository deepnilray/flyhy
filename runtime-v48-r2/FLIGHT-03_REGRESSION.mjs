import assert from 'node:assert/strict';
import * as m from './chunk-Z7LI7W3I.js';
const {a:units,N:spawn,P:step,r:position,D:elevation}=m
const base=(field,mode,type,dir,throttle)=>{
 const r=spawn(field.id,type,mode),v=type==='jet'?57:39,hd=field.heading+(dir===1?0:Math.PI);
 Object.assign(r,position(field,0,dir*(field.runwayLength/2-units(90))),{phase:'airborne',departed:true,pitch:type==='jet'?.07:.13,heading:hd,speed:v,tas:v,groundSpeed:v,vx:Math.sin(hd)*v,vz:-Math.cos(hd)*v,vy:-1.6,vertical:-1.6,gamma:-Math.asin(1.6/v),throttle,engineSpool:throttle});
 r.y=elevation(r.x,r.z)+units(throttle>0?1.45:1.65)
 for(let i=0;i<180&&!r.landings&&r.phase!=='crashed';i++)step(r,{pitch:throttle>0?.3:0,throttleSet:throttle},1/120);
 assert.equal(r.landings,1,[field.id,mode,type,dir,'touchdown']);
 assert.equal(r.phase,'landed');
 return r;
};
let rollout=0,touchAndGo=0;
for(const field of [m.x,m.p])for(const mode of ['full','accessible'])for(const type of ['jet','prop'])for(const dir of [1,-1]){
 for(const throttle of [.3,.4]){
  const r=base(field,mode,type,dir,throttle);
  // Approach power still present, last flare input held. No new departure intended.
  for(let i=0;i<120;i++){
   step(r,{pitch:.3,throttleSet:throttle},1/60);
   assert.equal(r.phase,'landed',[field.id,mode,type,dir,throttle,'rollout phase']);
   assert.equal(r.landings,1);
  }
  // Actual dry braking to zero speed, preserving successful arrival.
  for(let i=0;i<4000&&r.speed>.05;i++){
   step(r,{pitch:0,throttleSet:0,brake:true,wetness:0},1/120);
   assert.equal(r.phase,'landed',[field.id,mode,type,dir,throttle,'braking']);
  }
  assert.ok(r.speed<=.05,[field.id,mode,type,dir,throttle,'stopped']);
  rollout++;
 }
 for(const throttle of [.64,1]){
 const r=base(field,mode,type,dir,0);
 // Touch-and-go with explicit full power and the unchanged rotation criteria.
 for(let i=0;i<1000&&r.phase!=='airborne'&&r.phase!=='crashed';i++)step(r,{pitch:1,throttleSet:throttle},1/120);
 assert.equal(r.phase,'airborne',[field.id,mode,type,dir,'touch-and-go']);
 assert.equal(r.landings,1);
 touchAndGo++;
 }
}
console.log(rollout+' valid rollout-and-stop cases; '+touchAndGo+' deliberate touch-and-go cases passed.');
// Full prop can legitimately lift with lower existing power when pilot releases
// then reapplies elevator after the accepted touchdown.
for(const field of [m.x,m.p])for(const dir of [1,-1]){
 const r=base(field,'full','prop',dir,.4);
 for(let i=0;i<30;i++){
   step(r,{pitch:.3,throttleSet:.4},1/120);
   assert.equal(r.phase,'landed');
 }
 for(let i=0;i<30;i++){
   step(r,{pitch:0,throttleSet:.4},1/120);
   assert.equal(r.phase,'landed');
 }
 for(let i=0;i<800&&r.phase!=='airborne'&&r.phase!=='crashed';i++)step(r,{pitch:1,throttleSet:.4},1/120);
 assert.equal(r.phase,'airborne',[field.id,dir,'deliberate elevator reapply']);
}
// Test relative throttle-axis API, not only the absolute throttle slider.
for(const field of [m.x,m.p])for(const mode of ['full','accessible']){
 const r=base(field,mode,'jet',1,0)
 for(let i=0;i<800&&r.phase!=='airborne'&&r.phase!=='crashed';i++)step(r,{pitch:1,throttle:1},1/120)
 assert.equal(r.phase,'airborne',[field.id,mode,'fresh throttle axis'])
}
console.log('4 lower-power elevator re-application and 4 fresh throttle-axis takeoffs passed');
// Runtime's mobile/keyboard incremental throttle is an active power-increase
// command even if it was already held during a late touchdown.
for(const field of [m.x,m.p])for(const mode of ['full','accessible'])for(const type of ['jet','prop']){
 const v=type==='jet'?57:39, hd=field.heading,r=spawn(field.id,type,mode)
 Object.assign(r,position(field,0,field.runwayLength/2-units(90)),{phase:'airborne',departed:true,pitch:type==='jet'?.07:.13,heading:hd,speed:v,tas:v,groundSpeed:v,vx:Math.sin(hd)*v,vz:-Math.cos(hd)*v,vy:-1.6,vertical:-1.6,gamma:-Math.asin(1.6/v),throttle:.3,engineSpool:.3})
 r.y=elevation(r.x,r.z)+units(1.45)
 for(let i=0;i<180&&!r.landings&&r.phase!=='crashed';i++)step(r,{pitch:.3,throttle:1},1/120)
 assert.equal(r.landings,1,[field.id,mode,type,'late go-around touchdown'])
 for(let i=0;i<800&&r.phase!=='airborne'&&r.phase!=='crashed';i++)step(r,{pitch:1,throttle:1},1/120)
 assert.equal(r.phase,'airborne',[field.id,mode,type,'continuous incremental advance'])
}
console.log('8 intentional late go-arounds with held incremental advance passed');
// Actual app residual held elevator with no incremental throttle command.
for(const field of [m.x,m.p])for(const mode of ['full','accessible'])for(const type of ['jet','prop']){
 const v=type==='jet'?57:39, hd=field.heading,r=spawn(field.id,type,mode)
 Object.assign(r,position(field,0,field.runwayLength/2-units(90)),{phase:'airborne',departed:true,pitch:type==='jet'?.07:.13,heading:hd,speed:v,tas:v,groundSpeed:v,vx:Math.sin(hd)*v,vz:-Math.cos(hd)*v,vy:-1.6,vertical:-1.6,gamma:-Math.asin(1.6/v),throttle:.3,engineSpool:.3})
 r.y=elevation(r.x,r.z)+units(1.45)
 for(let i=0;i<180&&!r.landings&&r.phase!=='crashed';i++)step(r,{pitch:.3,throttle:0},1/120)
 assert.equal(r.landings,1,[field.id,mode,type,'residual elevator touchdown'])
 for(let i=0;i<240;i++){
  step(r,{pitch:.3,throttle:0},1/120)
  assert.equal(r.phase,'landed',[field.id,mode,type,'residual elevator only'])
 }
}
console.log('8 actual app-style held elevator/no active power cases passed');
