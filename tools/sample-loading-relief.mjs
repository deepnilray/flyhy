// Run from repository root: node tools/sample-loading-relief.mjs <scratch-directory>
// Samples the exact versioned verified full terrain; generates intermediate arrays.
import fs from 'node:fs';import vm from 'node:vm';import path from 'node:path';import * as m from '../runtime-v37/chunk-Z7LI7W3I.js';
const out=process.argv[2];if(!out)throw Error('Choose a scratch directory');
fs.mkdirSync(out,{recursive:true});
const s=fs.readFileSync(new URL('../runtime-v37/app.js',import.meta.url),'utf8'),start=s.indexOf('var wr={')+7,end=s.indexOf(',xr=null;',start);
const manifest=vm.runInNewContext('('+s.slice(start,end)+')');
await m.c({manifest,pack:fs.readFileSync(new URL('../lofoten10m.fdtpack',import.meta.url)),workers:0});
if(m.d().mode!=='full'||!m.d().verified)throw Error('Full official terrain failed validation');
const W=1600,H=1160,b=m.o.REGION_BOUNDS,terrain=new Float32Array(W*H),mask=new Uint8Array(W*H);
for(let y=0;y<H;y++){const north=b.maxN-(y+.5)*(b.maxN-b.minN)/H;for(let x=0;x<W;x++){const east=b.minE+(x+.5)*(b.maxE-b.minE)/W,q=m.o.toWorld(east,north),h=m.E(q.x,q.z),p=m.n(q.x,q.z),i=y*W+x;terrain[i]=Number.isFinite(h)?h:0;mask[i]=[1,4].includes(p.kind)||(!p.kind&&h>0)?1:0}}
fs.writeFileSync(path.join(out,'lofo-height.f32'),Buffer.from(terrain.buffer));fs.writeFileSync(path.join(out,'lofo-mask.u8'),mask);
console.log('Sampled',W,H,m.d(),b);
