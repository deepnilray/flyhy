import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {makeRippleNormal} from '../source-v19/coastal-water.js';
import * as T from '../source-v19/vendor/three.module.min.js';
const a=makeRippleNormal(),b=makeRippleNormal();
const {texture:t,stats}=a,d=t.image.data;
assert.equal(d.byteLength,65536);
assert.equal(t.image.width,128);assert.equal(t.image.height,128);
assert.equal(t.wrapS,T.RepeatWrapping);assert.equal(t.wrapT,T.RepeatWrapping);
assert.equal(t.minFilter,T.LinearMipmapLinearFilter);assert.equal(t.magFilter,T.LinearFilter);
assert.equal(t.generateMipmaps,true);assert.equal(t.anisotropy,2);
assert.equal(createHash('sha256').update(d).digest('hex'),'90239fa6c75f6d6542757c370450ee25e9bff2b65685f55734a18c014837c3bb');
assert.deepEqual(d,b.texture.image.data);
let sumX=0,sumZ=0,rms=0,peak=0;
for(let i=0;i<d.length;i+=4){let x=d[i]/127.5-1,z=d[i+1]/127.5-1;sumX+=x;sumZ+=z;rms+=x*x+z*z;peak=Math.max(peak,Math.hypot(x,z));assert.equal(d[i+3],255)}
assert(Math.abs(sumX)<1e-8&&Math.abs(sumZ)<1e-8,'atlas must introduce no persistent slope bias');
rms=Math.sqrt(rms/(d.length/4));assert(Math.abs(rms-.58764)<.001);assert(peak<1.26);
assert.equal(stats.layersLow,2);assert.equal(stats.layersHigh,3);
t.dispose();b.texture.dispose();console.log('PASS deterministic broadband water: 64KiB, exact bytes, zero DC, matched RMS/peak and unchanged GPU sampling',rms,peak);
