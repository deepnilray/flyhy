import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'
const src=readFileSync(new URL('./app.js',import.meta.url),'utf8')
const pad={connected:true,mapping:'standard',axes:[0,0,.95,.12],buttons:[]}
const c={pe:(v,l,h)=>Math.max(l,Math.min(h,v)),z:{controlMode:'gamepad'},yt:new Set(),
  Re:{pitch:0,roll:0,rudder:0,throttle:0},navigator:{getGamepads:()=>[null,{...pad,connected:false},pad]}}
vm.runInNewContext(src.slice(src.indexOf('function _o('),src.indexOf('f("soundToggle").onclick')),c)
console.log('Pitch while yawing with axes [0,0,.95,.12]',c.bi().pitch)
let leaks=0,count=0
for(let i=0;i<4;i++){
  const commands=['roll','pitch','rudder','pitch']
  for(const sign of [-1,1])for(const noise of [-.13,-.08,0,.08,.13]){
    pad.axes=[0,0,0,0]
    pad.axes[i]=sign*.95
    pad.axes[i^1]=noise
    const input=c.bi()
    if(input[commands[i^1]]!==0)leaks++
    assert(input[commands[i]]*sign*(i===2?1:-1)>.90)
    count++
  }
}
console.log('Uncommanded axes:',leaks,'/',count)
assert.equal(leaks,0)
pad.axes=[-.7,.12,.7,-.7]
pad.buttons[7]={value:.8}
let {roll,pitch,rudder,throttle}=c.bi()
assert(roll>.6&&rudder>.6&&pitch>.6&&throttle===.8)
c.z.pitchDirection='reverse'
assert.equal(c.bi().pitch,-pitch)
assert.equal(c.bi().rudder,rudder)
pad.buttons[4]={value:1}
assert.equal(c.bi().rudder,rudder-1)
pad.connected=false
assert.deepEqual(['pitch','roll','rudder','throttle'].map(axis=>c.bi()[axis]),[0,0,0,0])
console.log('Gamepad simultaneous inputs, inversion, bumper and disconnect passed')
pad.connected=true
pad.buttons=[]
pad.axes=[NaN,Infinity,undefined,-Infinity]
assert.deepEqual(['pitch','roll','rudder','throttle'].map(axis=>c.bi()[axis]),[0,0,0,0])
pad.axes=[-2,2,-5,0]
assert.deepEqual(['pitch','roll','rudder'].map(axis=>c.bi()[axis]),[1,1,-1])
pad.mapping='nonstandard'
assert.deepEqual(['pitch','roll','rudder','throttle'].map(axis=>c.bi()[axis]),[0,0,0,0])
