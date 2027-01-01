import assert from 'node:assert/strict';
import {N50_SHORE} from '../source-v19/n50-shore.js';
import {makeN50ShoreQuery} from '../source-v19/shore-overlay.js';
// The previous independent string-key / slice implementation is the parity oracle.
function reference(theta=.223133453){
 const c=Math.cos(theta),s=Math.sin(theta),oE=N50_SHORE.originE,oN=N50_SHORE.originN,cell=60,index=new Map();
 for(const sector of N50_SHORE.sectors)for(const p of sector){let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;for(let i=0;i<p[0].length;i+=2){const x=p[0][i]+oE,y=p[0][i+1]+oN;minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y)}
 for(let i=Math.floor(minX/cell);i<=Math.floor(maxX/cell);i++)for(let j=Math.floor(minY/cell);j<=Math.floor(maxY/cell);j++){const k=i+','+j;if(!index.has(k))index.set(k,[]);index.get(k).push(p);}}
 const inside=(r,x,y)=>{let hit=false;for(let i=0,j=r.length-2;i<r.length;j=i,i+=2){const xi=r[i],yi=r[i+1],xj=r[j],yj=r[j+1];if((yi>y)!==(yj>y)&&x<(xj-xi)*(y-yi)/(yj-yi)+xi)hit=!hit}return hit};
 return (x,z)=>{const e=c*x-s*z,n=-s*x-c*z,b=index.get(Math.floor((e+oE)/cell)+','+Math.floor((n+oN)/cell));return !!b&&b.some(p=>inside(p[0],e,n)&&!p.slice(1).some(r=>inside(r,e,n)))};
}
const points=[];let seed=1234;const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);const t=.223133453,c=Math.cos(t),s=Math.sin(t);
for(const sec of N50_SHORE.sectors)for(const poly of sec)for(const r of poly)for(let i=0;i<r.length;i+=Math.max(2,2*Math.floor(r.length/40))){
 const e=r[i]+(rand()-.5)*50,n=r[i+1]+(rand()-.5)*50;points.push([c*e-s*n,-s*e-c*n]);
}
const a=reference(),b=makeN50ShoreQuery(),samples=new Uint8Array(points.length);
for(let k=0;k<points.length;k++){const [x,z]=points[k];samples[k]=a(x,z);assert.equal(b.isExactLand(x,z),!!samples[k]);assert.equal(b.shoreGroundHeight(x,z,()=>-.1),samples[k]?.18:-.1);}
const times=[[],[]];
for(let i=0;i<9;i++)for(const j of i%2?[1,0]:[0,1]){
 const q=j?b.isExactLand:a,start=performance.now();let hits=0;for(const [x,z] of points)hits+=q(x,z);assert.equal(hits,samples.reduce((x,y)=>x+y,0));if(i>1)times[j].push(performance.now()-start);
}
const median=a=>a.sort((a,b)=>a-b)[Math.floor(a.length/2)];
console.log(JSON.stringify({queries:points.length,exact:true,land:samples.reduce((a,b)=>a+b,0),baselineMs:median(times[0]),candidateMs:median(times[1])}));
