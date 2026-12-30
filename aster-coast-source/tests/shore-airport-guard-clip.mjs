import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import * as T from '.../source-v19/vendor/three.module.min.js';
import {makeFlightRelease} from '../src/adapters/flight-release.js';
import {bindRenderTerrain} from '../src/data/render-terrain-binding.js';
import {makeN50Shore} from '../source-v19/shore-overlay.js';
import {clipOutsideAirportGuard,planarArea} from '../source-v19/shore-airport-guard-clip.js';
const read=n=>fs.readFile(new URL('../public/'+n,import.meta.url));const f=makeFlightRelease();await f.prepare({manifest:JSON.parse(await read('data/full-terrain-manifest.json')),pack:new Blob([await read('lofoten10m.fdtpack')]),baseURL:'file:///unused/'});bindRenderTerrain({rawHeight:f.rawHeight,mappedSurface:f.mappedSurface,detailResolution:f.detailResolution});
const {terrainHeight,terrainColor}=await import('.../source-v19/world.js');
const mat=new T.MeshBasicMaterial({vertexColors:true});globalThis.location={search:'?shoreGuardClip=off'};const baseline=makeN50Shore(T,mat,{height:terrainHeight,color:terrainColor});globalThis.location.search='?shoreGuardClip=on';const candidate=makeN50Shore(T,mat,{height:terrainHeight,color:terrainColor});
assert.equal(baseline.children.length,candidate.children.length);
const bytes=a=>Buffer.from(a.buffer,a.byteOffset,a.byteLength),vertex=(p,id)=>({x:p.getX(id),z:p.getZ(id)});
let faces=0,oldPrefix=0,newTriangles=0,removed=0,baseCrossings=0,newCrossings=0,baseInside=0,newInside=0,areaOutsideGain=0,checks=0;
const areaMesh=g=>{const p=g.attributes.position,i=g.index.array;let area=0,inside=0,cross=0;for(let j=0;j<i.length;j+=3){let t=[vertex(p,i[j]),vertex(p,i[j+1]),vertex(p,i[j+2])];area+=planarArea(t);let cut=clipOutsideAirportGuard(t);if(cut){cross++;inside+=cut.insideArea;}}return {area,inside,cross};};
for(let j=0;j<baseline.children.length;j++){const a=baseline.children[j].geometry,b=candidate.children[j].geometry;
 for(const [k,v]of Object.entries(a.attributes)){const w=b.attributes[k];assert.equal(v.array.constructor,w.array.constructor);assert.equal(v.itemSize,w.itemSize);assert.equal(Buffer.compare(bytes(v.array),bytes(w.array.subarray(0,v.array.length))),0);checks++;}oldPrefix+=a.attributes.position.count;
 const expected=[];for(let i=0;i<a.index.count;i+=3){const ids=[a.index.array[i],a.index.array[i+1],a.index.array[i+2]],p=a.attributes.position,t=ids.map(k=>vertex(p,k));if(clipOutsideAirportGuard(t)){removed++;continue;}expected.push(...ids);}assert.deepEqual(Array.from(b.index.array.subarray(0,expected.length)),expected);faces+=expected.length/3;newTriangles+=(b.index.count-expected.length)/3;
 const x=areaMesh(a),y=areaMesh(b);baseCrossings+=x.cross;baseInside+=x.inside;newCrossings+=y.cross;newInside+=y.inside;areaOutsideGain+=y.area-y.inside-(x.area-x.inside);
}
assert.equal(removed,1);assert.equal(newCrossings,0);assert(newInside<1e-6);assert(baseInside>42&&baseInside<43);assert(areaOutsideGain>40340&&areaOutsideGain<40350);
const st=candidate.userData.stats.guardClip;assert.equal(st.removedTriangles,removed);assert.equal(st.addedTriangles,newTriangles);
let randomCases=0,maxAreaError=0,maxBaryError=0,seed=111,r=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
for(let i=0;i<5000;i++){const triangle=Array.from({length:3},()=>({x:r()*300-150,z:r()*1500-750})),c=clipOutsideAirportGuard(triangle);if(!c)continue;const err=Math.abs(planarArea(triangle)-c.insideArea-c.outsideArea);maxAreaError=Math.max(maxAreaError,err);assert(err<1e-6);for(const poly of c.polygons)for(const v of poly){assert(!(v.x>-43+1e-8&&v.x<43-1e-8&&v.z>-490+1e-8&&v.z<490-1e-8));const x=v.weights.reduce((a,w,j)=>a+w*triangle[j].x,0),z=v.weights.reduce((a,w,j)=>a+w*triangle[j].z,0);maxBaryError=Math.max(maxBaryError,Math.abs(x-v.x),Math.abs(z-v.z));assert(Math.abs(x-v.x)<1e-8&&Math.abs(z-v.z)<1e-8);}randomCases++;}
console.log(JSON.stringify({pass:true,scope:'Actual N50 geometry and bound 10m DEM; candidate preserves original vertex/normal/color/UV/aux prefix byte-exact, all uncut index order, no positive area in guard. Browser visual/triangle performance pending.',baseline:baseline.userData.stats,candidate:candidate.userData.stats,oldPrefix,checks,faces,newTriangles,removed,baseCrossings,newCrossings,baseInside,newInside,areaOutsideGain,randomCases,maxAreaError,maxBaryError},null,2));
