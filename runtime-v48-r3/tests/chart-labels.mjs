// Measure rendered chart commands against the strip and aircraft symbols.
// Each field is approached in both directions and from both sides.
import {missions} from './campaign-map-fixture.mjs'
import {r as position} from '../chunk-Z7LI7W3I.js'
import assert from 'node:assert/strict'
const counts={total:0,straight:0,straightOverlaps:0,strip:0,aircraft:0,edge:0}
for (const {field,draw,m} of missions()) {
  for (const near of [false,true]) for (const sideways of [0,320,-320,950,-950]) {
    for (let range=-1200; range<=1200; range+=40) {
      const frame=draw(position(field,sideways,range),near)
      const label=frame.labels.find(l=>l.text===m.to.icao)
      const strip=frame.paths.find(p=>p.style==='#f3e3ad')
      assert(label&&strip)
      const [[x0,y0],[x1,y1]]=strip.line
      const w=label.width/2+3,h=10
      const intersects=(x,y,pad)=>Math.abs(label.x-x)<w+pad&&Math.abs(label.y-y)<h+pad
      let hit=false
      for(let i=0;i<=100;i++){
        if(intersects(x0+(x1-x0)*i/100,y0+(y1-y0)*i/100,strip.width/2)){hit=true;break}
      }
      if(!near&&!sideways){counts.straight++;counts.straightOverlaps+=Number(hit)}
      if(hit)counts.strip++
      if(intersects(...frame.ownship,11))counts.aircraft++
      if(label.x<w||label.x>180-w||label.y<h||label.y>156||intersects(12,12,9))counts.edge++
      counts.total++
    }
  }
}
console.log(counts)
assert.equal(counts.total,4880)
assert.equal(counts.strip+counts.aircraft+counts.edge,0)
