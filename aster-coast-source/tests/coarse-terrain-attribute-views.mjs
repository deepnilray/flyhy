import {registerHooks} from 'node:module';
// CPU-only geometry fixture: Vite's static image URL imports are not decoded or sampled by terrain mesh construction.
registerHooks({load(url,context,next){if(/\.(?:webp|png|jpg|jpeg|gz)(?:\?|$)/i.test(url))return {format:'module',source:'export default '+JSON.stringify(url),shortCircuit:true};return next(url,context)}});
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import * as T from '../source-v19/vendor/three.module.min.js';
import {makeFlightRelease} from '../src/adapters/flight-release.js';
import {bindRenderTerrain} from '../src/data/render-terrain-binding.js';
import {shareCoarseAttribute,detachSharedCoarseAttributes} from '../source-v19/coarse-terrain-attribute-views.js';
const read=name=>fs.readFile(new URL('../public/'+name,import.meta.url));
const flight=makeFlightRelease(),manifest=JSON.parse(await read('data/full-terrain-manifest.json')),pack=await read('lofoten10m.fdtpack');
await flight.prepare({manifest,pack:new Blob([pack]),baseURL:'file:///unused/'});
bindRenderTerrain({rawHeight:flight.rawHeight,mappedSurface:flight.mappedSurface,detailResolution:flight.detailResolution});
const {Terrain,installTerrainErrorRows}=await import('../source-v19/terrain-stream.js');
installTerrainErrorRows(JSON.parse(await read('data/full-terrain-errors.json')));
globalThis.location={search:'?coarseAttributeViews=off'};
const terrain=Object.assign(Object.create(Terrain.prototype),{scene:new T.Scene(),mat:new T.MeshBasicMaterial(),map:new Map(),baseTiles:new Map(),baseSectors:[],interactiveLite:true});
terrain.buildCoverage();
assert.equal(terrain.coverageStats.missingKnown,0);
const names=['position','normal','uv','color','terrainAuxData'];
const meshes=terrain.baseSectors.flatMap(s=>[s.mesh,...s.entries.map(e=>e.mesh)]);
const attrs=meshes.flatMap(m=>names.map(name=>m.geometry.attributes[name]));
const bytes=()=>[...new Set(attrs.map(a=>a.array.buffer))].reduce((n,b)=>n+b.byteLength,0);
const hashOf=(ms,as)=>{const h=createHash('sha256');for(const a of as){h.update(Buffer.from(a.array.buffer,a.array.byteOffset,a.array.byteLength));}for(const m of ms)h.update(Buffer.from(m.geometry.index.array.buffer,m.geometry.index.array.byteOffset,m.geometry.index.array.byteLength));return h.digest('hex')};const hash=()=>hashOf(meshes,attrs);
const meta=attrs.map(a=>[a.count,a.itemSize,a.normalized,a.array.constructor,a.version]);
const samples=terrain.baseSectors.flatMap(s=>s.entries.map(e=>[e,terrain.sampleMesh(e.mesh,e.cx*1450+417,e.cz*1450+701)]));
const first=bytes(),before=hash();let claimed=0;
for(const s of terrain.baseSectors)for(const name of names)claimed+=shareCoarseAttribute(s.entries,s.mesh.geometry.attributes[name],name);
const after=bytes();assert.equal(first-after,claimed);assert.equal(hash(),before);
for(let i=0;i<attrs.length;i++){const a=attrs[i];assert.deepEqual([a.count,a.itemSize,a.normalized,a.array.constructor,a.version],meta[i])}
for(const [e,y] of samples)assert.equal(terrain.sampleMesh(e.mesh,e.cx*1450+417,e.cz*1450+701),y);
let aliased=0;
for(const s of terrain.baseSectors)for(const e of s.entries)for(const name of names){const a=e.mesh.geometry.attributes[name],merged=s.mesh.geometry.attributes[name];assert.equal(a.array.buffer,merged.array.buffer);assert.equal(a.array.byteOffset,merged.array.byteOffset+e.vertexStart*a.itemSize*a.array.BYTES_PER_ELEMENT);aliased++}
const e=terrain.baseSectors[0].entries[0],merged=terrain.baseSectors[0].mesh.geometry.attributes.position,base=e.mesh.geometry.attributes.position,index=e.vertexStart*base.itemSize+1,y=base.array[1],prior=merged.array[index];
assert(detachSharedCoarseAttributes(e.mesh)>0);base.array[1]=y+1;assert.equal(merged.array[index],prior);base.array[1]=y;assert.equal(hash(),before);
// Exercise the actual production build hook separately (not merely the helper).
globalThis.location={search:''};const production=Object.assign(Object.create(Terrain.prototype),{scene:new T.Scene(),mat:new T.MeshBasicMaterial(),map:new Map(),baseTiles:new Map(),baseSectors:[],interactiveLite:true});
production.buildCoverage();const prodMeshes=production.baseSectors.flatMap(s=>[s.mesh,...s.entries.map(e=>e.mesh)]),prodAttrs=prodMeshes.flatMap(m=>names.map(name=>m.geometry.attributes[name]));
assert.equal(hashOf(prodMeshes,prodAttrs),before);assert.equal(production.coverageStats.coarseSharedAttributeBytes,claimed);assert.equal([...new Set(prodAttrs.map(a=>a.array.buffer))].reduce((n,b)=>n+b.byteLength,0),after);
console.log(JSON.stringify({actualProductionHook:true,landTiles:terrain.coverageStats.landTiles,sectors:terrain.baseSectors.length,attributesAliased:aliased,baselineBackingBytes:first,sharedBackingBytes:after,removedDuplicateBytes:first-after,digest:before,samples:samples.length,copyOnWritePreserved:true}));
