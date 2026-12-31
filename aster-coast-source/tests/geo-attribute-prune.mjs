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
globalThis.location={search:'?geoAttributePrune=off&geoSparseBacking=off'};const terrain=Object.assign(Object.create(Terrain.prototype),{scene:new T.Scene(),mat:new T.MeshBasicMaterial(),map:new Map(),baseTiles:new Map(),baseSectors:[],interactiveLite:true});terrain.buildCoverage();
const {terrainHeight,mappedSurface}=await import('../source-v19/world.js');
const {makeN50ShoreQuery}=await import('../source-v19/shore-overlay.js');
const {makeGeographicScenery}=await import('../source-v19/lofoten-scenery.js');
const shore=makeN50ShoreQuery(),scenery=makeGeographicScenery({roadShoreFloor:(x,z)=>shore.isExactLand(x,z)?.18:-Infinity,height:(x,z)=>shore.shoreGroundHeight(x,z,terrainHeight),land:(x,z)=>shore.isExactLand(x,z)||[1,4].includes(mappedSurface(x,z).kind)||(!mappedSurface(x,z).kind&&terrainHeight(x,z)>.1)});
const obstacleTop=scenery.userData.obstacleTop,surfaceHeight=(x,z)=>terrain.height(x,z);


const oldPacked=compactStaticTree(scenery);globalThis.location.search='?geoAttributePrune=on&geoSparseBacking=off';
const start=performance.now(),candidate=makeGeographicScenery({roadShoreFloor:(x,z)=>shore.isExactLand(x,z)?.18:-Infinity,height:(x,z)=>shore.shoreGroundHeight(x,z,terrainHeight),land:(x,z)=>shore.isExactLand(x,z)||[1,4].includes(mappedSurface(x,z).kind)||(!mappedSurface(x,z).kind&&terrainHeight(x,z)>.1)}),buildMs=performance.now()-start,newPacked=compactStaticTree(candidate);
const meshes=root=>{const a=[];root.traverse(o=>{if(o.isMesh&&!o.isInstancedMesh&&o.geometry?.index)a.push(o)});return a;},old=meshes(scenery),next=meshes(candidate);assert.equal(old.length,next.length);
const keep={far:['position','color','normal'],ao:['position','color'],night:['position','color','geoKind']},removed={},counts={},bytes=a=>Buffer.from(a.buffer,a.byteOffset,a.byteLength);let saved=0,vertices=0,triangles=0,roadQuads=0,checks=0;
function compare(a,b,full=true){const g=a.geometry,h=b.geometry,role=a.material.userData.geoAttributeRole||'full';assert.equal(role,b.material.userData.geoAttributeRole||'full');assert.equal(g.attributes.position.count,h.attributes.position.count);assert.equal(Buffer.compare(bytes(g.index.array),bytes(h.index.array)),0);assert.deepEqual(g.boundingSphere.center.toArray(),h.boundingSphere.center.toArray());assert.equal(g.boundingSphere.radius,h.boundingSphere.radius);assert.deepEqual(a.userData.roadFollowers,b.userData.roadFollowers);
 const expected=keep[role]||Object.keys(g.attributes);assert.deepEqual(Object.keys(h.attributes).sort(),expected.slice().sort());for(const k of expected){const x=g.attributes[k],y=h.attributes[k];assert.equal(x.normalized,y.normalized);assert.equal(x.itemSize,y.itemSize);assert.equal(x.array.constructor,y.array.constructor);assert.equal(Buffer.compare(bytes(x.array),bytes(y.array)),0);checks++;}
 if(full){counts[role]=(counts[role]||0)+1;vertices+=g.attributes.position.count;triangles+=g.index.count/3;for(const x of a.userData.roadFollowers||[])roadQuads+=x.starts.length;for(const k of Object.keys(g.attributes))if(!expected.includes(k)){saved+=g.attributes[k].array.byteLength;removed[role+'.'+k]=(removed[role+'.'+k]||0)+g.attributes[k].array.byteLength;}}
}
for(let i=0;i<old.length;i++)compare(old[i],next[i]);
const {toWorld}=await import('../source-v19/lofoten-terrain.js');const camera=new T.PerspectiveCamera(70,16/9,.1,100000),frames=[];
for(const loc of [[486288,7569949],[438000,7560000],[421000,7539000],[490000,7586000]])for(const quality of ['low','high'])for(const light of ['day','night']){const p=toWorld(...loc);camera.position.set(p.x,terrain.height(p.x,p.z)+45,p.z);camera.lookAt(p.x+20,camera.position.y,p.z+70);camera.updateMatrixWorld(true);scenery.userData.update(camera,quality,light,.4,3,.1,null,terrain);candidate.userData.update(camera,quality,light,.4,3,.1,null,terrain);assert.equal(scenery.userData.visibleSectors,candidate.userData.visibleSectors);assert.equal(scenery.userData.candidateTriangles,candidate.userData.candidateTriangles);assert.deepEqual(scenery.userData.roadFollow,candidate.userData.roadFollow);
for(let i=0;i<old.length;i++){assert.equal(old[i].visible,next[i].visible);if(old[i].visible)compare(old[i],next[i],false);}frames.push({loc,quality,light,visible:scenery.userData.visibleSectors,triangles:scenery.userData.candidateTriangles,roads:scenery.userData.roadFollow});}
console.log(JSON.stringify({pass:true,source:'Actual full bound FDT and OSM scenery. No authored registry in CPU fixture. All retained vertex/index arrays, bounds, road follower records and visible updates exact; Separate actual paired GPU proof is recorded.',meshes:old.length,vertices,triangles,roadQuads,checks,savedBytes:saved,removed,counts,buildMs,oldPacked,newPacked,frames},null,2));
