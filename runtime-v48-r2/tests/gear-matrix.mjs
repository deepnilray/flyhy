import {N as spawn,P as step,x as svolvaer,p as leknes,r as position,D as elevation,J as aircraft} from '../chunk-Z7LI7W3I.js'
import assert from 'node:assert/strict'
const errors=[],tiered={nose:0,landed:0,crashed:0}
for(const field of [svolvaer,leknes])for(const mode of ['accessible','full']){
const base=spawn(field.id,'jet',mode)
for(const dir of [-1,1])for(const headingError of [-.08,.08])for(const bank of [-.06,0,.06])for(const pitch of [-.16,-.113,-.08,-.05,-.03,.07,.12,.15]){
 const speed=58, sink=1.1, heading=field.heading+(dir===1?0:Math.PI)+headingError
 const jet={...base,...position(field,2,dir*(field.runwayLength/2-100)),phase:'airborne',departed:true,pitch,roll:bank,heading,
      speed,tas:speed,groundSpeed:speed,
      vx:Math.sin(heading)*speed,vz:-Math.cos(heading)*speed,
      vy:-sink,vertical:-sink,gamma:-Math.asin(sink/speed),throttle:0,engineSpool:0}
 const floor=([x,y,z])=>{
   const lateral=x*Math.cos(bank)-y*Math.sin(bank), h=y*Math.cos(bank)+x*Math.sin(bank)
   const longitudinal=h*Math.sin(pitch)+z*Math.cos(pitch), vertical=h*Math.cos(pitch)-z*Math.sin(pitch)
   return elevation(jet.x+Math.cos(heading)*lateral-Math.sin(heading)*longitudinal,jet.z+Math.sin(heading)*lateral+Math.cos(heading)*longitudinal)-vertical
 }
 const [a,b,c]=aircraft.jet.gear.map(floor), lead=c-Math.max(a,b)
 jet.y=Math.max(a,b,c)+1e-6
 step(jet,{},.0001)
 const result=jet.contactFailure?.kind==='nose-first'?'nose':jet.phase
 tiered[result]++
 if((lead>.055?'nose':'landed')!==result)errors.push({field:field.id,mode,dir,pitch,headingError,bank,lead,result})
}
}
console.log({tiered, errors:errors.length,first:errors.slice(0,3)})
assert.equal(errors.length,0)
