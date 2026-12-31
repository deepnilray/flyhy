import fs from 'node:fs/promises';import assert from 'node:assert/strict';
import {decodeFullTerrain,decodeRidgeResidual} from '../src/data/fdt2.js';
import {toWorld,toProjected} from '../src/data/world-frame.js';
import {makeFlightRelease} from '../src/adapters/flight-release.js';
import {baseLofotenHeight} from '../source-v19/lofoten-terrain.js';
const load=name=>fs.readFile(new URL('../public/'+name,import.meta.url));
const manifest=JSON.parse(await load('data/full-terrain-manifest.json')),pack=await load('lofoten10m.fdtpack');
const f=await decodeFullTerrain({manifest,pack});assert.equal(f.stats.readyTiles,86);assert.equal(f.stats.zeroTiles,118);assert.equal(f.stats.decodedBytes,45337227);
const ridge=await decodeRidgeResidual({manifest:JSON.parse(await load('data/ridge-residual-manifest.json')),pack:await load('data/ridge-residual.gz')});
const bridge=makeFlightRelease();await bridge.prepare({manifest,pack:new Blob([pack]),baseURL:'file:///unused/'});
let worst=0,count=0,differences=0;
const sample=(e,n)=>{const p=toWorld(e,n);const t=toProjected(p.x,p.z);assert(Math.hypot(t.east-e,t.north-n)<1e-7);
 const native=baseLofotenHeight(p.x,p.z)+f.deltaProjected(e,n)+ridge.deltaProjected(e,n),old=bridge.rawHeight(p.x,p.z),error=Math.abs(native-old);worst=Math.max(worst,error);if(error>1e-6)differences++;count++};
let random=39;const next=()=>{random=(Math.imul(random,1664525)+1013904223)>>>0;return random/4294967296};
for(let i=0;i<10000;i++)sample(415215+82770*next(),7528215+59970*next());
for(let i=0;i<2000;i++)sample(490450.5+1999*next(),7581600.5+1999*next());
console.log(JSON.stringify({native:f.stats,comparison:{count,worst,differences},bridge:bridge.terrainInfo()}));
assert.equal(differences,0,'Native source residual not equal to release terrain');
// Actual measured ridge near-path safety patch, not a generated test terrain.
import * as T from '../source-v19/vendor/three.module.min.js';
import {createTerrainSafety,triangleHeight} from '../src/data/terrain-safety.js';
const mat=new T.MeshBasicMaterial,scene=new T.Scene,cache=new Map(),gridSize=64,chunkSize=1450,step=chunkSize/gridSize;
const coarse=(x,z)=>{
 const cx=Math.floor(x/chunkSize),cz=Math.floor(z/chunkSize),key=cx+','+cz;
 let data=cache.get(key);if(!data){data=new Float32Array((gridSize+1)**2);for(let j=0;j<=gridSize;j++)for(let i=0;i<=gridSize;i++)data[j*(gridSize+1)+i]=bridge.surfaceHeight(cx*chunkSize+i*step,cz*chunkSize+j*step);cache.set(key,data)}
 return triangleHeight(data,gridSize,cx*chunkSize,cz*chunkSize,step,x,z);
};
let target=null;
for(let n=7581660;n<7583530;n+=15)for(let e=490510;e<492390;e+=15){
 const p=toWorld(e,n),h=bridge.surfaceHeight(p.x,p.z),gap=h-coarse(p.x,p.z);
 // A measured interior not in transition band.
 const localX=((p.x%240)+240)%240,localZ=((p.z%240)+240)%240;
 if(localX>30&&localX<210&&localZ>30&&localZ<210&&h>100&&(!target||gap>target.gap))target={...p,y:h,gap}
}
assert(target?.gap>25,JSON.stringify(target));
const t={scene,mat,renderedBaseHeight:coarse};
const safety=createTerrainSafety(T,t,bridge.surfaceHeight,()=>[.4,.4,.4],()=>[0,0,0]);
safety.update({x:target.x,z:target.z,y:target.y+30,heading:0,speed:0},.016,true);
assert(safety.stats.built>0);const corrected=safety.sample(target.x,target.z),error=target.y-corrected;
assert(Number.isFinite(corrected)&&error<target.gap*.25,JSON.stringify({target,corrected,error,stats:safety.stats}));
const mesh=[...safety.patches.values()][0].mesh;assert(mesh.geometry.attributes.position.count===61*61&&mesh.geometry.index.count===60*60*6);
console.log('PASS measured ridge safety '+JSON.stringify({originalGap:target.gap,correctedGap:error,active:safety.stats.active,probe:target}));

import * as reference from '../src/adapters/release-physics/chunk-Z7LI7W3I.js';
import {createFullFlightDynamics} from '../src/core/full-flight-dynamics.js';
// Keep the exact historical replay with lateral effects isolated. Exercise
// the production adapter independently on every step with the same inputs.
const historical=createFullFlightDynamics(reference,{lateralAerodynamics:false});
// The corrected Full prop RPM is an instrument/rotor value from the
// actual prop solve rather than the archived throttle estimate. Preserve
// exact equality for every other field, and retain exact jet equality.
const withoutPropDisplay=o=>{const {rpm,propPhase,...physical}=o;return physical};
const compare=(a,b,aircraft)=>{if(aircraft==='prop'){assert.deepEqual(withoutPropDisplay(a),withoutPropDisplay(b));assert(Number.isFinite(b.rpm)&&b.rpm>=0&&b.rpm<5000);assert(Number.isFinite(b.propPhase)&&b.propPhase>=0&&b.propPhase<=Math.PI*2)}else assert.deepEqual(a,b)};
for(const departure of ['airport','leknes','coast','ridge'])for(const aircraft of ['prop','jet']){
 const a=reference.N(departure,aircraft,'full'),b=bridge.spawn({departure,aircraft,mode:'full'});
 compare(a,b,aircraft);
 const live=structuredClone(b),repeat=structuredClone(b);
 for(let i=0;i<120;i++){const input={throttleSet:.72,pitch:.1,roll:.03,wind:{x:2,y:0,z:-1}};reference.P(a,input,1/60);historical.step(b,input,1/60,reference.geometryPolicy);compare(a,b,aircraft);
  bridge.step(live,input,1/60);bridge.step(repeat,input,1/60);
  assert.deepEqual(live,repeat);
  assert.equal(live.phase,a.phase);
  assert(Math.hypot(live.x-a.x,live.z-a.z,live.y-a.y)<3);
  if(a.phase!=='airborne')compare(a,live,aircraft);
 }
}
console.log('PASS integrated editable full solver 960 exact historical comparisons and 960 deterministic current replay pairs (prop display values separately bounded)');
