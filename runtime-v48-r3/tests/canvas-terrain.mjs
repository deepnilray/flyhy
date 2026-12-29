// Replay the two Canvas visibility paths and verify every projected quad
// whose screen bounds intersect the viewport. No browser or npm dependency.
import {strict as assert} from 'node:assert'
import {createCanvasTerrain} from '../canvas-terrain.js'
import {drawLines} from '../render-meter.js'
let heightCalls=0,coverCalls=0
const deps=[
 (x,z)=>{heightCalls++;return 340+610*Math.sin(x*.002)*Math.cos(z*.004)},
 (x,z)=>{coverCalls++;return z>2300&&x<180?{lake:110,kind:3}:{lake:null,kind:1}},
 (x,z,y,slope)=>[slope,.24,y>7?.36:.15],
 (a,b,x)=>Math.min(1,Math.max(0,(x-a)/(b-a)))
]
const reference=createCanvasTerrain(...deps,false)
const clipped=createCanvasTerrain(...deps,true)
let submitted=0,removed=0,checks=0,examples=0
function capture(renderer,w,h,state,origin,scale){
 const paths=[]
 let path
 const c=Math.cos(state.roll*.18),s=Math.sin(state.roll*.18)
 const ctx={
   beginPath(){path=[]},moveTo(x,y){this.lineTo(x,y)},
   lineTo(x,y){path.push([w/2+c*x-s*y,origin+s*x+c*y])},closePath(){},
   fill(){paths.push({key:[this.fillStyle,...path.flat()].join(';'),path})}
 }
 heightCalls=coverCalls=0
 const stats=renderer(ctx,state,w,h,origin,Math.sin(state.heading),Math.cos(state.heading),checks%3===0,checks%3===1,scale)
 assert.equal(heightCalls,stats.samples)
 assert.equal(coverCalls,stats.samples)
 assert.equal(paths.length,stats.quads)
 assert.equal(stats.samples+stats.skipped,1032)
 return {paths,stats}
}
for(const [w,h] of [[1280,720],[667,320],[500,812],[2048,560]])for(let i=0;i<60;i++){
  const state={x:140*Math.sin(i),y:i%3===0?13:831,z:-i*13,heading:i*.61,roll:i?(i-30)*Math.PI/30:0}
  const origin=h*(.5+.48*Math.sin(i*.36)),scale=.22+(i%7)*.17
  const all=capture(reference,w,h,state,origin,scale)
  const cut=capture(clipped,w,h,state,origin,scale)
  const ordered=new Set(cut.paths.map(e=>e.key))
  assert.deepEqual(all.paths.filter(e=>ordered.has(e.key)),cut.paths)
  for(const {key,path} of all.paths){
    if(ordered.has(key))continue
    // Separating-axis proof for each removed quad (axis-aligned bounds
    // alone are too loose for a banked camera).
    const corners=[[0,0],[0,h],[w,h],[w,0]]
    const axes=[[1,0],[0,1],[Math.cos(state.roll*.18),Math.sin(state.roll*.18)],[-Math.sin(state.roll*.18),Math.cos(state.roll*.18)]]
    assert(axes.some(([x,y])=>{
      const project=([a,b])=>a*x+b*y
      const quad=path.map(project),view=corners.map(project)
      return Math.max(...quad)<Math.min(...view)||Math.min(...quad)>Math.max(...view)
    }))
    removed++
  }
  if(!i&&w===1280){
    assert.equal(cut.stats.samples,792)
    assert.match(drawLines({canvas:{width:w,height:h},terrainDrawStats:cut.stats}),/240 \/ 1,032/)
    examples++
  }
  submitted+=cut.paths.length
  checks++
}
assert(examples&&removed>0&&submitted>0)
console.log({checks,removed,submitted})
