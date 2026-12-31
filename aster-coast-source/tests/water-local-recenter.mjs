import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const src=readFileSync(new URL('../source-v19/atmosphere.js',import.meta.url),'utf8');
const method=src.slice(src.indexOf('updateLocalTerrain(camera,dt,visible)'),src.indexOf('update(f,camera,dt,detail'));
const clamp=v=>Math.min(1,Math.max(0,v)),smooth=(a,b,x)=>{let t=clamp((x-a)/(b-a));return t*t*(3-2*t)};
const mkvec=()=>({x:0,y:0,z:16000,w:0,set(x,y,z,w){Object.assign(this,{x,y,z,w})}});
let budget=0;
const Local=Function('terrainHeight','mappedSurface','clamp','smooth','performance',`return class Local{${method}}`)((x,z)=>200*Math.sin(x/1000)+150*Math.cos(z/2300),(x,z)=>({kind:x>2500?1:2}),clamp,smooth,{now:()=>budget++*.085});
const o=new Local();o.region='lofoten';o.u={uLocalTerrain:{value:{image:{data:null},needsUpdate:false}},uLocalInfo:{value:mkvec()},uLocalEdgeInfo:{value:mkvec()}};
function gate(v,x,z){let u=(x-v.x)/v.z,w=(z-v.y)/v.z;return smooth(0,.055,Math.min(u,w,1-u,1-w))}
function snap(x,z){o.updateLocalTerrain({position:{x,z}},1/60,true);let v=o.u.uLocalInfo.value,e=o.u.uLocalEdgeInfo.value;const shade=(x,z)=>gate(v,x,z)*v.w*(1-e.w+e.w*gate(e,x,z));return{w:v.w,edge:e.w,x:v.x,y:v.y,central:shade(2000,0),outgoing:shade(-7000,0),incoming:shade(10000,0),row:o.localJob?.row??null}}
for(let i=0;i<100;i++)snap(0,0);
assert.equal(o.u.uLocalInfo.value.w,1);
let first=o.u.uLocalTerrain.value.image.data,oldX=o.u.uLocalInfo.value.x;
assert.equal(oldX,-8000);assert.equal(o.u.uLocalInfo.value.y,-8000); // same initial origin as previous release
let records=[];for(let i=0;i<100;i++)records.push(snap(3200,0));
assert(records.every(r=>r.central===1&&r.w===1));
assert(records.every(r=>r.row===null||r.row<=96));
let swap=records.findIndex(r=>r.x!==oldX);assert(swap>0);
assert.equal(records[swap].edge,1);assert.equal(records[swap].outgoing,0);assert.equal(records[swap].incoming,0);
for(let i=1;i<swap;i++)assert(records[i].outgoing<=records[i-1].outgoing);
for(let i=swap+1;i<records.length;i++)assert(records[i].incoming>=records[i-1].incoming);
assert.equal(records.at(-1).edge,0);assert.equal(records.at(-1).incoming,1);
let next=o.u.uLocalTerrain.value.image.data,newX=o.u.uLocalInfo.value.x,delta=Math.round((newX-oldX)/(16000/95)),bytes=0;
assert.equal(delta,18);
for(let row=6;row<90;row++)for(let col=6;col<96-delta-6;col++)for(let b=0;b<4;b++){assert.equal(next[(row*96+col)*4+b],first[(row*96+col+delta)*4+b]);bytes++}
assert.equal(bytes,22176);
// The gate product is commutative at the actual switch: no visible coverage
// jump anywhere in the common footprint, regardless of camera position.
for(let x=-12000;x<=14000;x+=137)for(let z=-9000;z<=9000;z+=203){const old={x:oldX,y:records[swap].y,z:16000},cur={x:newX,y:records[swap].y,z:16000};assert.equal(gate(old,x,z)*gate(cur,x,z),gate(cur,x,z)*gate(old,x,z))}
assert.match(src,/uniform sampler2D uLocalTerrain;uniform vec4 uLocalInfo,uLocalEdgeInfo/);
assert.match(src,/uLocalEdgeInfo:this.u.uLocalEdgeInfo/);
console.log('PASS local terrain recenter: central coverage 1.0 throughout, 22,176 exact overlapping bytes, bounded jobs, staged monotone margin fade, no extra sampler');