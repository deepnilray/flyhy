// Run with Node 24 from runtime-v34. No browser, network or GPU needed.
import assert from 'node:assert/strict'
import {N as spawn,P as step,x as airport,p as leknes,r as position,q as local,b as metres,a as units,D as elevation} from './chunk-Z7LI7W3I.js'
const dt=1/120
function landing(mode,type,field,sink,wetness){
 const r=spawn(field.id,type,mode)
 const speed=type==='jet'?57:39
 const heading=field.heading
 Object.assign(r,position(field,0,field.runwayLength/2-units(40)),{
    phase:'airborne',departed:true,pitch:type==='jet'?.07:.13,heading,
    speed,tas:speed,groundSpeed:speed,vx:Math.sin(heading)*speed,vz:-Math.cos(heading)*speed,
    vy:-sink,vertical:-sink,gamma:-Math.asin(sink/speed),throttle:0,engineSpool:0})
 r.y=elevation(r.x,r.z)+units(1.65)
 for(let i=0;i<90&&r.phase==='airborne';i++)step(r,{},dt)
 if(sink>5){assert.equal(r.phase,'crashed');return}
 assert.equal(r.phase,'landed',mode+type+field.id)
 const touchdown=local(field,r.x,r.z).z
 for(let i=0;i<4000&&r.speed>.05&&r.phase!=='crashed';i++)step(r,{brake:true,wetness},dt)
 assert.equal(r.landings,1)
 assert.ok(r.phase==='landed'&&r.speed<=.05,'stop '+[mode,type,field.id,wetness,r.phase,r.speed])
 return metres(touchdown-local(field,r.x,r.z).z)
}
function launch(mode,type,field,wind=0){
 const r=spawn(field.id,type,mode)
 const start=local(field,r.x,r.z).z
 let off=0,distance=0
 for(let i=0;i<3600;i++){
   step(r,{throttleSet:1,pitch:off?0:r.speed>(type==='jet'?44:30)?1:0,wind:{x:Math.sin(r.heading)*wind,y:0,z:-Math.cos(r.heading)*wind}},dt)
   if(!off&&r.phase==='airborne'){off=i;distance=metres(start-local(field,r.x,r.z).z)}
   if(r.phase==='crashed'||off&&i>=off+360)break
 }
 assert.ok(off&&r.phase==='airborne'&&!r.landings&&r.near>1,'departure '+[mode,type,field.id,wind,r.phase,r.landings,r.near])
 return distance
}
for(const mode of ['accessible','full'])for(const type of ['jet','prop']){
 for(const field of [airport,leknes]){
  const takeoff=launch(mode,type,field)
  landing(mode,type,field,6,0)
  const dry=landing(mode,type,field,1.6,0),wet=landing(mode,type,field,1.6,1)
  assert.ok(wet>dry)
  console.log(mode,type,field.id,'takeoff / dry stop / wet stop (m)',...[takeoff,dry,wet].map(Math.round))
 }
 assert.ok(launch(mode,type,airport,-4)<launch(mode,type,airport,4))
}
for(const type of ['jet','prop','concorde']){
 const a=spawn('coast',type,'accessible'),b=structuredClone(a)
 step(a,{},dt);step(b,{wind:{x:8,y:0,z:0}},dt)
 assert.ok(Math.abs(metres(b.x-a.x)/dt-8)<1e-6)
 assert.ok(Math.abs(b.vx-a.vx-8)<1e-6)
}
// A crabbed touchdown preserves the longitudinal track until tire forces act.
for(const direction of [1,-1]){
 const r=spawn('airport','jet','full')
 Object.assign(r,{x:0,z:0,phase:'airborne',departed:true,heading:direction===1?.06:Math.PI+.06,
  vx:0,vz:-direction*54,vy:-1.2,pitch:.08,speed:54,tas:54,groundSpeed:54,
  y:elevation(0,0)+units(1.47)})
 for(let i=0;i<40&&r.phase==='airborne';i++)step(r,{},dt)
 assert.equal(r.phase,'landed')
 assert.ok(Math.abs(r.vx)<.3)
 assert.ok(Math.abs(r.landingSample.sinkRate+r.landingSample.vertical+airport.slope*direction*54)<.02)
}
// Repeat a banked turn at different frame rates, using equal total simulated time.
for(const mode of ['full','accessible']){
 const sim=hz=>{
  const r=spawn('coast','jet',mode)
  for(let i=0;i<hz*5;i++)step(r,{roll:i<hz?.45:0},1/hz)
  assert.equal(r.phase,'airborne')
  assert.ok([r.x,r.y,r.z,r.roll,r.pitch,r.heading,r.speed].every(Number.isFinite))
  return r
 }
 const a=sim(30),b=sim(120)
 assert.ok(metres(Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z))<2)
}
// Late rotation must not alternate between airborne and landed as the tail rises or falls.
for (const field of [airport,leknes]) for (const threshold of [40,44,48,52]) {
 const r=spawn(field.id,'prop','accessible')
 for(let i=0;i<2400;i++) step(r,{throttleSet:1,pitch:r.speed>threshold?1:0},dt)
 assert.equal(r.phase,'airborne')
 assert.equal(r.landings,0,'false touchdown '+field.id+' '+threshold)
 assert.ok(r.near>1)
}
for(const mode of ['accessible','full'])for(const type of ['prop','jet']){
 const r=spawn('airport',type,mode)
 step(r,{obstacleTop:(x,z)=>elevation(x,z)},dt)
 assert.equal(r.phase,'parked')
 step(r,{obstacleTop:(x,z)=>elevation(x,z)+units(4)},dt)
 assert.equal(r.phase,'crashed')
}
for(const type of ['prop','jet','concorde']){
 const r=spawn('coast',type,'accessible')
 r.speed=5
 step(r,{throttleSet:0},dt)
 assert.ok(r.speed<6&&Number.isFinite(r.vertical))
}
console.log('Flight tests passed')

