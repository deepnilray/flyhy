import {morphIndices,captureSurface,blendSurface} from './terrain-morph.js';
import {createTerrainSafety} from '../src/data/terrain-safety.js';
import {shareCoarseAttribute,detachSharedCoarseAttributes} from './coarse-terrain-attribute-views.js';
import {compactCoarseSectorRanges} from './coarse-sector-index-updates.js';
import {freezeStaticWorldMeshes} from './static-world-transforms.js';
import {terrainGridTopology} from './terrain-grid-topology.js';
// Region-covering streamed terrain, with stable coarse coverage and nested render detail.
import * as T from './vendor/three.module.min.js';
import {terrainHeight, terrainColor} from './world.js';
import * as terrainGeo from './lofoten-terrain.js';
const {toWorld,toProjected,REGION_BOUNDS}=terrainGeo;
import {DEM_WIDE} from './lofoten-data.js';
import {makeTerrainMaterial,terrainAux} from './terrain-shading.js';
import {packTerrainAttributes,snorm16,unorm8,terrainPixelScale,terrainAABBDistance,terrainTriangleCount,chooseTerrainLOD} from './runtime-render-budget.js';
import {TERRAIN_ERROR_DATA} from './terrain-error-data.js';
const CHUNK=1450,BASE_LEVEL=8,SECTOR_EDGE=3;
// The independent offline survey evaluates the 64-grid DEM lattice against
// the exact 8/16/32-grid triangle surfaces. All error values are upper-rounded
// sampled residuals, not a claim of continuous sub-source photogrammetry.
export const terrainErrorMap=new Map(TERRAIN_ERROR_DATA.map(([x,z,e8,e16,e32,min,max,landGrid,e64=0,maxGrid=64])=>[x+','+z,{errors:{8:e8/10,16:e16/10,32:e32/10,64:e64/10,128:0},min,max,landGrid,maxGrid}]));
export function installTerrainErrorRows(rows){
 if(!Array.isArray(rows)||rows.length!==954)throw Error('Expected 954 full survey rows');
 const next=new Map();
 for(const [x,z,e8,e16,e32,min,max,landGrid,e64=0,maxGrid=64,e128=0,e256=0] of rows){
  if(![x,z,e8,e16,e32,min,max,landGrid,e64,maxGrid,e128,e256].every(Number.isFinite))throw Error('Invalid terrain error row');
  next.set(x+','+z,{errors:{8:e8/10,16:e16/10,32:e32/10,64:e64/10,128:e128/10,256:e256/10},min,max,landGrid,maxGrid});
 }
 if(next.size!==954)throw Error('Duplicate terrain survey rows');
 terrainErrorMap.clear();for(const [k,v] of next)terrainErrorMap.set(k,v);
}

function meshBytes(m){
 if(!m)return 0;const seen=new Set();let bytes=0;const add=a=>{if(a?.buffer&&!seen.has(a.buffer)){seen.add(a.buffer);bytes+=a.buffer.byteLength;}};
 for(const a of Object.values(m.geometry?.attributes||{}))add(a.array);add(m.geometry?.index?.array);
 for(const e of m.userData?.terrain?.borders||[])for(const k of ['heights','normals','colors','auxes'])add(e[k]);return bytes;
}
const byteBudget=(detail,ultra)=>ultra?16*1024*1024:detail==='high'?10*1024*1024:detail==='medium'?8*1024*1024:4*1024*1024;
const triBudget=(detail,ultra)=>ultra?190000:detail==='high'?103000:detail==='medium'?76000:44000;
const errorTarget=(detail,ultra)=>ultra?2.25:detail==='high'?3.1:detail==='medium'?4.25:5.6;

// New western 30m DEM uses a source-scale, cross-smoothed Sobel-like gradient
// for render normals only. The original eastern raster footprint retains its
// exact former ±5m derivatives. Smooth support outside its border avoids seams.
// Vertex elevations, terrainHeight(), collision, roads and LOD positions are untouched.
const oldWideBounds={minE:DEM_WIDE.east,maxE:DEM_WIDE.east+DEM_WIDE.step*(DEM_WIDE.width-1),minN:DEM_WIDE.north-DEM_WIDE.step*(DEM_WIDE.height-1),maxN:DEM_WIDE.north};
const smooth01=x=>{const a=Math.max(0,Math.min(1,x));return a*a*(3-2*a);};
export function terrainRenderGradient(x,z,h=terrainHeight(x,z)){
 const p=toProjected(x,z),b=oldWideBounds,edge=Math.min(p.east-b.minE,b.maxE-p.east,p.north-b.minN,b.maxN-p.north);
 const western=smooth01(-edge/270)*smooth01((h-3)/22),fine=typeof terrainGeo.detailResolutionAt==='function'?1-smooth01((terrainGeo.detailResolutionAt(x,z)-10)/20):0,r=(5+40*western)*(1-fine)+12*fine;
 const w=terrainHeight(x-r,z),e=terrainHeight(x+r,z),n=terrainHeight(x,z-r),s=terrainHeight(x,z+r);
 if(western<.001&&fine<.001)return [(e-w)/(2*r),(s-n)/(2*r)];
 const nw=terrainHeight(x-r,z-r),ne=terrainHeight(x+r,z-r),sw=terrainHeight(x-r,z+r),se=terrainHeight(x+r,z+r);
 const blend=.5*Math.max(western,fine);
 return [((e-w)*(1-blend)+.5*(ne+se-nw-sw)*blend)/(2*r),((s-n)*(1-blend)+.5*(sw+se-nw-ne)*blend)/(2*r)];
}

// A reproducible independent 30m scan of n=8 sea-only tiles found 11 measured
// tiny-island tiles with DEM heights above 1m. Keep their interiors at the
// minimum verified resolution (some 32–64) without inventing coastline or land.
const ISLAND_DETAIL=new Map([['-15,6',16],['-13,10',16],['-13,11',32],['-11,-8',16],['-10,9',32],['-6,7',32],['0,1',32],['0,2',32],['0,4',16],['1,-1',32],['1,7',64]]);
function makeShoreFoam(atmo){
return new T.ShaderMaterial({uniforms:{uTime:atmo.u.uTime,uSun:atmo.u.uSun,uZenith:atmo.u.uZenith,uHorizon:atmo.u.uHorizon,
uTerrainDetail:atmo.u.uWaterDetail},transparent:true,depthWrite:false,side:T.DoubleSide,
vertexShader:`varying vec2 vEdge;varying vec3 vFoamWorld;void main(){vEdge=uv;vFoamWorld=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
fragmentShader:`uniform float uTime,uTerrainDetail;uniform vec3 uSun,uZenith,uHorizon;varying vec2 vEdge;varying vec3 vFoamWorld;
void main(){float range=length(cameraPosition-vFoamWorld),fade=1.-smoothstep(1200.,mix(2500.,4200.,uTerrainDetail),range);
if(fade<.003)discard;
float edge=smoothstep(0.,.24,vEdge.x)*(1.-smoothstep(.67,1.,vEdge.x));
float noise=sin(vFoamWorld.x*.087+vFoamWorld.z*.12)+sin(vFoamWorld.x*.19-vFoamWorld.z*.07);
float lake=1.-smoothstep(.9,1.3,length((vFoamWorld.xz-vec2(-14440.,6350.))/vec2(1240.,1920.)));
float crest=pow(max(.0,.5+.5*sin(14.*vEdge.x+vFoamWorld.x*.055+vFoamWorld.z*.061-uTime*mix(1.3,.45,lake)+noise*.65)),4.);
float dashes=smoothstep(-.66,.48,noise+.27*sin(vFoamWorld.x*.23+vFoamWorld.z*.017));
vec3 col=mix(vec3(.39,.57,.61),vec3(.83,.89,.84),.55+.45*max(0.,uSun.y));
gl_FragColor=vec4(col,edge*fade*dashes*(.20+.54*crest)*mix(1.,.37,lake));
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`});
}


export class Terrain{constructor(scene,atmo,cloudShadows){this.scene=scene;this.shadowEnabled=cloudShadows;this.shadowQuality={value:0};this.shadowPower={value:cloudShadows?1:0};this.map=new Map();this.pending=[];this.cx=NaN;this.cz=NaN;this.detail='high';this.mat=makeTerrainMaterial(atmo,this.shadowQuality,this.shadowPower);this.foam=makeShoreFoam(atmo);this.baseTiles=new Map();this.baseSectors=[];this.baseReady=false;this.morphs=new Map();this.cache=new Map();this.suspended=new Map();this.preemptions=0;this.want=new Map();this.built=0;this.reused=0;this.morphed=0;this.coverageStats={};}
*make(cx,cz,n){
 const step=CHUNK/n,p=[],uv=[],c=[],nn=[],aux=[],hs=new Float32Array((n+1)*(n+1));let max=-Infinity,min=Infinity;
 // Cheap height-only pass discards the open ocean before doing material work.
 for(let j=0;j<=n;j++){for(let i=0;i<=n;i++){const h=terrainHeight(cx*CHUNK+i*step,cz*CHUNK+j*step);hs[j*(n+1)+i]=h;max=Math.max(h,max);min=Math.min(h,min);}yield;}
 if(max<0.01)return null;
 for(let j=0;j<=n;j++){
  for(let i=0;i<=n;i++){
   const x=cx*CHUNK+i*step,z=cz*CHUNK+j*step,h=hs[j*(n+1)+i];
   const [dx,dz]=terrainRenderGradient(x,z,h),l=Math.hypot(dx,1,dz);
   p.push(x,h,z);uv.push(x/48,z/48);nn.push(-dx/l,1/l,-dz/l);c.push(...terrainColor(x,z,h,Math.min(1,Math.hypot(dx,dz))));aux.push(...terrainAux(x,z,h,Math.hypot(dx,dz)));
  }
  yield;
 }
 if(max<0.01)return null;
 const topology=terrainGridTopology(n,this.terrainTopologyCacheEnabled===false?null:(this.terrainTopologyCache??=new Map()));
 const edges=topology.edges,dir=[[0,-1],[1,0],[0,1],[-1,0]];
 const borders=edges.map((indices,d)=>{
  const base=p.length/3,heights=new Float32Array(n+1),normals=new Float32Array((n+1)*3),colors=new Float32Array((n+1)*3),auxes=new Float32Array((n+1)*3);
  for(let i=0;i<=n;i++){
   const id=indices[i];heights[i]=p[id*3+1];normals.set(nn.slice(id*3,id*3+3),i*3);colors.set(c.slice(id*3,id*3+3),i*3);auxes.set(aux.slice(id*3,id*3+3),i*3);
   p.push(p[id*3],p[id*3+1]-340,p[id*3+2]);uv.push(uv[id*2],uv[id*2+1]);nn.push(...nn.slice(id*3,id*3+3));c.push(...c.slice(id*3,id*3+3).map(v=>v*.86));aux.push(...aux.slice(id*3,id*3+3));
   // The exact regular-grid/skirt index sequence is precomputed by topology.
  }
  return{indices,base,heights,normals,colors,auxes,level:n,dx:dir[d][0],dz:dir[d][1]};
 });
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));const packed=packTerrainAttributes(T,nn,c);g.setAttribute('normal',packed.normal);g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setAttribute('color',packed.color);g.setAttribute('terrainAuxData',new T.Float32BufferAttribute(aux,3));g.setIndex(new T.BufferAttribute(topology.index,1));g.computeBoundingSphere();
 const m=new T.Mesh(g,this.mat);m.frustumCulled=true;m.userData.terrain={cx,cz,n,borders,min,max,foam:null,foamReady:false};return m;
}
refreshFoam(m){
 // The old elevation-contour foam crossed the true N50 coastline and looked like white road fragments.
 // Preserve filtered shore-water shading in the sea shader; no inaccurate geometric strips.
 const tile=m.userData.terrain;if(tile.foam){m.remove(tile.foam);tile.foam.geometry.dispose();tile.foam=null;}tile.foamReady=true;
}
stitch(m,forcedLevel=null){
 detachSharedCoarseAttributes(m); // Preserve old separate-sector semantics if ever called on a base mesh.
 const tile=m.userData.terrain,n=tile.n,g=m.geometry,pa=g.attributes.position,na=g.attributes.normal,ca=g.attributes.color,aa=g.attributes.terrainAuxData,p=pa.array,norm=na.array,col=ca.array,aux=aa.array;let changed=false;
 for(const e of tile.borders){const key=(tile.cx+e.dx)+','+(tile.cz+e.dz),other=this.map.has(key)?this.map.get(key):this.baseTiles.get(key),level=forcedLevel??(other?.mesh?Math.min(n,other.n):n);if(e.level===level)continue;const stride=n/level;
  for(let i=0;i<=n;i++){const a=Math.floor(i/stride)*stride,b=Math.min(n,a+stride),t=b===a?0:(i-a)/(b-a),id=e.indices[i]*3,sk=(e.base+i)*3,h=e.heights[a]+(e.heights[b]-e.heights[a])*t;p[id+1]=h;p[sk+1]=h-340;
   for(let k=0;k<3;k++){norm[id+k]=norm[sk+k]=snorm16(e.normals[a*3+k]+(e.normals[b*3+k]-e.normals[a*3+k])*t);const cc=e.colors[a*3+k]+(e.colors[b*3+k]-e.colors[a*3+k])*t;col[id+k]=unorm8(cc);col[sk+k]=unorm8(cc*.86)}for(let k=0;k<3;k++)aux[id+k]=aux[sk+k]=e.auxes[a*3+k]+(e.auxes[b*3+k]-e.auxes[a*3+k])*t;
  }
  e.level=level;changed=true;
 }
 if(changed){pa.needsUpdate=na.needsUpdate=ca.needsUpdate=aa.needsUpdate=true;g.computeBoundingSphere()}
 if(changed||!tile.foamReady)this.refreshFoam(m);return changed;
}
updateEffects(pos,detail){
 const range=detail==='low'?2500:4200;let shown=0,hidden=0;
 for(const o of this.map.values()){
  const foam=o.mesh?.userData.terrain.foam;if(!foam)continue;
  const bounds=foam.geometry.boundingSphere;
  foam.visible=Math.max(0,pos.distanceTo(bounds.center)-bounds.radius)<range;
  if(foam.visible)shown++;else hidden++;
 }
 this.foamStats={shown,hidden};
}
reconcile(cx,cz){for(const[x,z]of[[cx,cz],[cx+1,cz],[cx-1,cz],[cx,cz+1],[cx,cz-1]]){const m=this.map.get(x+','+z)?.mesh;if(m)this.stitch(m)}}
// Build a fixed, real-DEM underlay once for the whole playable region, not just the
// current camera direction. Merged 3×3 sectors share draw calls, while each detailed
// tile atomically masks its section of the underlying index buffer. A 180-degree
// camera turn therefore has zero dependency on new terrain work.
buildCoverage(){
 if(this.baseReady)return;const t0=performance.now();
 this.terrainTopologyCacheEnabled=new URLSearchParams(globalThis.location?.search||'').get('terrainTopologyCache')!=='off';this.terrainTopologyCache=new Map();
 const corners=[];for(const e of[REGION_BOUNDS.minE,REGION_BOUNDS.maxE])for(const n of[REGION_BOUNDS.minN,REGION_BOUNDS.maxN])corners.push(toWorld(e,n));
 const xmin=Math.floor(Math.min(...corners.map(v=>v.x))/CHUNK),xmax=Math.floor(Math.max(...corners.map(v=>v.x))/CHUNK);
 const zmin=Math.floor(Math.min(...corners.map(v=>v.z))/CHUNK),zmax=Math.floor(Math.max(...corners.map(v=>v.z))/CHUNK);
 const query=new URLSearchParams(globalThis.location?.search||''),sectors=new Map(),shareCoarse=query.get('coarseAttributeViews')!=='off';
 this.coarseIndexRanges=query.get('coarseIndexRanges')!=='off';this.coarseDirtySectors=new Set();
 this.coarseIndexStats={dirtySectors:0,legacyBytes:0,requestedRangeBytes:0,copiedElements:0,drawRangeOnly:0};
 let recovered=0,missingKnown=0,coarseSharedAttributeBytes=0;
 for(let cx=xmin;cx<=xmax;cx++)for(let cz=zmin;cz<=zmax;cz++){
  const k=cx+','+cz,row=terrainErrorMap.get(k),initial=this.interactiveLite?(row?.errors[8]>80?16:8):(row?.errors[16]>80?32:row?.errors[8]>80?16:8);
  let n=Math.max(ISLAND_DETAIL.get(k)||BASE_LEVEL,row?.landGrid||BASE_LEVEL,initial);
  function finish(gen){let r=gen.next();while(!r.done)r=gen.next();return r.value}
  let mesh=finish(this.make(cx,cz,n));
  if(!mesh&&row?.max>.05){const previous=n,max=Math.min(256,Math.max(64,row.maxGrid||64));while(!mesh&&n<max){n=Math.min(max,n*2);mesh=finish(this.make(cx,cz,n))}if(mesh&&n>previous)recovered++;if(!mesh)missingKnown++}
  const e={n:BASE_LEVEL,geometryLevel:n,mesh,masked:false,cx,cz};this.baseTiles.set(k,e);
  if(!mesh)continue;
  if(n>BASE_LEVEL)this.stitch(mesh,BASE_LEVEL); // shared coarse edge is exact; interior preserves islet relief.
  const sk=Math.floor(cx/SECTOR_EDGE)+','+Math.floor(cz/SECTOR_EDGE);if(!sectors.has(sk))sectors.set(sk,[]);sectors.get(sk).push(e);
 }
 for(const entries of sectors.values()){
  const attrs=['position','normal','uv','color','terrainAuxData'],g=new T.BufferGeometry();let count=0,icount=0;
  for(const e of entries){e.vertexStart=count;count+=e.mesh.geometry.attributes.position.count;icount+=e.mesh.geometry.index.count;}
  for(const name of attrs){
   const input=entries[0].mesh.geometry.attributes[name],A=input.array.constructor,arr=new A(count*input.itemSize);
   let i=0;for(const e of entries){const a=e.mesh.geometry.attributes[name].array;arr.set(a,i);i+=a.length}const merged=new T.BufferAttribute(arr,input.itemSize,input.normalized);g.setAttribute(name,merged);if(shareCoarse)coarseSharedAttributeBytes+=shareCoarseAttribute(entries,merged,name);
  }
  const original=new (count>65535?Uint32Array:Uint16Array)(icount);let i=0;
  for(const e of entries){e.indexStart=i;const ix=e.mesh.geometry.index.array;for(let j=0;j<ix.length;j++)original[i++]=ix[j]+e.vertexStart;e.indexCount=ix.length;e.compactStart=e.indexStart;}
  const index=new T.BufferAttribute(original.slice(),1).setUsage(T.DynamicDrawUsage);g.setIndex(index);g.computeBoundingSphere();
  const mesh=new T.Mesh(g,this.mat);mesh.frustumCulled=true;mesh.name='Measured DEM permanent coarse terrain sector';
  const sector={entries,mesh,original,dirty:false,count:icount};for(const e of entries)e.sector=sector;
  this.scene.add(mesh);if(new URLSearchParams(globalThis.location?.search||'').get('staticTransforms')!=='off')freezeStaticWorldMeshes(mesh);this.baseSectors.push(sector);
 }
 if(missingKnown>0)throw Error('Terrain safety coverage incomplete: '+missingKnown+' known land tiles missing');
 this.baseReady=true;this.coverageStats={domainTiles:this.baseTiles.size,landTiles:[...this.baseTiles.values()].filter(e=>e.mesh).length,sectors:this.baseSectors.length,baseLOD:BASE_LEVEL,adaptiveIslandTiles:[...this.baseTiles.values()].filter(e=>e.geometryLevel>BASE_LEVEL&&e.mesh).length,surveyTiles:terrainErrorMap.size,recovered,missingKnown,coarseSharedAttributeBytes,buildMs:Math.round(performance.now()-t0)};
}
maskBase(k,masked){
 const e=this.baseTiles.get(k);if(!e?.sector||e.masked===masked)return;
 e.masked=masked;e.sector.dirty=true;if(this.coarseIndexRanges)this.coarseDirtySectors.add(e.sector);
}
flushCoverage(){
 if(this.coarseIndexRanges){
  const dirty=this.coarseDirtySectors;if(!dirty?.size)return;
  for(const s of dirty){s.dirty=false;const work=compactCoarseSectorRanges(s),stats=this.coarseIndexStats;stats.dirtySectors++;stats.legacyBytes+=work.legacyBytes;stats.requestedRangeBytes+=work.rangeBytes;stats.copiedElements+=work.copiedElements;if(!work.rangeBytes)stats.drawRangeOnly++;}
  dirty.clear();return;
 }
 for(const s of this.baseSectors){if(!s.dirty)continue;s.dirty=false;let i=0;const index=s.mesh.geometry.index;
  for(const e of s.entries)if(!e.masked){const a=s.original.subarray(e.indexStart,e.indexStart+e.indexCount);index.array.set(a,i);i+=a.length}
  s.mesh.geometry.setDrawRange(0,i);s.mesh.visible=i>0;index.needsUpdate=true;s.count=i;
 }
}
sampleMesh(mesh,x,z){
 if(!mesh)return terrainHeight(x,z);
 const tile=mesh.userData.terrain,n=tile.n,cx=tile.cx,cz=tile.cz;
 const xx=Math.max(0,Math.min(n,(x-cx*CHUNK)*n/CHUNK)),zz=Math.max(0,Math.min(n,(z-cz*CHUNK)*n/CHUNK)),i=Math.min(n-1,Math.floor(xx)),j=Math.min(n-1,Math.floor(zz)),u=xx-i,v=zz-j,p=mesh.geometry.attributes.position.array,a=j*(n+1)+i,b=a+n+1,h=k=>p[k*3+1];
 return u+v<=1?h(a)*(1-u-v)+h(a+1)*u+h(b)*v:h(b+1)*(u+v-1)+h(a+1)*(1-v)+h(b)*(1-u);
}
cacheBudget(){return byteBudget(this.detail,!!this.ultra);}
evictCache(){
 if(!Number.isFinite(this.cacheBytes))this.cacheBytes=[...this.cache.values()].reduce((n,e)=>n+(e.bytes??meshBytes(e.mesh)),0);
 const limit=this.cacheBudget(),max=this.ultra?64:this.detail==='low'?22:44;
 while(this.cache.size>max||this.cacheBytes>limit){const key=this.cache.keys().next().value,e=this.cache.get(key);if(!e)break;this.cache.delete(key);this.cacheBytes=Math.max(0,this.cacheBytes-(e.bytes??meshBytes(e.mesh)));e.mesh?.geometry.dispose();this.cacheEvictions=(this.cacheEvictions||0)+1;}
}
cacheTile(k,entry){
 if(!entry?.mesh)return;this.evictCache();const cacheKey=k+'|'+entry.n,old=this.cache.get(cacheKey);
 if(old){this.cacheBytes=Math.max(0,this.cacheBytes-(old.bytes??meshBytes(old.mesh)));if(old.mesh!==entry.mesh)old.mesh.geometry.dispose();}
 this.cache.delete(cacheKey);entry.bytes=meshBytes(entry.mesh);this.cache.set(cacheKey,entry);this.cacheBytes+=entry.bytes;this.evictCache();
}
takeCached(k,n){const id=k+'|'+n,e=this.cache.get(id);if(e){this.evictCache();if(this.cache.has(id)){this.cache.delete(id);this.cacheBytes=Math.max(0,this.cacheBytes-(e.bytes??meshBytes(e.mesh)));this.reused++;return e;}}}
cancelMorph(k){
 const a=this.morphs.get(k);if(!a)return;
 blendSurface(a,1);
 // A down-morph still uses the old mesh. Restore its rest shape before rescheduling.
 if(a.kind==='down'){
  const p=a.mesh.geometry.attributes.position;for(let i=0;i<a.ids.length;i++)p.array[a.ids[i]*3+1]=a.from[i];p.needsUpdate=true;
  this.cacheTile(k,a.entry);
 }else{
  const p=a.mesh.geometry.attributes.position;for(let i=0;i<a.ids.length;i++)p.array[a.ids[i]*3+1]=a.to[i];p.needsUpdate=true;
 }
 this.morphs.delete(k);
}
morph(mesh,reference,kind,k,entry){
 if(!mesh||!reference||this.morphs.size>=6)return false;
 detachSharedCoarseAttributes(mesh);
 const n=mesh.userData.terrain.n,p=mesh.geometry.attributes.position,ids=[],from=[],to=[];
 for(let j=1;j<n;j++)for(let i=1;i<n;i++){
  const id=j*(n+1)+i,x=p.array[id*3],y=p.array[id*3+1],z=p.array[id*3+2],h=this.sampleMesh(reference,x,z);
  if(Math.abs(h-y)<.035)continue;
  ids.push(id);from.push(kind==='up'?h:y);to.push(kind==='up'?y:h);if(kind==='up')p.array[id*3+1]=h;
 }
 if(!ids.length)return false;
 const affected=morphIndices(n,ids);
 const motion={mesh,kind,entry,ids:affected,from:Float32Array.from(from),to:Float32Array.from(to),
  surface:captureSurface(mesh,reference,affected),age:0,duration:.36};
 if(kind==='up')blendSurface(motion,0);
 p.needsUpdate=true;this.morphs.set(k,motion);this.morphed++;
 return true;
}
advanceMorphs(dt){
 const d=dt>0?Math.min(dt,.1):.036;
 for(const[k,a]of this.morphs){a.age+=d;let u=Math.min(1,a.age/a.duration);u=u*u*(3-2*u);const p=a.mesh.geometry.attributes.position;
  for(let i=0;i<a.ids.length;i++)p.array[a.ids[i]*3+1]=a.from[i]+(a.to[i]-a.from[i])*u;p.needsUpdate=true;
  blendSurface(a,a.kind==='up'||a.age>=a.duration?u:1-u);
  if(a.age>=a.duration){this.morphs.delete(k);if(a.kind==='down'){// cache original fine geometry, not its temporary coarse morph
    for(let i=0;i<a.ids.length;i++)p.array[a.ids[i]*3+1]=a.from[i];p.needsUpdate=true;
    if(a.entry)this.replaceTile(k,a.entry,false);else this.removeTile(k,false);
    const wish=this.want.get(k);if(wish&&this.map.get(k)?.n!==wish.n&&this.job?.k!==k&&!this.pending.some(([key])=>key===k))this.pending.push([k,wish]);
    else if(!wish&&this.map.has(k))this.removeTile(k,false);
  }}
 }
 this.flushCoverage();
}
replaceTile(k,entry,animate=true){
 const old=this.map.get(k),base=this.baseTiles.get(k),o=entry.mesh,reference=old?.mesh||base?.mesh;
 if(old?.mesh){this.scene.remove(old.mesh);this.cacheTile(k,old)}
 this.map.set(k,entry);this.maskBase(k,!!o);if(o)this.scene.add(o);
 const[cx,cz]=k.split(',').map(Number);this.reconcile(cx,cz);
 if(animate&&o&&reference&&entry.n>(old?.n??BASE_LEVEL))this.morph(o,reference,'up',k,entry);
 this.flushCoverage();
}
removeTile(k,animate=true){
 const old=this.map.get(k),base=this.baseTiles.get(k);
 if(!old)return;
 if(animate&&old.mesh&&base?.mesh&&this.morph(old.mesh,base.mesh,'down',k,null))return;
 if(old.mesh){this.scene.remove(old.mesh);this.cacheTile(k,old)}
 this.map.delete(k);this.maskBase(k,false);const[cx,cz]=k.split(',').map(Number);this.reconcile(cx,cz);this.flushCoverage();
}
// View-state snapshots are supplied by the frame-budget scheduler. The original
// distance ring is only a startup fallback before the first camera exists.
selectViewLOD(camera,detail,{pixelHeight=720,visible=-.05,padded=-.8,fx=0,fz=-1,dx=0,dz=-1,elapsed=.22}={}){
 if(!this.baseReady||!Number.isFinite(this.cx))return;
 camera.updateMatrixWorld?.();
 this.lodClock=(this.lodClock||0)+Math.max(0,elapsed);this.recentLOD??=new Map();
 const frustum=new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
 this.lodView={x:camera.position.x,y:camera.position.y,z:camera.position.z,px:terrainPixelScale(camera.fov,camera.zoom,pixelHeight),frustum,visible,padded,fx,fz,dx,dz,clock:this.lodClock};
 this.applyWant(this.makeWant(detail,this.lodView,true),false);
}
projectedError(o,n=o.n){
 const row=terrainErrorMap.get(o.cx+','+o.cz),v=this.lodView;if(!row||!v)return 0;
 return (row.errors[n]||0)*v.px/terrainAABBDistance(v.x,v.y,v.z,o.cx,o.cz,row.min,row.max,CHUNK);
}
projectedPriority(o){
 const base=this.map.get(o.cx+','+o.cz)?.n??this.baseTiles.get(o.cx+','+o.cz)?.geometryLevel??BASE_LEVEL;
 return Math.log2(1+this.projectedError(o,base)/errorTarget(this.detail,!!this.ultra));
}
makeWant(detail,view=null,hysteresis=true){
 const high=detail!=='low',scale=this.farScale||1,ultra=!!this.ultra,R=Math.max(high?3:2,Math.round((high?(ultra?8:5):3)*scale)),w=new Map(),candidates=[],target=errorTarget(detail,ultra),budget=triBudget(detail,ultra),limit=high?64:32;
 let tris=0,visibleCandidates=0,refinedVisible=0,peakPixels=0,reduced=0,expanded=0,recentKept=0,enhanced=0,peakSelectedPx=0,aboveTarget=0;
 const box=new T.Box3(),extra=view?2:0;
 for(let i=-R-extra;i<=R+extra;i++)for(let j=-R-extra;j<=R+extra;j++){
  const rad=Math.hypot(i,j),d=Math.max(Math.abs(i),Math.abs(j));if(rad>R+extra+.75)continue;
  const cx=this.cx+i,cz=this.cz+j,k=cx+','+cz,base=this.baseTiles.get(k)?.geometryLevel||BASE_LEVEL,row=terrainErrorMap.get(k);
  if(!this.baseTiles.has(k)&&d>1)continue;
  // All immediate neighboring meshes stay at the established contact-safe
  // density, ahead, behind and below. At startup this remains blocking only.
  if(d<=1){let n=d===0&&high?64:32;
   // One enhanced center tile can reach source-scale 11.3m spacing, only when
   // its independently sampled 64-grid error would remain visible. Keep the
   // same full contact ring and never enable this on Low or a plain 30m DEM.
   if(view&&d===0&&high&&row?.maxGrid===128&&detail!=='medium'){
    const ppm=view.px/terrainAABBDistance(view.x,view.y,view.z,cx,cz,row.min,row.max,CHUNK);
    if(row.errors[64]>3&&row.errors[64]*ppm>target*1.18){n=128;enhanced++;}
   }
   if(n>base){w.set(k,{cx,cz,n,priority:Infinity});tris+=terrainTriangleCount(n);}
   if(view&&d===1&&high&&row?.maxGrid===128){
    box.min.set(cx*CHUNK,row.min-8,cz*CHUNK);box.max.set((cx+1)*CHUNK,row.max+8,(cz+1)*CHUNK);
    if(view.frustum.intersectsBox(box)){
     const ppm=view.px/terrainAABBDistance(view.x,view.y,view.z,cx,cz,row.min,row.max,CHUNK),old=this.want.get(k)?.n??n;
     const chosen=chooseTerrainLOD({errors:row.errors,pixelsPerMeter:ppm,target,base:Math.max(n,base),max:64,previous:old,hysteresis});
     if(chosen>n)candidates.push({k,cx,cz,n:chosen,base:Math.max(n,base),score:12+Math.log2(1+row.errors[n]*ppm/target),inView:true,rad,ppm,row,nearUpgrade:true});
    }
   }
   continue;}
  if(!view){if(rad<=R+.75&&16>base)w.set(k,{cx,cz,n:16});continue;}
  if(!row)continue; // sampled 64-grid contains no dry terrain; permanent sea/shore remains.
  const vx=(cx+.5)*CHUNK-view.x,vz=(cz+.5)*CHUNK-view.z,dist=Math.hypot(vx,vz),front=dist?(vx*view.dx+vz*view.dz)/dist:1,lead=dist?(vx*view.fx+vz*view.fz)/dist:1;
  box.min.set(cx*CHUNK,row.min-8,cz*CHUNK);box.max.set((cx+1)*CHUNK,row.max+8,(cz+1)*CHUNK);
  const inView=view.frustum.intersectsBox(box),prewarm=inView||front>=view.padded||lead>=view.padded;
  if(rad>R+.75&&!prewarm)continue;
  if(inView)this.recentLOD?.set(k,view.clock);
  const recent=(view.clock-(this.recentLOD?.get(k)??-999))<1.15;
  const meters=terrainAABBDistance(view.x,view.y,view.z,cx,cz,row.min,row.max,CHUNK),ppm=view.px/meters;
  const old=this.want.get(k)?.n??this.map.get(k)?.n??base,allow=target*(inView?1:prewarm?1.40:2.05);
  // Hysteresis is applied to actual error in pixels, not just world tile rings.
  let chosen=chooseTerrainLOD({errors:row.errors,pixelsPerMeter:ppm,target:allow,base,max:limit,previous:old,hysteresis});
  if(hysteresis&&!inView&&recent&&old>chosen&&old<=limit){chosen=old;recentKept++;}
  if(inView){visibleCandidates++;peakPixels=Math.max(peakPixels,(row.errors[base]||0)*ppm);}
  if(chosen<=base){if(rad<=R+.75&&base<16)reduced++;if(inView){const p=(row.errors[base]||0)*ppm;peakSelectedPx=Math.max(peakSelectedPx,p);if(p>target*1.18)aboveTarget++;}continue;}
  const gain=(row.errors[base]||0)*ppm/allow;
  // A steep visible tile may win higher detail even two rings beyond the
  // traditional radius. Prewarm a wider cone but never outrank contact tiles.
  const score=(inView?5:prewarm?2.4:recent?1.9:0)+Math.log2(1+gain)*1.8-.18*rad+(this.map.has(k)?.24:0);
  candidates.push({k,cx,cz,n:chosen,base,score,inView,rad,ppm,row});
 }
 if(view){
  candidates.sort((a,b)=>b.score-a.score||a.rad-b.rad||a.cx-b.cx||a.cz-b.cz);
  for(const o of candidates){
   const prior=o.nearUpgrade?terrainTriangleCount(o.base):0;let n=o.n;while(n>o.base&&tris+terrainTriangleCount(n)-prior>budget)n/=2;
   if(o.inView){const p=(o.row.errors[Math.max(n,o.base)]||0)*o.ppm;peakSelectedPx=Math.max(peakSelectedPx,p);if(p>target*1.18)aboveTarget++;}
   if(n<=o.base)continue;
   w.set(o.k,{cx:o.cx,cz:o.cz,n,priority:o.score});tris+=terrainTriangleCount(n)-prior;
   if(o.inView)refinedVisible++;if(n>16&&o.rad<=R+.75||o.rad>R+.75)expanded++;
  }
  for(const[k,when]of this.recentLOD||[])if(view.clock-when>3)this.recentLOD.delete(k);
  this.lodStats={mode:'projected-dem-error',targetPx:target,peakSelectedErrorPx:Math.round(peakSelectedPx*10)/10,visibleAboveTarget:aboveTarget,recentKept,enhanced128Tiles:enhanced,pixelScale:Math.round(view.px),visibleCandidates,refinedVisible,peakBaseErrorPx:Math.round(peakPixels*10)/10,baseKept:reduced,expandedDetail:expanded,requestedTriangles:tris,triangleBudget:budget,candidates:candidates.length};
 }else{
  // Retain legacy one-ring hysteresis only before the first view snapshot.
  for(const[k,o] of this.map){const a=(o.mesh?.userData.terrain)||{cx:Number(k.split(',')[0]),cz:Number(k.split(',')[1])},d=Math.max(Math.abs(a.cx-this.cx),Math.abs(a.cz-this.cz)),wish=w.get(k);if(hysteresis&&wish&&wish.n<o.n&&d<=(o.n===64?1:2))wish.n=o.n;else if(hysteresis&&!wish&&d<=R+1)w.set(k,{cx:a.cx,cz:a.cz,n:o.n});}
  this.lodStats={mode:'startup-distance',targetPx:target,requestedTriangles:[...w.values()].reduce((a,o)=>a+terrainTriangleCount(o.n),0),triangleBudget:budget};
 }
 return w;
}
applyWant(w,init=false){
 // A stationary camera's unchanged plan must not cancel jobs/morphs or churn
 // allocations on every scheduling window.
 if(!init&&w.size===this.want.size&&[...w].every(([k,o])=>this.want.get(k)?.n===o.n)){
  for(const[k,o]of w)if(this.map.get(k)?.n!==o.n&&this.job?.k!==k&&!this.morphs.has(k)&&!this.pending.some(([key])=>key===k))this.pending.push([k,o]);return;
 }
 this.want=w;for(const [key,j]of this.suspended)if(w.get(key)?.n!==j.o.n)this.suspended.delete(key);
 for(const[k,m]of this.morphs){const n=w.get(k)?.n??BASE_LEVEL,target=m.kind==='up'?this.map.get(k)?.n:m.entry?.n??BASE_LEVEL;if(n!==target){const max=this.detail==='low'?32:64;if(!(m.kind==='down'&&m.mesh.userData.terrain.n>max&&target<=max))this.cancelMorph(k);}}
 for(const[k,o]of this.map)if(!w.has(k)&&!this.morphs.has(k))this.removeTile(k,!init);
 if(this.job&&w.get(this.job.k)?.n!==this.job.o.n)this.job=null;
 this.pending=[...w.entries()].filter(([k,o])=>k!==this.job?.k&&!this.morphs.has(k)&&(!this.map.has(k)||this.map.get(k).n!==o.n)).sort((a,b)=>Math.hypot(a[1].cx-this.cx,a[1].cz-this.cz)-Math.hypot(b[1].cx-this.cx,b[1].cz-this.cz));
 if(init){while(this.pending.length&&Math.max(Math.abs(this.pending[0][1].cx-this.cx),Math.abs(this.pending[0][1].cz-this.cz))<=1)this.step(Infinity,true,1);this.flushCoverage();}
}
update(x,z,detail,init=false){
 if(!this.baseReady)this.buildCoverage();
 const cx=Math.floor(x/CHUNK),cz=Math.floor(z/CHUNK);if(!init&&cx===this.cx&&cz===this.cz&&detail===this.detail)return;
 const sameQuality=this.detail===detail;this.cx=cx;this.cz=cz;this.detail=detail;this.evictCache();
 this.applyWant(this.makeWant(detail,init?null:this.lodView,sameQuality),init);
}
prioritize(rank){
 if(!this.pending.length)return;
 const rows=this.pending.map(e=>({e,r:rank(e)})).sort((a,b)=>a.r-b.r);this.pending=rows.map(x=>x.e);
 if(this.job&&this.job.o.n<32&&rows[0].r+2.2<rank([this.job.k,this.job.o])){
  const j=this.job;this.suspended.set(j.k,j);this.pending.push([j.k,j.o]);this.job=null;this.preemptions++;
  while(this.suspended.size>4)this.suspended.delete(this.suspended.keys().next().value);
 }
}
step(budgetMs=2,instant=false,maxTiles=24){
 let completed=0;const start=performance.now();
 do{
  if(!this.job&&this.pending.length){
   const[k,o]=this.pending.shift();if(this.want.get(k)?.n!==o.n)continue;
   const cached=this.takeCached(k,o.n);if(cached){this.commitJob(k,cached,instant);completed++;continue;}
   const suspended=this.suspended.get(k);this.suspended.delete(k);this.job=suspended?.o.n===o.n?suspended:{k,o,gen:this.make(o.cx,o.cz,o.n)};
  }
  if(!this.job)break;
  let r=this.job.gen.next();if(!r.done)continue;
  const{k,o}=this.job;this.job=null;this.built++;this.commitJob(k,{n:o.n,mesh:r.value},instant);completed++;
 }while(completed<maxTiles&&performance.now()-start<budgetMs);
 this.flushCoverage();
}
commitJob(k,entry,instant){
 if(!instant&&entry.n<(this.map.get(k)?.n??BASE_LEVEL)&&this.map.get(k)?.mesh&&entry.mesh&&this.morph(this.map.get(k).mesh,entry.mesh,'down',k,entry))return;
 this.replaceTile(k,entry,!instant);
}
renderedBaseHeight(x,z){const k=Math.floor(x/CHUNK)+','+Math.floor(z/CHUNK),a=this.map.get(k)?.mesh?this.map.get(k):this.baseTiles.get(k);return a?.mesh?this.sampleMesh(a.mesh,x,z):-Infinity}
visualHeight(x,z){return Math.max(this.renderedBaseHeight(x,z),this.safety?.sample(x,z)??-Infinity)}
height(x,z){const height=this.visualHeight(x,z);return Number.isFinite(height)?height:terrainHeight(x,z)}
prepareSafety(state,dt=.016,force=false){if(this.baseReady){this.safety??=createTerrainSafety(T,this,terrainHeight,terrainColor,terrainAux);this.safety.update(state,dt,force)}}

coverageInfo(camera){
 let baseVisible=0,baseTriangles=0,masked=0,activeTri=0,activeVisible=0;const fr=new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
 for(const s of this.baseSectors){for(const e of s.entries)if(e.masked)masked++;if(s.mesh.visible&&fr.intersectsObject(s.mesh)){baseVisible++;baseTriangles+=s.count/3}}
 for(const e of this.map.values())if(e.mesh&&fr.intersectsObject(e.mesh)){activeVisible++;activeTri+=e.mesh.geometry.index.count/3}
 return {...this.coverageStats,topologyCache:this.terrainTopologyCacheEnabled?{levels:this.terrainTopologyCache.size,indexBackingBytes:[...this.terrainTopologyCache.values()].reduce((n,v)=>n+v.index.byteLength,0)}:null,coarseIndex:this.coarseIndexRanges?{...this.coarseIndexStats}:null,baseVisible,baseTriangles,masked,activeVisible,activeTriangles:activeTri,liveDetail:this.map.size,pending:this.pending.length,cache:this.cache.size,cacheBytes:this.cacheBytes||0,cacheBudgetBytes:this.cacheBudget(),cacheEvictions:this.cacheEvictions||0,lod:this.lodStats||null,built:this.built,reused:this.reused,morphs:this.morphs.size,morphCount:this.morphed,preemptions:this.preemptions,safety:this.safety?.stats||null};
}
}
