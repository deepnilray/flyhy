import assert from 'node:assert/strict'
import {drawLines,createMeter} from '../render-meter.js'
const v={renderer:{domElement:{width:640,height:360},info:{render:{triangles:187901,calls:166,frame:24}}},
 terrainDrawStats:{candidates:211328,rejected:42944,ridgeRejected:2304,frame:24}}
const text=drawLines(v)
assert.match(text,/187,901 triangles/)
assert.match(text,/Outside view   40,640/)
assert.match(text,/Behind ridges   2,304/)
assert.match(text,/Terrain saved   20%/)
v.renderer.info.render.frame++
assert(!drawLines(v).includes('2,304'))
assert.equal(drawLines({canvas:{width:800,height:450}}),'Canvas 2D   800 × 450')
createMeter(false)(v,true)
console.log('Live rendering counters and stale-frame guard passed')
