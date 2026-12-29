// FLY-027. Reproduce the false fourth wheel on a sloping runway.
import assert from 'node:assert/strict'
import {N as spawn, P as step, x as svolvaer, p as leknes, r as position,
        a as units, b as metres, D as elevation, J as aircraft} from './chunk-Z7LI7W3I.js'

const failures=[]
let cases=0
for(const field of [svolvaer,leknes])for(const dir of [1,-1])for(const lead of [.025,.035,.045,.05]){
  const slope=dir*field.slope
  // Signed height of the A/C origin above the strip when each wheel touches.
  // Derive pitch for specified nose lead from the projected wheelbase.
  const floors=pitch=>aircraft.jet.gear.map(([,y,z])=>
    (z+slope*y)*Math.sin(pitch)+(slope*z-y)*Math.cos(pitch))
  let lo=-.1,hi=0
  for(let i=0;i<30;i++){
    const mid=(lo+hi)/2
    const [left,right,nose]=floors(mid)
    if(nose-Math.max(left,right)>lead)lo=mid
    else hi=mid
  }
  const jet=spawn(field.id,'jet','accessible')
  const speed=57, sink=1.2, heading=field.heading+(dir===1?0:Math.PI)
  Object.assign(jet,position(field,0,dir*(field.runwayLength/2-units(60))),{
    phase:'airborne',departed:true,pitch:lo,heading,
    speed,tas:speed,groundSpeed:speed,
    vx:Math.sin(heading)*speed,vz:-Math.cos(heading)*speed,
    vy:-sink,vertical:-sink,gamma:-Math.asin(sink/speed),throttle:0,engineSpool:0
  })
  jet.y=elevation(jet.x,jet.z)+units(Math.max(...floors(lo))+.025)
  step(jet,{},1/120)
  const early=jet.phase!=='airborne'
  for(let i=0;i<8&&jet.phase==='airborne';i++)step(jet,{},1/120)
  const error=metres(jet.y-elevation(jet.x,jet.z))-Math.max(...floors(jet.pitch))
  if(early||jet.phase!=='landed'||jet.landings!==1||Math.abs(error)>1e-4){
    failures.push({field:field.id,dir,lead,early,phase:jet.phase,landings:jet.landings,error})
  }
  cases++
}
console.log('FLY-027',cases,'gentle contacts,',failures.length,'premature or rejected')
assert.deepEqual(failures,[])
