// Runway length and heading must agree with the solver in mission charts.
import assert from 'node:assert/strict'
import {r as position} from '../chunk-Z7LI7W3I.js'
import {missions} from './campaign-map-fixture.mjs'

let total=0,badSize=0,clipped=0,cropped=0,maxLengthError=0
for(const {K,field,draw} of missions()){
  // Sweep continuously in both runway directions, including the cached zoom
  // transition where the target centre fits but the far end can be clipped.
  for(const near of [false,true])for(const sign of [1,-1]){
    for(let offset=2000;offset>=0;offset-=80){
      const state=position(field,0,sign*offset)
      const frame=draw(state,near)
      assert(!frame.outside)
      const strip=frame.paths.find(path=>path.style==='#f3e3ad')
      assert(strip,'missing strip')
      const pixelsPerMeter=180/frame.spanMeters
      let mismatch=false, escaped=false, invisible=false
      for(const side of [-1,1]){
        const end=position(field,0,side*field.runwayLength/2)
        const expected=[frame.ownship[0]+(end.x-state.x)*pixelsPerMeter,
                        frame.ownship[1]+(end.z-state.z)*pixelsPerMeter]
        const drawn=strip.line[side===1?1:0]
        mismatch ||= Math.hypot(drawn[0]-expected[0],drawn[1]-expected[1])>1e-6
        escaped ||= expected.some(v=>v<18-1e-6||v>162+1e-6)
        invisible ||= drawn.some(v=>v<0||v>180)
      }
      const [[ax,ay],[bx,by]]=strip.line
      maxLengthError=Math.max(maxLengthError,Math.abs(Math.hypot(bx-ax,by-ay)/pixelsPerMeter-field.runwayLength))
      if(mismatch)badSize++
      if(!near&&escaped)clipped++
      if(!near&&invisible)cropped++
      if(near)assert.equal(frame.spanMeters,6000)
      total++
    }
  }
  K.attempt.touchdown={}
  const stop=draw(field,false)
  assert.equal(stop.outside,false)
  assert(stop.paths.some(path=>path.style==='#f3e3ad'))
}
console.log({total,badSize,clipped,cropped,maxLengthError})
assert.equal(badSize,0)
assert.equal(clipped,0)
assert.equal(cropped,0)
assert(maxLengthError<1e-6)
