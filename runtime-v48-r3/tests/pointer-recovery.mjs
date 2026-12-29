// Execute the real DOM input handlers, including the pause/reset path.
import fs from 'node:fs'
import vm from 'node:vm'
import assert from 'node:assert/strict'
const src=fs.readFileSync(new URL('../app.js',import.meta.url),'utf8')
function cut(a,b){
 const i=src.indexOf(a),j=src.indexOf(b,i)
 assert(i>=0&&j>i,a)
 return src.slice(i,j)
}
const listeners={},controls={}
let fail=false
function f(id){
 return controls[id]??={id,style:{},getBoundingClientRect(){return {left:0,top:0,width:100,height:100}},
   setPointerCapture(n){if(fail)throw new DOMException('Not active','NotFoundError');this.captured=n},
   hasPointerCapture(n){return this.captured===n},
   releasePointerCapture(n){this.captured=null},
   addEventListener(k,fn){this[k]=fn}}
}
const c={f,z:{controlMode:'keyboard'},pe:(v,lo,hi)=>Math.min(hi,Math.max(lo,v)),
 window:{addEventListener(k,fn){(listeners[k]??=[]).push(fn)}},
 po:{reset(){}},xe:{isBlocked:()=>false},q:true,Y:false,re:false,yt:new Set(),Xe:new Map(),Ze:null,
 Re:{brake:0,roll:0,pitch:0,nose:0,throttle:0,rudder:0},Qa(){}}
vm.runInNewContext(cut('function Le(){po.reset()', 'var Ct=')+
 cut('function _o(', 'f("soundToggle").onclick')+
 cut('var At=f("stick")','function Pt()'),c)
const down=(name,pointerId)=>f(name).onpointerdown({pointerId,clientX:50,clientY:10,button:0,preventDefault(){}})
const up=(name,pointerId)=>listeners[name].forEach(fn=>fn({pointerId}))
const axes=()=>['roll','pitch','rudder','throttle','brake'].map(k=>Number(c.bi()[k])||0)
for(const name of ['stick','powerUp','groundBrake','noseUp','rudderLeft']){
 fail=true
 assert.doesNotThrow(()=>down(name,1))
 assert.equal(c.Ze,null)
 assert.equal(c.Xe.size,0)
 assert.deepEqual(axes(),[0,0,0,0,0])
 fail=false
 down(name,2); assert(axes().some(Boolean)); c.Le()
 assert.deepEqual(axes(),[0,0,0,0,0])
}
for(const kind of ['pointercancel','pointerup','lostpointercapture']){
 down('stick',1);down('powerUp',2);down('rudderRight',3);down('groundBrake',4)
 assert.deepEqual(axes(),[0,1,1,1,1])
 up(kind,3)
 assert.deepEqual(axes(),[0,1,0,1,1])
 up(kind,1)
 assert.deepEqual(axes(),[0,0,0,1,1])
 up(kind,4);up(kind,2)
 assert.deepEqual(axes(),[0,0,0,0,0]);assert.equal(c.Xe.size,0)
}
console.log('Pointer capture failures, reset, four simultaneous inputs and window-level termination passed')
