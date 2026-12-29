import {ridgePass} from './ridge-visibility.js'
// Permanent DEM tiles are concatenated by buildCoverage. The native Three.js
// sphere test still runs first. This second stage clips the submitted index
// ranges, without modifying geometry, streaming masks, scene visibility or LOD.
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

// Streamed tiles replace coarse sector entries near the plane. Their
// surface indices are row-major, followed by four skirt strips. Read
// actual referenced positions, including stitched edges. Rebuild after
// any vertex/index change. Morphing grids use native culling until stable.
export function detailRecord(mesh,cache){
  const geometry=mesh.geometry,n=mesh.userData?.terrain?.n
  const position=geometry?.attributes?.position,index=geometry?.index
  if(!Number.isInteger(n)||n<4||n>256||!index||!position||position.itemSize!==3||
     index.count!==6*n*(n+4)||geometry.drawRange.start!==0||geometry.drawRange.count<index.count||
     position.count!==(n+1)*(n+5)||geometry.morphAttributes?.position?.length)return null
  let rec=cache.get(geometry)
  if(rec&&rec.position===position&&rec.index===index&&rec.n===n){
    if(rec.version===position.version&&rec.indexVersion===index.version){
      if(rec.tiles)return rec
    }else{
      rec.version=position.version
      rec.indexVersion=index.version
      rec.tiles=null
      return null
    }
  }
  const tiles=[],point=new Vector3()
  // At most 16 surface strips and 4 skirts per tile.
  const rowsPerStrip=Math.ceil(n/16)
  for(let row=0;row<n+4;){
    const rows=row<n?Math.min(rowsPerStrip,n-row):1
    const first=6*n*row,size=6*n*rows
    const box=new Box3()
    for(let i=first;i<first+size;i++)box.expandByPoint(point.fromBufferAttribute(position,index.array[i]))
    if(!Number.isFinite(box.min.x+box.min.y+box.min.z+box.max.x+box.max.y+box.max.z))return null
    tiles.push({entry:{indexCount:size},box:box.expandByScalar(8)})
    row+=rows
  }
  rec={geometry,position,index,n,tiles,sector:{count:index.count},version:position.version,indexVersion:index.version}
  cache.set(geometry,rec)
  return rec
}

// Preserve original draw order. Allow one more span for a large interior
// gap subject to a frame-wide draw budget. Count only skipped indices.
export function visibleSpan(record,frustum,out,hidden,stats,minimumGap=Infinity){
  const {sector,tiles,geometry,position,version}=record
  if (sector.dirty || position.version!==version || geometry.attributes.position!==position ||
      geometry.drawRange.start!==0 || Math.min(geometry.drawRange.count,geometry.index.count)!==sector.count)
    return null
  let offset=0,first=-1,end=0
  let leadingRidge=0,pendingRidge=0,gapStart=0,gapSize=0,gapRidge=0
  for(let i=0;i<tiles.length;i++){
    const {entry,box}=tiles[i]
    if(entry.masked)continue
    const next=offset+entry.indexCount
    if(frustum.intersectsBox(box)){
      if(hidden&&hidden(box,stats.frame)){
        stats.hiddenTiles++
        pendingRidge+=entry.indexCount
      }else{
        if(first<0){
          first=offset
          leadingRidge=pendingRidge
        }else if(offset-end>=minimumGap&&offset-end>gapSize){
          gapStart=end
          gapSize=offset-end
          gapRidge=pendingRidge
        }
        pendingRidge=0
        end=next
      }
    }
    offset=next
  }
  if(offset!==sector.count)return null
  out.start=first<0?0:first
  out.count=(gapSize?gapStart:end)-out.start
  out.secondStart=gapStart+gapSize
  out.secondCount=gapSize?end-out.secondStart:0
  if(stats)stats.ridgeRejected+=(leadingRidge+pendingRidge+gapRidge)/3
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
  const span={start:0,count:0,materialIndex:0},tail={start:0,count:0,materialIndex:0}
  const details=new WeakMap()
  const stats={indexed,frame:-1,candidates:0,rejected:0,submitted:0,callsSaved:0,ridgeRejected:0,hiddenTiles:0,extraCalls:0,detailRejected:0,detailCandidates:0}
  view.terrainDrawStats=stats
  renderer.renderBufferDirect=function(camera,scene,geometry,material,object,group){
    let rec=records.get(object)
    // Leave shadow, reflection, XR, grouped and substitute-material draws alone.
    if(camera!==view.camera || camera.isArrayCamera || group!=null ||
       material!==object.material || geometry!==object.geometry || material.wireframe)
      return direct.apply(this,arguments)
    const detailed=!rec
    if(detailed){
      if(material!==terrain.mat||!object.userData?.terrain||!object.matrixWorld.equals(identity))
        return direct.apply(this,arguments)
      rec=detailRecord(object,details)
    }
    if(!rec||geometry!==rec.geometry)return direct.apply(this,arguments)
    const frame=this.info.render.frame
    if(stats.frame!==frame) {
      stats.frame=frame
      stats.candidates=stats.submitted=stats.rejected=stats.callsSaved=stats.ridgeRejected=stats.hiddenTiles=0
      stats.extraCalls=stats.detailRejected=stats.detailCandidates=0
    }
    matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(object.matrixWorld)
    frustum.setFromProjectionMatrix(matrix,camera.coordinateSystem,camera.reversedDepth)
    const gap=stats.extraCalls<6?3*(view.software?512:1024):Infinity
    const range=visibleSpan(rec,frustum,span,object.matrixWorld.equals(identity)?hidden:null,stats,gap)
    if(!range) return direct.apply(this,arguments)
    stats.candidates+=rec.sector.count/3
    const submitted=(range.count+range.secondCount)/3
    const removed=rec.sector.count/3-submitted
    stats.submitted+=submitted
    stats.rejected+=removed
    if(detailed){
      stats.detailCandidates+=rec.sector.count/3
      stats.detailRejected+=removed
    }
    if(!range.count){stats.callsSaved++;return}
    if(range.secondCount){
      tail.start=range.secondStart
      tail.count=range.secondCount
      stats.extraCalls++
      direct.call(this,camera,scene,geometry,material,object,range)
      return direct.call(this,camera,scene,geometry,material,object,tail)
    }
    return direct.call(this,camera,scene,geometry,material,object,range)
  }
}
