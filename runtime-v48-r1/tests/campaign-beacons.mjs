import assert from 'node:assert/strict'
import {missions} from './campaign-map-fixture.mjs'

let route=0,local=0,offscreen=0,visited=0,overlaps=0,projected=0
for(const {K,m,draw} of missions()){
  const beacon=m.waypoints[0]
  assert.equal(beacon.required,false)
  function check(frame,own){
    const diamond=frame.paths.find(p=>p.style==='#10232d'&&p.width===2&&p.line.length===4)
    if(diamond){
      const [x,y]=diamond.line[0]
      const expectedX=frame.ownship[0]+(beacon.x-own.x)*180/frame.spanMeters
      const expectedY=frame.ownship[1]+(beacon.z-own.z)*180/frame.spanMeters
      assert(Math.hypot(x-expectedX,y+4-expectedY)<1e-6)
      assert.equal(frame.optionalName,beacon.name)
      assert(frame.aria.includes('optional '+beacon.name))
      projected++
    }else assert(!frame.optionalName)
    const label=frame.labels.find(l=>l.text.includes(beacon.name)&&l.text.includes('OPT'))
    if(!label)return false
    assert(diamond)
    assert(frame.aria.includes(beacon.name))
    assert(frame.aria.toLowerCase().includes('optional'))
    assert(label.x>=label.width/2 && label.x<=180-label.width/2)
    assert(label.y>=12 && label.y<=153)
    const primary=frame.labels.find(l=>l.text===m.to.icao)
    const collides=(x,y,w,h)=>Math.abs(label.x-x)<label.width/2+w+3&&Math.abs(label.y-y)<h+8
    if(collides(...frame.ownship,12,12)||collides(...frame.destination,10,10)||
       collides(primary.x,primary.y,primary.width/2+4,10)||collides(12,12,10,9))overlaps++
    return true
  }
  const routeFrame=draw(m.from,false)
  if(check(routeFrame,m.from))route++
  assert(!routeFrame.outside)
  const nearFrame=draw(m.from,true)
  assert(!check(nearFrame,m.from)&&!nearFrame.aria.toLowerCase().includes('optional'))
  assert(nearFrame.outside)
  offscreen++
  const own={x:beacon.x+1800,z:beacon.z}
  const nearby=draw(own,true)
  if(check(nearby,own))local++
  for(let i=0;i<=32;i++){
    const state={x:m.from.x+(m.to.x-m.from.x)*i/32,z:m.from.z+(m.to.z-m.from.z)*i/32}
    for(const near of [false,true])check(draw(state,near),state)
  }
  K.attempt.visited.push(beacon.index)
  for(const [state,near,previous] of [[m.from,false,routeFrame],[own,true,nearby]]){
    const after=draw(state,near)
    assert(!check(after,state)&&!after.aria.toLowerCase().includes('optional'))
    for(const key of ['ownship','destination','spanMeters','targetName','distanceMeters','outside'])
      assert.deepEqual(after[key],previous[key],key+' must not depend on optional waypoint')
    visited++
  }
}
console.log({route,local,offscreen,visited,overlaps,projected})
assert.deepEqual({route,local,offscreen,visited,overlaps},{route:8,local:8,offscreen:8,visited:16,overlaps:0})
