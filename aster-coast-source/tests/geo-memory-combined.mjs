import {registerHooks} from 'node:module';
registerHooks({load(url,context,next){if(/\.(?:webp|png|jpg|jpeg|gz)(?:\?|$)/i.test(url))return {format:'module',source:'export default '+JSON.stringify(url),shortCircuit:true};return next(url,context)}});
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import * as T from '../source-v19/vendor/three.module.min.js';
import {makeFlightRelease} from '../src/adapters/flight-release.js';
import {bindRenderTerrain} from '../src/data/render-terrain-binding.js';
import {compactStaticTree} from '../source-v19/compact-attributes.js';
import {prepareOsmSource} from '../source-v19/lofoten-osm-data.js';
await prepareOsmSource();
const read=name=>fs.readFile(new URL('../public/'+name,import.meta.url));
const f=makeFlightRelease();await f.prepare({manifest:JSON.parse(await read('data/full-terrain-manifest.json')),pack:new Blob([await read('lofoten10m.fdtpack')]),baseURL:'file:///unused/'});
bindRenderTerrain({rawHeight:f.rawHeight,mappedSurface:f.mappedSurface,detailResolution:f.detailResolution});
const {Terrain,installTerrainErrorRows}=await import('../source-v19/terrain-stream.js');installTerrainErrorRows(JSON.parse(await read('data/full-terrain-errors.json')));
globalThis.location={search:'?geoAttributePrune=on&geoSparseBacking=off'};const terrain=Object.assign(Object.create(Terrain.prototype),{scene:new T.Scene(),mat:new T.MeshBasicMaterial(),map:new Map(),baseTiles:new Map(),baseSectors:[],interactiveLite:true});terrain.buildCoverage();
const {terrainHeight,mappedSurface}=await import('../source-v19/world.js');
const {makeN50ShoreQuery}=await import('../source-v19/shore-overlay.js');
const {makeGeographicScenery}=await import('../source-v19/lofoten-scenery.js');
const shore=makeN50ShoreQuery(),scenery=makeGeographicScenery({roadShoreFloor:(x,z)=>shore.isExactLand(x,z)?.18:-Infinity,height:(x,z)=>shore.shoreGroundHeight(x,z,terrainHeight),land:(x,z)=>shore.isExactLand(x,z)||[1,4].includes(mappedSurface(x,z).kind)||(!mappedSurface(x,z).kind&&terrainHeight(x,z)>.1)});
const obstacleTop=scenery.userData.obstacleTop,surfaceHeight=(x,z)=>terrain.height(x,z);


import {compactImmutableGeoBacking,makeGeoBackingStats} from '../source-v19/immutable-geo-backing.js';
const code=await fs.readFile(new URL('../source-v19/vendor/three.module.min.js',import.meta.url),'utf8'),start=code.indexOf('function Bn(e){const t=new WeakMap;'),end=code.indexOf('const Gn=',start);assert(start>=0&&end>start);
const makeAttributes=new Function('return ('+code.slice(start,end)+')')();
const vendorHash=createHash('sha256').update(code.slice(start,end)).digest('hex');
const bytes=a=>Buffer.from(a.buffer,a.byteOffset,a.byteLength);let expected=null,uploads=0,totalUploaded=0,subUploads=0,maxUpload=0;
const gl={ARRAY_BUFFER:34962,ELEMENT_ARRAY_BUFFER:34963,FLOAT:5126,HALF_FLOAT:5131,UNSIGNED_SHORT:5123,SHORT:5122,UNSIGNED_INT:5125,INT:5124,BYTE:5120,UNSIGNED_BYTE:5121,createBuffer:()=>({}),deleteBuffer(){},bindBuffer(){},bufferData(target,array,usage){assert.equal(Buffer.compare(bytes(array),expected),0);uploads++;totalUploaded+=array.byteLength;maxUpload=Math.max(maxUpload,array.byteLength);},bufferSubData(target,offset,array){assert.equal(offset,0);assert.equal(Buffer.compare(bytes(array),expected),0);subUploads++;}};
function mockUpload(attrs,a,raw){expected=bytes(raw);attrs.update(a,gl.ARRAY_BUFFER);}
const make=()=>makeGeographicScenery({roadShoreFloor:(x,z)=>shore.isExactLand(x,z)?.18:-Infinity,height:(x,z)=>shore.shoreGroundHeight(x,z,terrainHeight),land:(x,z)=>shore.isExactLand(x,z)||[1,4].includes(mappedSurface(x,z).kind)||(!mappedSurface(x,z).kind&&terrainHeight(x,z)>.1)});
const oldPacked=compactStaticTree(scenery);globalThis.location.search='';const tBuild=performance.now(),candidate=make(),buildMs=performance.now()-tBuild,newPacked=compactStaticTree(candidate),stats=candidate.userData.geoBacking;
assert.deepEqual(oldPacked,newPacked);assert(stats.savedBytes>15000000);assert.equal(stats.expansions,0);
const meshes=root=>{const a=[];root.traverse(o=>{if(o.isMesh&&!o.isInstancedMesh&&o.geometry?.index)a.push(o)});return a;},old=meshes(scenery),next=meshes(candidate);assert.equal(old.length,next.length);
const {toWorld}=await import('../source-v19/lofoten-terrain.js');const camera=new T.PerspectiveCamera(70,16/9,.1,100000),frames=[];
for(const loc of [[486288,7569949],[438000,7560000],[421000,7539000]])for(const quality of ['low','high'])for(const light of ['day','night']){const p=toWorld(...loc);camera.position.set(p.x,terrain.height(p.x,p.z)+45,p.z);camera.lookAt(p.x+20,camera.position.y,p.z+70);camera.updateMatrixWorld(true);scenery.userData.update(camera,quality,light,.4,3,.1,null,terrain);candidate.userData.update(camera,quality,light,.4,3,.1,null,terrain);assert.equal(scenery.userData.visibleSectors,candidate.userData.visibleSectors);assert.equal(scenery.userData.candidateTriangles,candidate.userData.candidateTriangles);assert.deepEqual(scenery.userData.roadFollow,candidate.userData.roadFollow);
for(let i=0;i<old.length;i++){assert.equal(old[i].visible,next[i].visible);if(old[i].visible)for(const k of ['position','normal','color','uv'])if(old[i].geometry.attributes[k])assert.equal(Buffer.compare(bytes(old[i].geometry.attributes[k].array),bytes(next[i].geometry.attributes[k].array)),0);}
frames.push({loc,quality,light,visible:scenery.userData.visibleSectors,triangles:scenery.userData.candidateTriangles});}
assert.equal(stats.expansions,0,'CPU simulation/visibility must not read compressed attrs');
const initial={...stats};let attribs=makeAttributes(gl),pairs=0;const tUpload=performance.now();
for(let i=0;i<old.length;i++){const a=old[i].geometry,b=next[i].geometry;assert.equal(Buffer.compare(bytes(a.index.array),bytes(b.index.array)),0);assert.deepEqual(a.boundingSphere.center.toArray(),b.boundingSphere.center.toArray());assert.equal(a.boundingSphere.radius,b.boundingSphere.radius);for(const name of ['geoFacade','geoRoad','geoKind'])if(a.attributes[name]&&b.attributes[name]&&['full'].includes(old[i].material.userData.geoAttributeRole||'full')){const x=a.attributes[name],y=b.attributes[name];assert.equal(x.itemSize,y.itemSize);assert.equal(x.count,y.count);assert.equal(x.normalized,y.normalized);assert.equal(x.version,y.version);mockUpload(attribs,y,x.array);assert.equal(stats.expandedBytes,0);pairs++;}}
const first={...stats},firstUploadMs=performance.now()-tUpload,firstUploads=uploads;
for(let r=0;r<10;r++)for(let i=0;i<old.length;i++)for(const k of ['geoFacade','geoRoad','geoKind'])if(old[i].geometry.attributes[k]&&['full'].includes(old[i].material.userData.geoAttributeRole||'full'))attribs.update(next[i].geometry.attributes[k],gl.ARRAY_BUFFER);
assert.equal(uploads,firstUploads);assert.equal(stats.expansions,first.expansions);assert.equal(stats.expandedBytes,0);
attribs=makeAttributes(gl);const tRestore=performance.now();for(let i=0;i<old.length;i++)for(const k of ['geoFacade','geoRoad','geoKind'])if(old[i].geometry.attributes[k]&&['full'].includes(old[i].material.userData.geoAttributeRole||'full')){mockUpload(attribs,next[i].geometry.attributes[k],old[i].geometry.attributes[k].array);assert.equal(stats.expandedBytes,0);}
const restoreMs=performance.now()-tRestore;assert.equal(uploads,firstUploads*2);assert.equal(stats.expansions,initial.attributes*2);assert.equal(stats.failOpen,0);assert.equal(stats.savedBytes,initial.savedBytes);
// Exact raw -0 and NaN payload, CPU mutation on second read, version update,
// setter fallback, and repeated context restore all retain ordinary semantics.
const raw=new Float32Array(4096),rb=new Uint32Array(raw.buffer);rb[5]=0x80000000;rb[11]=0x7fc12345;rb[29]=0x3f800001;
const makeSynthetic=()=>{const a=new T.BufferAttribute(raw.slice(),4),s=makeGeoBackingStats();assert(compactImmutableGeoBacking(a,s));return {a,s};};
const x=makeSynthetic();mockUpload(makeAttributes(gl),x.a,raw);mockUpload(makeAttributes(gl),x.a,raw);assert.equal(x.s.expansions,2);assert.equal(x.s.expandedBytes,0);
const y=makeSynthetic();const mut=y.a.array;mut[20]=.37;const m=makeAttributes(gl);mockUpload(m,y.a,mut);assert.equal(y.s.failOpen,1);assert.equal(y.a.array,mut);mut[21]=.23;y.a.needsUpdate=true;mockUpload(m,y.a,mut);
const z=makeSynthetic();const mz=makeAttributes(gl);mockUpload(mz,z.a,raw);const zm=z.a.array;zm[24]=.19;z.a.needsUpdate=true;mockUpload(mz,z.a,zm);assert.equal(z.a.array,zm);assert.equal(z.s.failOpen,1);
const w=makeSynthetic(),rep=raw.slice();rep[28]=.67;w.a.array=rep;assert.equal(w.a.array,rep);assert.equal(w.s.failOpen,1);mockUpload(makeAttributes(gl),w.a,rep);
console.log(JSON.stringify({pass:true,vendorWebGLAttributesSHA256:vendorHash,scope:'Actual FDT/OSM world and exact vendored WebGLAttributes code with mock synchronous GL uploads; Separate actual paired GPU proof is recorded. No extra sampler/shader, no GPU array size change.',meshes:old.length,pairs,firstUploadMs,restoreMs,buildMs,initial,first,final:stats,actualVisibilityFrames:frames,steadyFramesNoExtraUploads:10,firstUploads,verifiedUploads:uploads,verifiedSubUploads:subUploads,totalUploaded,maxUpload,synthetic:'signed-zero, NaN payload, setter, direct mutation/version, context restore'},null,2));
