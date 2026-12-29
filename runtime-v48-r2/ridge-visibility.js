// Occlusion against the actual, currently drawn 3D height field. Work in
// world space so this also works during a bank or across heading zero.
// Prove a complete crossing, never infer one from a few horizon samples.
import {x as svolvaer, p as leknes} from './chunk-Z7LI7W3I.js'

export function makeRidge(position,first,n,eye) {
  if(!position || !Number.isInteger(n) || n<2 || position.itemSize!==3 || position.normalized ||
     !Number.isInteger(first) || first<0 || first+(n+1)**2>position.count) return
  const a=position.array, start=3*first, stride=3*(n+1)
  const x=a[start],z=a[start+2],width=a[start+3*n]-x,length=a[start+2+n*stride]-z
  if(!(width>0&&length>0))return
  // Both airfields have shader cutouts for runway asphalt. A gap in a
  // possible blocker invalidates the continuous-surface assumption.
  for(const field of [svolvaer,leknes]){
    if(field.x>x-750 && field.x<x+width+750 && field.z>z-750 && field.z<z+length+750)return
  }
  const dx=x+width*.5-eye.x,dz=z+length*.5-eye.z
  const range2=dx*dx+dz*dz
  if(range2>18500**2)return
  const alongZ=Math.abs(dz)>Math.abs(dx)
  const sign=(alongZ?dz:dx)>0?1:-1
  const step=(alongZ?length:width)/n, side=(alongZ?width:length)/n
  const near=Math.abs(alongZ?dz:dx)-step*n*.5
  if(near<125)return
  const left=alongZ?x-eye.x:z-eye.z
  const row=alongZ?stride:3, column=alongZ?3:stride
  return {eye,alongZ,sign,near,step,side,left,n,a,row:row*sign,column,offset:start+1+(sign<0?row*n:0)}
}

// Compare all rays to the padded target box with a continuous mesh patch.
// At a near cross-section they must ALL be above the grid. At a farther
// cross-section they must ALL be below it. Both sections must fit entirely
// inside this one opaque patch. Between them the grid cannot have a hole.
export function blockedByRidge(box,r){
  const {eye,alongZ,sign,near,step,side,left,n,a,row,column,offset}=r
  const lo=box.min,hi=box.max
  const z0=alongZ?lo.z-eye.z:lo.x-eye.x, z1=alongZ?hi.z-eye.z:hi.x-eye.x
  const d0=sign===1?z0:-z1,d1=sign===1?z1:-z0
  if(d0<=near+step*n+32)return false
  const a0=alongZ?lo.x-eye.x:lo.z-eye.z,a1=alongZ?hi.x-eye.x:hi.z-eye.z
  const minSlope=a0/(a0<0?d0:d1),maxSlope=a1/(a1>0?d0:d1)
  const right=left+side*n
  if(Math.min(minSlope*near,minSlope*(near+n*step))>right ||
     Math.max(maxSlope*near,maxSlope*(near+n*step))<left)return false
  const bottom=lo.y-eye.y,top=hi.y-eye.y
  const low=bottom/(bottom<0?d0:d1),high=top/(top>0?d0:d1)
  let entered=false
  for(let j=0;j<=n;j+=Math.max(1,n>>4)){
    const depth=near+step*j
    const l=minSlope*depth-1,h=maxSlope*depth+1
    if(l<left||h>right){if(entered)return false;continue}
    const from=Math.floor((l-left)/side),to=Math.ceil((h-left)/side)
    const base=offset+row*j
    // Account for all vertices bracketing this interval, even a one-cell
    // notch. An 8 metre guard on each side also excludes grazes.
    const limit=eye.y+depth*(entered?high:low)+(entered?8:-8)
    let fits=true
    for(let k=from;k<=to;k++){
      const y=a[base+k*column]
      if(!(entered?y>limit:y<limit)){fits=false;break}
    }
    if(fits){if(entered)return true;entered=true}
  }
  return false
}

const stationary=m=>m&&m.visible&&m.matrixWorld?.isMatrix4&&m.matrixWorld.equals(identity)
import {ba as Matrix4,W as Vector3} from './chunk-XXI635QI.js'
const identity=new Matrix4()

export function ridgePass(view,records) {
  // Slope buckets index the *candidate blockers* only. Each positive
  // result still requires the exact bounds and grid crossing test.
  const eye=new Vector3(), bins=Array.from({length:256},()=>[])
  const bucket=t=>Math.max(0,Math.min(63,Math.floor(32*(t+1))))
  let frame=-1
  const usable=mesh=>stationary(mesh)&&mesh.material===view.terrain.mat&&mesh.layers.test(view.camera.layers)
  function collect(){
    for(const b of bins)b.length=0
    const {camera,terrain}=view
    const mat=terrain.mat
    if(!camera.isPerspectiveCamera||camera.near>5||!mat||mat.transparent||mat.wireframe||
       !mat.visible||!mat.depthWrite||mat.clippingPlanes?.length||view.renderer.localClippingEnabled)return
    eye.setFromMatrixPosition(camera.matrixWorld)
    function add(p,first,e){
      const meta=e.mesh?.userData?.terrain
      if(!meta||meta.max<40)return
      const ridge=makeRidge(p,first,meta.n,eye)
      if(!ridge)return
      const {left,side,n,near,step,alongZ,sign}=ridge
      const start=(alongZ?0:128)+(sign>0?0:64)
      const right=left+n*side,far=near+n*step
      const lo=bucket(left/(left<0?near:far)),hi=bucket(right/(right>0?near:far))
      for(let k=lo;k<=hi;k++)bins[start+k].push(ridge)
    }
    // Detailed grids can stitch or morph. Use their current live attribute.
    for(const e of terrain.map.values()){
      const mesh=e.mesh
      if(usable(mesh)&&mesh.geometry.drawRange.start===0&&mesh.geometry.drawRange.count>=mesh.geometry.index.count)
        add(mesh.geometry.attributes.position,0,e)
    }
    for(const sector of terrain.baseSectors){
      const rec=records.get(sector.mesh)
      if(!rec||sector.dirty||!usable(sector.mesh)||rec.position.version!==rec.version)continue
      for(const t of rec.tiles)if(!t.entry.masked)add(rec.position,t.entry.vertexStart,t.entry)
    }

  }
  return (box,stamp)=>{
    if(frame!==stamp){frame=stamp;collect()}
    const x=(box.min.x+box.max.x)*.5-eye.x,z=(box.min.z+box.max.z)*.5-eye.z
    if(Math.abs(z)>125){
      const rows=bins[(z<0?64:0)+bucket(x/Math.abs(z))]
      for(const r of rows)if(blockedByRidge(box,r))return true
    }
    if(Math.abs(x)>125){
      const rows=bins[(x<0?192:128)+bucket(z/Math.abs(x))]
      for(const r of rows)if(blockedByRidge(box,r))return true
    }
    return false
  }
}
