import assert from 'node:assert/strict';
import * as T from '../../source-v19/vendor/three.module.min.js';
import {createSeaGrid} from '../../source-v19/sea-grid.js';
import {createSeaCoverage} from '../../source-v19/sea-coverage.js';
const g=createSeaGrid(T),geometry=g.geometry,p=geometry.attributes.position,index=geometry.index,initial=p.array.slice();
const a=p.array,ix=index.array,outerStart=p.count-64;assert.equal(p.count,801);assert.equal(index.count,4608);assert(ix instanceof Uint16Array);assert.equal(g.triangleCount,1536);const edges=new Map();const edge=(i,j)=>{const k=i<j?i+','+j:j+','+i;edges.set(k,(edges.get(k)||0)+1)};
for(let k=0;k<ix.length;k+=3){const i=ix[k],j=ix[k+1],l=ix[k+2];assert(i<p.count&&j<p.count&&l<p.count);edge(i,j);edge(j,l);edge(l,i)}
assert.equal([...edges.values()].filter(v=>v===1).length,64);assert([...edges.values()].every(v=>v===1||v===2));
const extents=[];
for(const h of [45000,76000,78000,94000,250000,45000]){
 const prev=g.half,version=p.version;g.updateHalf(h);assert.equal(g.half,h);assert.equal(p.array,a);assert.equal(index.array,ix);assert.deepEqual(a.slice(0,outerStart*3),initial.slice(0,outerStart*3));assert.equal(p.version,version+(prev===h?0:1));
 let area=0,degenerate=0,min=Infinity,max=-Infinity;
 for(let k=0;k<ix.length;k+=3){const i=ix[k]*3,j=ix[k+1]*3,l=ix[k+2]*3;const q=((a[j]-a[i])*(a[l+1]-a[i+1])-(a[j+1]-a[i+1])*(a[l]-a[i]))/2;assert(q>=0);if(q===0)degenerate++;area+=q;assert(a[i+2]===0&&a[j+2]===0&&a[l+2]===0);min=Math.min(min,a[i],a[j],a[l],a[i+1],a[j+1],a[l+1]);max=Math.max(max,a[i],a[j],a[l],a[i+1],a[j+1],a[l+1]);}
 assert.equal(min,-h);assert.equal(max,h);assert(Math.abs(area-4*h*h)<1e-4);assert.equal(degenerate,h===45000?128:0);
 assert.equal(geometry.boundingSphere.radius,Math.SQRT2*h);assert.equal(geometry.boundingBox.min.x,-h);assert.equal(geometry.boundingBox.max.y,h);
 if(prev!==h){assert.equal(p.updateRanges.length,1);assert.equal(p.updateRanges[0].start,outerStart*3);assert.equal(p.updateRanges[0].count,64*3);}
 extents.push({h,area,degenerate,updateBytes:prev!==h?64*3*4:0});
}
let seed=8385,random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296),tested=0,maximum=0;
const extent=createSeaCoverage(T);
for(let i=0;i<1000;i++){let cx=(random()-.5)*85000,cz=(random()-.5)*62000;
 const cam=new T.PerspectiveCamera(45+random()*45,.56+random()*2.3,.24+random()*.4,65000);cam.position.set(cx+(random()-.5)*500,1+random()*11000,cz+(random()-.5)*500);cam.quaternion.setFromEuler(new T.Euler((random()-.5)*Math.PI*.98,(random()-.5)*Math.PI*2,(random()-.5)*Math.PI*2,'YXZ'));cam.zoom=.8+random()*.6;cam.updateProjectionMatrix();cam.updateMatrixWorld(true);
 const h=extent(cam,cx,cz); maximum=Math.max(maximum,h);assert(h>=45000&&h%1000===0);
 for(let y=-1;y<=1;y+=.2)for(let x=-1;x<=1;x+=.2){const near=new T.Vector3(x,y,-1).unproject(cam),far=new T.Vector3(x,y,1).unproject(cam);if(near.y*far.y>0)continue;const t=near.y/(near.y-far.y);if(t<0||t>1)continue;const loc=near.clone().lerp(far,t);assert(Math.abs(loc.x-cx)<=h+.001&&Math.abs(loc.z-cz)<=h+.001);tested++;}
}
console.log(JSON.stringify({pass:true,vertexCount:p.count,indexCount:index.count,triangleCount:g.triangleCount,uniqueEdges:edges.size,outerBoundaryEdges:64,bufferBytes:a.byteLength+ix.byteLength,extents,frustumSamples:tested,maxHalf:maximum},null,2));
