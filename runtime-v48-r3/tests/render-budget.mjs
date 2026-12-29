import assert from 'node:assert/strict'
import {bufferRatio,primeContext,installBudget,constrainedDevice} from '../render-budget.js'
const query=new URLSearchParams()
for(const memory of [0,1,2,4,8,16]){
 const d={deviceMemory:memory}
 assert.equal(constrainedDevice(query,d,'auto'),memory>0&&memory<=4)
 assert(!constrainedDevice(query,d,'high',true))
 assert(constrainedDevice(new URLSearchParams('budget=4gb'),d,'low'))
 assert(!constrainedDevice(new URLSearchParams('budget=native'),d,'low',true))
}
let contexts=0
const canvas={getContext(k,o){contexts++;assert.equal(k,'webgl2');assert.equal(o.antialias,false);return null}}
assert(!primeContext(canvas,query,{deviceMemory:4},'low'))
assert(primeContext(canvas,query,{deviceMemory:8},'auto'))
assert.equal(contexts,1)
let checks=0
for(const width of [568,844,1280,1920,3840])for(const height of [320,540,720,900,2160])
 for(const dpr of [.5,1,1.5,2,3])for(const cap of [96000,144000,180000,320000,420000]){
  const v=bufferRatio(width,height,dpr,cap)
  assert(v<=dpr&&v>0&&Math.floor(v*width)*Math.floor(v*height)<=cap);checks++
 }
for(const software of [false,true]){
 let ratio=1
 const v={settings:{quality:'low'},software,renderer:{getPixelRatio:()=>ratio,setPixelRatio:x=>ratio=x},resize(){ratio=1}}
 installBudget(v,query,{deviceMemory:4},{innerWidth:1920,innerHeight:1080})
 const start=ratio
 v.sampleFrameRate(3);assert.equal(start,ratio)
 for(let i=0;i<20;i++)v.sampleFrameRate(6)
 assert(ratio<start);const low=ratio
 for(let i=0;i<5;i++)v.sampleFrameRate(30)
 assert.equal(ratio,low)
 v.sampleFrameRate(30);assert(ratio>low)
 v.settings.quality='high';v.resize();assert.equal(ratio,1)
}
console.log({pixelCaps:checks,contextProbes:contexts})
