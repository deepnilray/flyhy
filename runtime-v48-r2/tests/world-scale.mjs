import assert from 'node:assert/strict';
import * as m from '../chunk-Z7LI7W3I.js';
import {MAP_SCALE,LEGACY_MAP_SCALE,sourceUnits,physicalMetres,recordedScale,readScaleSave} from '../world-units.js';
assert.equal(MAP_SCALE,1);assert.equal(LEGACY_MAP_SCALE,.6);
for(let v of [0,-1000,10,3000,70000])assert.equal(sourceUnits(v),physicalMetres(v));
for(const field of [m.x,m.p]){
 const start=m.r(field,0,field.runwayLength/2),end=m.r(field,0,-field.runwayLength/2);
 assert(Math.abs(Math.hypot(start.x-end.x,start.z-end.z)-field.runwayLength)<1e-7);
 assert(Math.abs(m.b(field.runwayLength)-(field.id==='airport'?949:1070.9060532627007))<1e-7)
}
const route=Math.hypot(m.x.x-m.p.x,m.x.z-m.p.z);
assert(route>44000&&route<46000); assert.equal(m.b(route),route);
let cases=0;
for(const aircraft of ['prop','jet','concorde'])for(const mode of ['accessible','full']){
 if(aircraft==='concorde'&&mode==='full')continue;
 const a=m.N('coast',aircraft,mode);
 const before=structuredClone(a);
 const dt=1/120;
 m.P(a,{},dt);
 assert(a.phase==='airborne');
 assert(Math.abs((Math.hypot(a.x-before.x,a.z-before.z)-a.dist+before.dist))<1e-5,[aircraft,mode,a.dist-before.dist]);
 assert.equal(a.time-before.time,dt);
 assert(Math.abs(Math.hypot(a.x-before.x,a.z-before.z)/dt-a.groundSpeed)<.2);
 cases++;
}
for(const s of [1,.6])assert.equal(recordedScale(s),s);
for(const s of [null,undefined,'1',0,-.6,.99,Infinity])assert.equal(recordedScale(s),null);
const saved=new Map([['legacy','legacy raw']]);const storage={getItem:k=>saved.has(k)?saved.get(k):null};
assert.equal(readScaleSave(storage,'canonical','legacy'),'legacy raw');assert(!saved.has('canonical'));saved.set('canonical','');
assert.equal(readScaleSave(storage,'canonical','legacy'),'');saved.set('canonical','new raw');saved.set('legacy','late old edit');
assert.equal(readScaleSave(storage,'canonical','legacy'),'new raw');
console.log(JSON.stringify({mapScale:MAP_SCALE,runways:[m.x.runwayLength,m.p.runwayLength],route,kinematicCases:cases}));

// Execute the deployed boundary metric and velocity limiter without reimplementing
// them: extract their contiguous declarations from the exact shipped module.
import fs from 'node:fs';
const source=fs.readFileSync(new URL('../chunk-Z7LI7W3I.js',import.meta.url),'utf8');
const boundary=source.slice(source.indexOf('var Zz=.22313345317671715'),source.indexOf('var G=Math.PI/180'));
const {c7,I7,qz,az,jz,nf,uf}=new Function('MAP_SCALE',boundary+';return {c7,I7,qz,az,jz,nf,uf}')(MAP_SCALE);
const centerE=(jz.minE+jz.maxE)/2,centerN=(jz.minN+jz.maxN)/2;
let boundaryCases=0;
for(const side of ['east','west','north','south'])for(const distance of [900,1000,1200,1700,2400,5000])for(const speed of [30,70,150]){
 const x=side==='east'?jz.maxE-distance:side==='west'?jz.minE+distance:centerE;
 const z=side==='north'?jz.maxN-distance:side==='south'?jz.minN+distance:centerN;
 const world=qz(x-nf,z-uf),out=qz(side==='east'?speed:side==='west'?-speed:0,side==='north'?speed:side==='south'?-speed:0);
 const state={...world,vx:out.x,vz:out.z,heading:Math.atan2(out.x,-out.z),speed};
 const b=c7(state);assert(Math.abs(b.distance-distance)<1e-8);assert.equal(b.guardSource,1000);
 assert(Math.abs(b.seconds-Math.max(0,(distance-1000)/speed))<1e-7);
 const dt=1;
 const limited=I7({...state,dt});
 if(distance>=2600){assert.equal(limited.limited,false);assert.equal(limited.vx,out.x);assert.equal(limited.vz,out.z)}
 if(distance<=1000)assert(Math.hypot(limited.vx,limited.vz)<1e-8);
 if(distance>=1000){
  const next=az(world.x+limited.vx*dt,world.z+limited.vz*dt);
  assert(next.e>=jz.minE+1000-1e-7&&next.e<=jz.maxE-1000+1e-7&&next.n>=jz.minN+1000-1e-7&&next.n<=jz.maxN-1000+1e-7);
 }
 boundaryCases++;
}
console.log(boundaryCases+' four-edge 1:1 boundary distance/seconds/containment cases passed');
