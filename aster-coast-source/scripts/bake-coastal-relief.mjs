// Derive lighting normals from the same terrain as the flight model.
// Kartverket NHM DTM and the regional elevation sources documented in
// source-v19/DEM_PROVENANCE.md and source-v19/REGION_PROVENANCE.md.
// Run from the package root. North-up, EPSG:25833, pixel centres, 40 m.
import {readFile,writeFile} from 'node:fs/promises';
import {gzipSync} from 'node:zlib';
import {makeFlightRelease} from '../src/adapters/flight-release.js';
import {FRAME} from '../src/data/world-frame.js';
const f=makeFlightRelease();
await f.prepare({manifest:JSON.parse(await readFile('public/data/full-terrain-manifest.json')),pack:new Blob([await readFile('public/lofoten10m.fdtpack')]),baseURL:'file:///unused/'});
const width=2070,height=1500,step=40, stride=width+2;
const grid=new Float32Array(stride*(height+2)),out=new Uint8Array(width*height*2);
for(let j=-1;j<=height;j++)for(let i=-1;i<=width;i++){
 const h=f.sampleProjected(415200+(i+.5)*step,7588200-(j+.5)*step);
 grid[(j+1)*stride+i+1]=Math.max(0,h);
}
const c=Math.cos(FRAME.rotation),s=Math.sin(FRAME.rotation);
for(let j=0;j<height;j++)for(let i=0;i<width;i++){
 const k=(j+1)*stride+i+1,p=(j*width+i)*2;
 const e=(grid[k+1]-grid[k-1])/(2*step),south=(grid[k+stride]-grid[k-stride])/(2*step);
 // Two signed components of a unit world normal. The missing Y is positive.
 const gain=127/Math.hypot(1,e,south);
 out[p]=128-Math.round(gain*(c*e+s*south));
 out[p+1]=128-Math.round(gain*(-s*e+c*south));
}
await writeFile('public/data/relief-40.rg',gzipSync(out,{level:9}));
