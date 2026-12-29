// FLY-026. Run in the runtime directory with Node 24.
// Same airframe geometry and surveyed slopes as the game. This independent
// runway-axis calculation avoids reusing the simulator's collision routine.
import assert from 'node:assert/strict'
import {N as spawn, O as reset, P as step, x as svolvaer, p as leknes, r as position,
        a as units, D as elevation, J as aircraft} from './chunk-Z7LI7W3I.js'

const failures = [], gaps = [], counts = {nose:0, credited:0, identified:0, accepted:0, unsafe:0}
function wheelHeights(pitch,roll,slope,extension){
  return aircraft.jet.gear.map(([x,y,z])=>{
    const h=y*extension*Math.cos(roll)+x*Math.sin(roll)
    return (z+slope*h)*Math.sin(pitch)+(slope*z-h)*Math.cos(pitch)
  })
}
for(const mode of ['accessible','full'])for(const field of [svolvaer,leknes])for(const dir of [1,-1]){
  function descend({pitch,roll=0,sink=1.2,gear=1,dt=1/60,expect}){
    const jet=spawn(field.id,'jet',mode), speed=57
    const heading=field.heading+(dir===1?0:Math.PI)
    Object.assign(jet,position(field,0,dir*(field.runwayLength/2-units(60))),{
      phase:'airborne',departed:true,pitch,roll,heading,
      speed,tas:speed,groundSpeed:speed,
      vx:Math.sin(heading)*speed,vz:-Math.cos(heading)*speed,
      vy:-sink,vertical:-sink,gamma:-Math.asin(sink/speed),throttle:0,engineSpool:0
    })
    if(mode==='full')jet.gear=jet.gearTarget=gear
    const [left,right,nose]=wheelHeights(pitch,roll,dir*field.slope,gear)
    const gap=nose-Math.max(left,right)
    if(expect==='nose')assert(gap>.055)
    if(expect==='accepted')assert(gap<.055)
    // Start 20 mm above the highest wheel-support plane. With retracted
    // gear start above the belly, then let the aircraft descend into contact.
    jet.y=elevation(jet.x,jet.z)+units(gear===0?.85:Math.max(left,right,nose)+.02)
    for(let i=0;i<120&&jet.phase==='airborne';i++)step(jet,{},dt)
    const ok=expect==='accepted', sampled=Boolean(jet.landingSample)
    counts[expect]++
    let valid=jet.phase===(ok?'landed':'crashed')&&jet.landings===Number(ok)&&sampled===ok
    if(expect==='nose'){
      if(jet.landings)counts.credited++
      if(jet.contactFailure?.kind==='nose-first'){
        counts.identified++
        const impact=jet.contactFailure
        if(gear===1){
          const [l,r,n]=wheelHeights(impact.pitch,impact.roll,dir*field.slope,1)
          assert(Math.abs(impact.mainClearanceMeters-(n-Math.max(l,r)))<1e-4)
        }
        gaps.push(impact.mainClearanceMeters)
        valid&&=impact.mainClearanceMeters>.055&&/NOSE/.test(jet.warning)
      }else valid=false
    }else valid&&=!jet.contactFailure
    if(!valid)failures.push({mode,field:field.id,dir,dt,pitch,roll,sink,gear,expect,gap,phase:jet.phase,warning:jet.warning})
    reset(jet,field.id,'jet',mode)
    assert.equal(jet.phase,'parked')
    assert.equal(jet.contactFailure,undefined)
    assert.equal(jet.landings,0)
  }
  for(const dt of [1/60,1/120]){
    for(const pitch of [-.15,-.10])descend({pitch,dt,expect:'nose'})
    for(const pitch of [aircraft.jet.groundPitch,0,.07,.12])descend({pitch,dt,expect:'accepted'})
    for(const roll of [-.09,.09])descend({pitch:-.045,roll,dt,expect:'accepted'})
    descend({pitch:.07,sink:6,dt,expect:'unsafe'})
  }
  if(mode==='full'){
    descend({pitch:-.1,gear:.96,expect:'nose'})
    descend({pitch:.07,gear:.96,expect:'accepted'})
    descend({pitch:.07,gear:0,expect:'unsafe'})
  }
}
console.log('FLY-026',counts,'main clearance range (m)',gaps.length?[Math.min(...gaps),Math.max(...gaps)]:null)
if(failures.length)console.table(failures)
assert.equal(failures.length,0)
