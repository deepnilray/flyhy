import {strict as assert} from 'node:assert'
import {Da as Frustum,ba as Matrix4,nb as Camera,ka as Attribute,oa as Geometry,W as Vector3} from '../chunk-XXI635QI.js'
import {detailRecord,visibleSpan,installTerrainFrustum} from '../terrain-frustum.js'

const n=32,coords=[],idx=[]
for(let i=0;i<=n;i++)for(let j=0;j<=n;j++)coords.push(j*50-800,200*Math.sin(i*.35)*Math.cos(j*.21),i*50-800)
for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const a=y*(n+1)+x,b=a+n+1
  idx.push(a,b,a+1,a+1,b,b+1)
}
for(const edge of [i=>i,i=>i*(n+1)+n,i=>n*(n+1)+n-i,i=>(n-i)*(n+1)]){
  const start=coords.length/3
  for(let i=0;i<=n;i++){
    const j=edge(i)
    coords.push(coords[3*j],coords[3*j+1]-340,coords[3*j+2])
    if(i<n)idx.push(j,start+i,edge(i+1),edge(i+1),start+i,start+i+1)
  }
}
const geometry=new Geometry(),position=new Attribute(new Float32Array(coords),3)
geometry.setAttribute('position',position)
geometry.setIndex(idx)
const material={},mesh={geometry,material,userData:{terrain:{n}},matrixWorld:new Matrix4()}
const cache=new WeakMap(),rec=detailRecord(mesh,cache)
assert.equal(rec.tiles.length,20)
assert.equal(detailRecord(mesh,cache),rec)
const full=new Frustum()
const stats={frame:0,ridgeRejected:0,hiddenTiles:0}
const boxes=rec.tiles.map(t=>t.box)
const fake={intersectsBox:box=>![1,7,17,19].includes(boxes.indexOf(box))}
const blocked=box=>[0,2,6,8,18].includes(boxes.indexOf(box))
let range=visibleSpan(rec,fake,{},blocked,stats,1536)
// Leading rows 0,1,2, trailing skirts 17,18,19 and a narrow internal
// gap. Ignore the gap unless large enough to justify another draw.
assert.equal(range.start,3*12*n)
assert(!range.secondCount)
assert.equal(stats.ridgeRejected,(2*12*n+6*n)/3)
stats.ridgeRejected=0
range=visibleSpan(rec,fake,{},blocked,stats,1000)
assert.equal(range.secondStart,9*12*n)
assert.equal(range.count,3*12*n)
assert.equal(stats.ridgeRejected,(4*12*n+6*n)/3)
position.needsUpdate=true
assert.equal(detailRecord(mesh,cache),null)
assert.notEqual(detailRecord(mesh,cache),rec)
geometry.index.needsUpdate=true
assert.equal(detailRecord(mesh,cache),null)
geometry.setDrawRange(0,6)
assert.equal(detailRecord(mesh,cache),null)
geometry.setDrawRange(0,Infinity)
const camera=new Camera(60,1.6,.4,35000),calls=[]
const renderer={info:{render:{frame:0}},renderBufferDirect(c,s,g,m,o,r){calls.push(r?{...r}:null)}}
const base={mesh:{geometry:new Geometry()}}
const view={camera,renderer,terrain:{baseSectors:[base],mat:material},software:true}
installTerrainFrustum(view)
let kept=0,rejected=0,splits=0
const pt=new Vector3(),matrix=new Matrix4()
for(let i=0;i<128;i++){
  camera.position.set(900*Math.sin(i*.12),260+180*Math.sin(i*.7),900*Math.cos(i*.12))
  camera.rotation.set(.7*Math.sin(i*.2),i*.23,i*.21,'YXZ')
  camera.updateMatrixWorld()
  renderer.info.render.frame++
  calls.length=0
  renderer.renderBufferDirect(camera,null,geometry,material,mesh,null)
  const s=view.terrainDrawStats
  assert.equal(s.detailCandidates,idx.length/3)
  assert.equal(s.detailRejected+s.submitted,idx.length/3)
  assert.equal(s.submitted,calls.reduce((a,c)=>a+c.count/3,0))
  assert(calls.length<=2)
  if(calls.length===2){assert(calls[0].start+calls[0].count<calls[1].start);splits++}
  rejected+=s.detailRejected
  full.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
  for(let j=0;j<idx.length;j+=3){
    if(calls.some(c=>c.start<=j&&c.start+c.count>j)){kept++;continue}
    assert(full.planes.some(plane=>[0,1,2].every(k=>plane.distanceToPoint(pt.fromBufferAttribute(position,idx[j+k]))<0)))
  }
}
assert(kept>0&&rejected>0)
assert.deepEqual([...geometry.index.array],idx)
console.log({cameras:128,rejected,kept,splits})
