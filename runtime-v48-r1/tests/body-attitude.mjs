// Full flight. Check the actual one-substep update against Rodrigues' formula
// in world coordinates, independently of the solver's quaternion conventions.
import assert from 'node:assert/strict'
import { N as spawn, P as step } from '../chunk-Z7LI7W3I.js'

const rad = Math.PI / 180
const dot = (a,b) => a.reduce((s,v,i) => s + v*b[i], 0)
const cross = ([x,y,z],[u,v,w]) => [y*w-z*v, z*u-x*w, x*v-y*u]
const gap = (a,b) => Math.hypot(...a.map((x,i) => x-b[i]))
function basis({heading:h,pitch:p,roll:r}) {
  const f=[Math.sin(h)*Math.cos(p),Math.sin(p),-Math.cos(h)*Math.cos(p)]
  const wing=[Math.cos(h),0,Math.sin(h)]
  const up=cross(wing,f)
  const right=wing.map((v,i)=>v*Math.cos(r)+up[i]*Math.sin(r))
  return [f,right,cross(f,right)] // forward, right, down
}
function check(before,after,dt) {
  const axes=basis(before), observed=basis(after)
  const omega=axes[0].map((v,i)=>
    -after.rollRate*v+after.pitchRate*axes[1][i]+after.yawRate*axes[2][i])
  const speed=Math.hypot(...omega), n=omega.map(v=>v/(speed || 1))
  const s=Math.sin(speed*dt),c=Math.cos(speed*dt)
  return Math.max(...axes.map((axis,i)=>{
    const d=cross(n,axis),projection=dot(n,axis)
    const next=axis.map((v,j)=>c*v+s*d[j]+(1-c)*projection*n[j])
    return gap(next,observed[i])
  }))
}
const dt=1/120
let cases=0, maxError=0
const pure=[]
for (const bank of [0,60,80,-60]) {
  const r=spawn('coast','jet','full')
  Object.assign(r,{pitch:0,roll:bank*rad,pitchRate:.3,heading:0,vx:0,vy:0,vz:-r.tas})
  const start={...r}
  step(r,{},dt)
  assert(Math.abs(r.rollRate)+Math.abs(r.yawRate)<1e-12)
  // Relative change-of-forward-vector error for an isolated pitch command.
  const relative=check(start,r,dt)/(2*Math.abs(Math.sin(r.pitchRate*dt/2)))
  pure.push({bank,relative})
}
console.log('Pure pitch relative errors', pure)
let seed=0x17a11
function random(){ seed=(Math.imul(1664525,seed)+1013904223)>>>0;return 2*seed/2**32-1 }
for(const type of ['jet','prop','concorde']){
  const aircraft=spawn('coast',type,'full')
  for(let i=0;i<400;i++){
    const start={...aircraft,roll:Math.PI*random(),pitch:83*rad*random(),heading:Math.PI*random(),
      rollRate:2.25*random(),pitchRate:1.5*random(),yawRate:random()}
    const r={...start}
    const input={roll:random(),pitch:random(),rudder:random()}
    step(r,input,dt)
    assert.equal(r.phase,'airborne')
    maxError=Math.max(maxError,check(start,r,dt))
    cases++
  }
  for(const sign of [-1,1]){
    const r={...aircraft,pitch:sign*84.95*rad,pitchRate:sign*1.5,heading:Math.PI,roll:0}
    step(r,{pitch:sign},dt)
    assert(Math.abs(r.pitch-sign*85*rad)<1e-12)
    r.pitchRate=-sign*1.5
    step(r,{pitch:-sign},dt)
    assert(Math.abs(r.pitch)<85*rad && Number.isFinite(r.heading))
  }
}
console.log({cases,maxError,seed:0x17a11})
assert(maxError<1e-11,'Basis rotation must follow the post-moment body rates')
assert(pure.every(p=>p.relative<1e-10),'Isolated pitch must rotate about the local right wing')
