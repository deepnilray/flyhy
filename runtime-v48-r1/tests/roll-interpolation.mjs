import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import {K as Ht,t as pe} from '../chunk-Z7LI7W3I.js'
const code=fs.readFileSync(new URL('../app.js',import.meta.url),'utf8')
const from=code.indexOf('var Me=0,be=null'), to=code.indexOf('function zo(',from)
assert(from>=0 && to>from)
const d={phase:'airborne',x:20,y:300,z:0}
const ctx={d,Ht,pe}
vm.runInNewContext(code.slice(from,to),ctx)
const rad=Math.PI/180
let maxError=0,cases=0
for(const direction of [-1,1]){
  for(const from of [0,179]){
    for(const t of [0,.125,.25,.5,.75,.875,1]){
      d.x=20;d.roll=from*direction*rad;d.heading=-d.roll
      ctx.be=ctx.xi()
      ctx.Me=t*ctx.la
      d.roll=Ht((from+2)*direction*rad);d.heading=-d.roll;d.x=30
      const pose=ctx.ki()
      const expected=(from+2*t)*direction*rad
      maxError=Math.max(maxError,Math.abs(Ht(pose.roll-expected))/rad,Math.abs(Ht(pose.heading+expected))/rad)
      assert(Math.abs(pose.x-(20+10*t))<1e-12)
      assert.equal(d.x,30)
      assert.equal(d.roll,Ht((from+2)*direction*rad))
      cases++
    }
  }
}
console.log({cases,maxErrorDegrees:maxError})
assert(maxError<1e-9)
