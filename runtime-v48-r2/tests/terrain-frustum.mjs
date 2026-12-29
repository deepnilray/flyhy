import assert from 'node:assert/strict'
import {Da as Frustum,ba as Matrix4,nb as Camera,ka as Attribute,oa as Geometry,W as Vector3} from '../chunk-XXI635QI.js'
import {installTerrainFrustum} from '../terrain-frustum.js'
const geometry=new Geometry(), coords=[], entries=[], index=[]
for(let y=0;y<4;y++)for(let x=0;x<5;x++){
  const k=coords.length/3
  entries.push({vertexStart:k,indexStart:index.length,indexCount:6,mesh:{geometry:{attributes:{position:{count:4}}}}})
  const a=x*800-1900,b=700-y*800
  coords.push(a,-300,b,a+800,26,b,a+800,640,b-800,a,0,b-800)
  index.push(k,k+1,k+2,k,k+2,k+3)
}
geometry.setAttribute('position',new Attribute(new Float32Array(coords),3))
geometry.setIndex(index)
let ranges=[]
const material={},mesh={geometry,matrixWorld:new Matrix4(),material}
const sector={mesh,entries,count:index.length}
const camera=new Camera(54,1.7,.42,65000)
const renderer={info:{render:{frame:0}},renderBufferDirect(c,s,g,m,o,r){ranges.push(r?{...r}:null)}}
const view={renderer,camera,terrain:{baseSectors:[sector]}}
installTerrainFrustum(view)
const draw=(c=camera,m=material,g=null)=>{
 ranges=[];renderer.info.render.frame++
 renderer.renderBufferDirect(c,null,geometry,m,mesh,g)
 assert(ranges.length<=1)
 return ranges[0]
}
let submitted=0,candidates=0,inside=0,complete=0
const p=new Vector3(), proj=new Matrix4(),f=new Frustum()
for(let i=0;i<640;i++){
 camera.position.set(200*Math.sin(i),i%700,300*Math.cos(i))
 camera.rotation.set(.85*Math.sin(i*.05),i*.031,i*.17,'YXZ')
 camera.updateMatrixWorld()
 mesh.matrixWorld.makeRotationY(i/335)
 const active=[]
 for(let j=0;j<entries.length;j++){
   const e=entries[j]
   e.masked=(j*23+i)%7===0
   if(!e.masked)active.push(...index.slice(e.indexStart,e.indexStart+6))
 }
 sector.count=active.length
 geometry.index.array.set(active)
 geometry.setDrawRange(0,active.length)
 const prev=[...geometry.index.array],range=draw()
 candidates+=active.length;submitted+=range?.count||0
 assert.deepEqual([...geometry.index.array],prev)
 assert.equal(geometry.drawRange.count,active.length)
 proj.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(mesh.matrixWorld)
 f.setFromProjectionMatrix(proj)
 for(let n=0;n<active.length;n+=3){
   // Independent triangle/plane test. Any triangle not proven outside by
   // a single plane must survive the coarser box rejection.
   if(f.planes.some(plane=>[0,1,2].every(k=>plane.distanceToPoint(p.fromBufferAttribute(geometry.attributes.position,active[n+k]))<0)))continue
   inside++
   assert(range && range.start<=n && n+3<=range.start+range.count)
 }
 if(!range)complete++
}
assert(inside>0&&submitted<candidates)
assert.equal(draw(new Camera()),null)
assert.equal(draw(camera,{}),null)
assert.equal(draw(camera,material,{start:0,count:6}).count,6)
sector.dirty=true;assert.equal(draw(),null);sector.dirty=false
geometry.attributes.position.needsUpdate=true;assert.equal(draw(),null)
console.log({cameras:640,inside,complete,submitted:submitted/3,candidates:candidates/3})
