import {ridgePass} from './ridge-visibility.js'
// Permanent DEM tiles are concatenated by buildCoverage. The native Three.js
// sphere test still runs first. This second stage clips the submitted index
// range, without modifying geometry, streaming masks, scene visibility or LOD.
import { Da as Frustum, ba as Matrix4, ia as Box3, W as Vector3 } from './chunk-XXI635QI.js'

export function indexSector(sector) {
  const {geometry}=sector.mesh
  const position=geometry.attributes.position
  if (!position || position.itemSize!==3 || !geometry.index) return null
  const tiles=[], point=new Vector3()
  let end=0
  for (const entry of sector.entries) {
    const first=entry.vertexStart
    const size=entry.mesh.geometry.attributes.position.count
    if (!Number.isInteger(first)||!size||first+size>position.count||
        entry.indexStart!==end||entry.indexCount%3!==0) return null
    // Read the actual post-stitch vertices, including skirt bottoms.
    const box=new Box3()
    for(let i=first;i<first+size;i++) box.expandByPoint(point.fromBufferAttribute(position,i))
    if (!Number.isFinite(box.min.x+box.min.y+box.min.z+box.max.x+box.max.y+box.max.z)) return null
    tiles.push({entry,box:box.expandByScalar(8)})
    end+=entry.indexCount
  }
  if (end!==geometry.index.count) return null
  return {sector,geometry,tiles,position,version:position.version}
}

// Return one span to keep the batching advantage. Disconnected visible runs
// retain intervening tiles. An unrecognized or in-flight layout draws in full.
export function visibleSpan(record,frustum,out,hidden,stats) {
  const {sector,tiles,geometry,position,version}=record
  if (sector.dirty || position.version!==version || geometry.attributes.position!==position ||
      geometry.drawRange.start!==0 || Math.min(geometry.drawRange.count,geometry.index.count)!==sector.count)
    return null
  let offset=0, first=-1, end=0, outerStart=-1, outerEnd=0
  for(let i=0;i<tiles.length;i++) {
    const {entry,box}=tiles[i]
    if(entry.masked) continue
    const next=offset+entry.indexCount
    if(frustum.intersectsBox(box)) {
      if(outerStart===-1) outerStart=offset
      outerEnd=next
      if(!hidden||!hidden(box,stats.frame)){
        if(first===-1) first=offset
        end=next
      }else stats.hiddenTiles++
    }
    offset=next
  }
  if(offset!==sector.count) return null
  out.start=first<0?0:first
  out.count=end-out.start
  if(stats&&outerStart>=0)stats.ridgeRejected+=(outerEnd-outerStart-out.count)/3
  return out
}

export function installTerrainFrustum(view,occlusion=true){
  const {renderer,terrain}=view
  if(!renderer?.renderBufferDirect || !terrain?.baseSectors?.length) return
  const identity=new Matrix4(), records=new WeakMap(), matrix=new Matrix4(), frustum=new Frustum()
  let indexed=0
  for(const sector of terrain.baseSectors){
    const record=indexSector(sector)
    if(record){records.set(sector.mesh,record);indexed++}
  }
  const hidden=occlusion&&view.terrain.map?ridgePass(view,records):null
  const direct=renderer.renderBufferDirect
  const span={start:0,count:0,materialIndex:0}
  const stats={indexed,frame:-1,candidates:0,rejected:0,submitted:0,callsSaved:0,ridgeRejected:0,hiddenTiles:0}
  view.terrainDrawStats=stats
  renderer.renderBufferDirect=function(camera,scene,geometry,material,object,group){
    const rec=records.get(object)
    // Leave shadow, reflection, XR, grouped and substitute-material draws alone.
    if(!rec || camera!==view.camera || camera.isArrayCamera || group!=null ||
       material!==object.material || geometry!==rec.geometry || material.wireframe)
      return direct.apply(this,arguments)
    const frame=this.info.render.frame
    if(stats.frame!==frame) {
      stats.frame=frame
      stats.candidates=stats.submitted=stats.rejected=stats.callsSaved=stats.ridgeRejected=stats.hiddenTiles=0
    }
    matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(object.matrixWorld)
    frustum.setFromProjectionMatrix(matrix,camera.coordinateSystem,camera.reversedDepth)
    const range=visibleSpan(rec,frustum,span,object.matrixWorld.equals(identity)?hidden:null,stats)
    if(!range) return direct.apply(this,arguments)
    stats.candidates+=rec.sector.count/3
    stats.submitted+=range.count/3
    stats.rejected+=(rec.sector.count-range.count)/3
    if(!range.count){stats.callsSaved++;return}
    return direct.call(this,camera,scene,geometry,material,object,range)
  }
}
