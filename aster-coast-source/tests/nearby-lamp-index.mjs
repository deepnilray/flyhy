import assert from 'node:assert/strict';
import * as T from '../source-v19/vendor/three.module.min.js';
import {createNearbyLampIndex} from '../source-v19/nearby-lamp-index.js';
import {makeTownLighting} from '../source-v19/town-lighting.js';
const linear=(lights,pos)=>{let a=null,b=null,da=8100,db=da;for(const p of lights){const dx=p.x-pos.x,dy=p.y+6-pos.y,dz=p.z-pos.z,q=dx*dx+dy*dy+dz*dz;if(q<da){b=a;db=da;a=p;da=q;}else if(q<db){b=p;db=q;}}return{a,b};};
// Duplicate positions, equal distances, cross-cell ties, strict 90 m exclusion,
// sign/zero boundaries, and 3D altitude exclusion. Source order intentionally
// does not match traversal order of the X/Z grid.
const tie=[{x:20,y:-6,z:0},{x:-20,y:-6,z:0},{x:0,y:-6,z:-20},{x:20,y:-6,z:0},{x:1,y:200,z:0},{x:90,y:-6,z:0}];
let out={};const tieIndex=createNearbyLampIndex(tie);tieIndex.query({x:0,y:0,z:0},out);assert.equal(out.a,tie[0]);assert.equal(out.b,tie[1]);
const outside=[{x:90,y:-6,z:0},{x:0,y:84,z:0},{x:0,y:-6,z:-90}];assert.equal(createNearbyLampIndex(outside).query({x:0,y:0,z:0}).a,null);
let seed=12345678;const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const point=(x,y,z)=>({x,y,z,roadX:x+.2,roadZ:z+.2,angle:0});const lights=[...tie.map(p=>point(p.x,p.y,p.z))];
while(lights.length<2543){const town=lights.length%9;lights.push(point((town%3)*4000+(rand()-.5)*1000,rand()*45,(town/3|0)*4000+(rand()-.5)*1000));}
const index=createNearbyLampIndex(lights);let checks=0,total=0,max=0,min=Infinity;const positions=[{x:0,y:0,z:0},{x:-90,y:0,z:-90},{x:90,y:0,z:90},{x:Infinity,y:0,z:0},{x:0,y:NaN,z:0},{x:Number.MAX_VALUE,y:0,z:0}];
for(let i=0;i<12000;i++){const p=lights[(rand()*lights.length)|0];positions.push({x:p.x+(rand()-.5)*400,y:p.y+rand()*300,z:p.z+(rand()-.5)*400});}
const t=performance.now();const expect=positions.map(p=>linear(lights,p));const linearMs=performance.now()-t,t2=performance.now();
for(let i=0;i<positions.length;i++){index.query(positions[i],out);assert.equal(out.a,expect[i].a);assert.equal(out.b,expect[i].b);checks++;total+=out.checked;max=Math.max(max,out.checked);min=Math.min(min,out.checked);}const gridMs=performance.now()-t2;
// Exercise actual lighting update, including ordering, day, dusk, polar,
// moving lights, brightness and landing-light bounce override. Compare the
// existing linear diagnostic path with the new default grid path.
const sectors=new Map();for(const p of lights){const key=Math.floor(p.x/1000)+','+Math.floor(p.z/1000);let list=sectors.get(key);if(!list)sectors.set(key,list=[]);list.push(p);}
const oldGlobal=globalThis.location;globalThis.location={search:'?lampGrid=off'};const base=makeTownLighting(sectors,()=>0);globalThis.location={search:''};const fast=makeTownLighting(sectors,()=>0);if(oldGlobal===undefined)delete globalThis.location;else globalThis.location=oldGlobal;
const capture=root=>{root.updateMatrixWorld(true);return root.children.filter(o=>o.isPointLight).map(o=>({matrix:o.matrixWorld.toArray(),intensity:o.intensity,color:o.color.getHex(),distance:o.distance}));};
for(let i=0;i<250;i++){const camera={position:new T.Vector3(...Object.values(positions[i<3?i:i+4]))},quality=i%2?'low':'high',light=['day','dusk','night','polar'][i%4],bounce=i%5?null:{intensity:22,position:new T.Vector3(4,3,2)};base.userData.update(camera,quality,light,.2,bounce);fast.userData.update(camera,quality,light,.2,bounce);assert.deepEqual(capture(fast),capture(base));assert.equal(fast.userData.stats.visible,base.userData.stats.visible);assert.equal(fast.userData.stats.activeRealLights,base.userData.stats.activeRealLights);}
console.log(JSON.stringify({queries:checks,lamps:lights.length,linearChecks:checks*lights.length,gridChecks:total,maxCandidates:max,minCandidates:min,meanCandidates:total/checks,linearMs,gridMs,exactSelection:true,lightingFramesMatched:250,ties:true,strictRadius:true,scope:'synthetic static lamp locations; actual makeTownLighting dynamic light parity'}));
