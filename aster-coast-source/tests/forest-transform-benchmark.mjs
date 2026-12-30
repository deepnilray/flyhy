import {registerHooks} from 'node:module';
registerHooks({load(url,context,next){if(/\.(?:webp|png|jpg|jpeg|gz)(?:\?|$)/i.test(url))return {format:'module',source:'export default '+JSON.stringify(url),shortCircuit:true};return next(url,context)}});
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import * as T from '../source-v19/vendor/three.module.min.js';
import {makeFlightRelease} from '../src/adapters/flight-release.js';
import {bindRenderTerrain} from '../src/data/render-terrain-binding.js';
import {createForestTransformStore} from '../source-v19/forest-transform-store.js';
const read=name=>fs.readFile(new URL('../public/'+name,import.meta.url));
const f=makeFlightRelease();await f.prepare({manifest:JSON.parse(await read('data/full-terrain-manifest.json')),pack:new Blob([await read('lofoten10m.fdtpack')]),baseURL:'file:///unused/'});
bindRenderTerrain({rawHeight:f.rawHeight,mappedSurface:f.mappedSurface,detailResolution:f.detailResolution});
const {Terrain,installTerrainErrorRows}=await import('../source-v19/terrain-stream.js');installTerrainErrorRows(JSON.parse(await read('data/full-terrain-errors.json')));
globalThis.location={search:''};const terrain=Object.assign(Object.create(Terrain.prototype),{scene:new T.Scene(),mat:new T.MeshBasicMaterial(),map:new Map(),baseTiles:new Map(),baseSectors:[],interactiveLite:true});terrain.buildCoverage();
const {terrainHeight,mappedSurface}=await import('../source-v19/world.js');
const {makeN50ShoreQuery}=await import('../source-v19/shore-overlay.js');
const {prepareOsmSource}=await import('../source-v19/lofoten-osm-data.js');await prepareOsmSource();
const {makeGeographicScenery}=await import('../source-v19/lofoten-scenery.js');
const shore=makeN50ShoreQuery(),scenery=makeGeographicScenery({roadShoreFloor:(x,z)=>shore.isExactLand(x,z)?.18:-Infinity,height:(x,z)=>shore.shoreGroundHeight(x,z,terrainHeight),land:(x,z)=>shore.isExactLand(x,z)||[1,4].includes(mappedSurface(x,z).kind)||(!mappedSurface(x,z).kind&&terrainHeight(x,z)>.1)});
const obstacleTop=scenery.userData.obstacleTop,surfaceHeight=(x,z)=>terrain.height(x,z);
const {forestCandidates,makeLofotenForest}=await import('../source-v19/lofoten-forest.js');

const locations=[];function chooseLocations(){const {buckets,totals}=forestCandidates({obstacleTop});assert(totals.trees>50000);const records=[...buckets.values()].flatMap(b=>[b.birch,b.spruce]).filter(x=>x.length).sort((a,b)=>b.length-a.length);for(const rows of records){const t=rows[Math.floor(rows.length/2)];if(locations.every(q=>Math.hypot(q.x-t.x,q.z-t.z)>5500))locations.push({x:t.x,y:t.y,z:t.z});if(locations.length===12)break;}}chooseLocations();assert.equal(locations.length,12);
const mode=process.argv[2];assert(['on','off'].includes(mode));globalThis.location={search:'?forestTransforms='+mode};global.gc?.();
const before=process.memoryUsage(),start=performance.now(),g=makeLofotenForest({obstacleTop,surfaceHeight}),buildMs=performance.now()-start;global.gc?.();const afterBuild=process.memoryUsage();
const camera=new T.PerspectiveCamera(70,16/9,.1,100000),terrainState={terrain,revision:0,morphing:false};let frame=0;
const run=()=>{let out=[];for(const t of [...locations,locations[0],locations[1]])for(const quality of ['low','medium','high'])for(const heading of [0,Math.PI]){camera.position.set(t.x+100*Math.cos(heading),surfaceHeight(t.x,t.z)+35,t.z+120*Math.cos(heading));camera.lookAt(t.x,t.y+4,t.z);camera.updateMatrixWorld(true);const started=performance.now();g.userData.update(camera,quality,frame++*.1,terrainState);out.push({quality,ms:performance.now()-started,visible:g.userData.stats.visible});}return out;};
const warm=run();let rounds=[];for(let i=0;i<3;i++){global.gc?.();rounds.push(run());}
const t=locations[0];camera.position.set(t.x+100,surfaceHeight(t.x,t.z)+35,t.z+120);camera.lookAt(t.x,t.y+4,t.z);camera.updateMatrixWorld(true);g.userData.update(camera,'low',frame++*.1,terrainState);const stableStart={...g.userData.stats.transforms};let stationary=[];for(let i=0;i<120;i++){const start=performance.now();g.userData.update(camera,'low',frame++*.1,terrainState);stationary.push(performance.now()-start);}
const stableEnd={...g.userData.stats.transforms};const sorted=a=>a.slice().sort((a,b)=>a-b),summ=a=>({n:a.length,p50:sorted(a)[Math.floor((a.length-1)*.5)],p95:sorted(a)[Math.floor((a.length-1)*.95)],p99:sorted(a)[Math.floor((a.length-1)*.99)],max:Math.max(...a)});
const all=rounds.flat(),byQuality=Object.fromEntries(['low','medium','high'].map(q=>[q,summ(all.filter(x=>x.quality===q).map(x=>x.ms))]));global.gc?.();const afterUpdates=process.memoryUsage();
console.log(JSON.stringify({mode,trees:g.userData.totals.trees,locations,buildMs,before,afterBuild,afterUpdates,transforms:stableEnd,warm:summ(warm.map(x=>x.ms)),byQuality,all:summ(all.map(x=>x.ms)),stationary:summ(stationary),stationaryTransformWrites:{start:stableStart.directRows,end:stableEnd.directRows},rounds:rounds.map(r=>summ(r.map(x=>x.ms))),scope:'One actual forest per independent Node process; actual bound terrain, obstacles and camera churn. Explicit GC between rounds only. CPU-only and no authored asset renderer.'},null,2));
g.userData.dispose();
