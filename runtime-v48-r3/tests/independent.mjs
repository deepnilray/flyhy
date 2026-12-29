import fs from 'node:fs'
import vm from 'node:vm'
import assert from 'node:assert/strict'
import {advanceBodyAttitude as advance} from '../body-attitude.js'
const src = fs.readFileSync(new URL('../app.js',import.meta.url),'utf8')
const cut=(a,b)=>{const i=src.indexOf(a), j=src.indexOf(b,i);assert(i>=0 && j>i,a);return src.slice(i,j)}
const startup=new vm.Script(cut('var z={physicsMode:', 'var me=Lr(') + cut('for(let e of Object.keys(z))f(e).value','function ra(e,t,a)'))
const select=Object.fromEntries([...fs.readFileSync(new URL('../../index.html',import.meta.url),'utf8').matchAll(/<select[^>]*id="([^"]+)"[^>]*>(.*?)<\/select>/gs)].map(m=>[m[1],[...m[2].matchAll(/<option[^>]*value="([^"]+)"/g)].map(n=>n[1])]))
let trials=0
for(const [name,list] of Object.entries(select)){
  if(['photoLook','photoLens'].includes(name))continue
  for(const v of list){
   const c={URLSearchParams,location:{search:''},f:id=>Object.hasOwn(select,id)?{}:null,localStorage:{getItem:k=>k==='flyhy-lofoten-settings-v1'?JSON.stringify({[name]:v,unknown:'ok'}):'1'}}
   startup.runInNewContext(c)
   assert.equal(c.z[name],v)
   trials++
  }
}
console.log(trials,'valid settings with unexpected keys')
let seed=511
const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32)
const axes=Array(4)
const control={pe:(v,a,b)=>Math.max(a,Math.min(b,v)),z:{controlMode:'gamepad'},yt:new Set,Re:{pitch:0,roll:0,rudder:0,throttle:0},navigator:{getGamepads:()=>[{mapping:'standard',connected:true,axes}]}}
vm.runInNewContext(cut('function _o(','f("soundToggle").onclick'),control)
let maxi=0
for(let i=0;i<20000;i++){
  const j=i%4
  for(let n=0;n<4;n++)axes[n]=(rand()*2-1)*(j===n?1:.13)
  const {pitch,roll,rudder}=control.bi()
  const amounts=[roll,pitch,rudder,pitch]
  for(let k=0;k<4;k++)if(k!==j && (k%2===0 || j%2===0))assert.equal(amounts[k],0)
  const v=axes[j]
  const physical=amounts[j]*(j===2?1:-1)
  const reconstructed=Math.sign(physical)*(.13+.87*Math.abs(physical))
  if(Math.abs(v)>.13)maxi=Math.max(maxi,Math.abs(v-reconstructed))
}
console.log('axis tests',maxi)
assert(maxi<1e-12)
let max=0
for(let i=0;i<20000;i++){
 const state={heading:(rand()*2-1)*Math.PI,pitch:(rand()*2-1)*1.45,roll:(rand()*2-1)*Math.PI,rollRate:(rand()*2-1)*2.25,pitchRate:(rand()*2-1)*1.5,yawRate:rand()*2-1}
 const orig={...state}
 for(let j=0;j<10;j++)advance(state,.00082)
 for(let j=0;j<10;j++)advance(state,-.00082)
 for(const name of ['heading','pitch','roll']) {
   const diff=state[name]-orig[name]
   max=Math.max(max,Math.abs(Math.atan2(Math.sin(diff),Math.cos(diff))))
 }
}
assert(max<1e-11)
console.log('20k forward/reverse',max)
