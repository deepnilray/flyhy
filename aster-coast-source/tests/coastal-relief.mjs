import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import {unpackRelief} from '../source-v19/coastal-relief.js';
import {makeRippleNormal} from '../source-v19/coastal-water.js';
import {dialPose} from '../source-v19/attitude-dial.js';
const data=gunzipSync(await readFile('public/data/relief-40.rg'));
const map=unpackRelief(data);
assert.equal(map.image.width,2070);assert.equal(map.image.height,1500);
assert(!map.flipY&&map.generateMipmaps);assert.throws(()=>unpackRelief(data.subarray(2)));
let steep=0;
for(let i=0;i<data.length;i+=2){
 const squared=(data[i]-128)**2+(data[i+1]-128)**2;
 assert(squared<=128**2);
 if(squared>45**2)steep++;
}
assert(steep>100000);
const waves=makeRippleNormal();
assert(waves.stats.rmsSlope>.45&&waves.stats.rmsSlope<.65);
assert.deepEqual(dialPose(0,0),{rotation:0,drop:0});
assert(dialPose(.1,0).drop>0&&dialPose(-.1,0).drop<0);
assert.equal(dialPose(0,.25).rotation,.25);
console.log('PASS regional normals, bounds, ripple energy, pitch and bank signs',steep);
