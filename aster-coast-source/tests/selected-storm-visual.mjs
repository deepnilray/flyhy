import assert from 'node:assert/strict';
import {readFileSync as read} from 'node:fs';
import {runwayLighting} from '../source-v19/rain-lighting.js';
const text=path=>read(new URL('../'+path,import.meta.url),'utf8');
const atmo=text('source-v19/atmosphere.js'),airport=text('source-v19/airport.js');
for(const dark of [false,true]){
 let prior=runwayLighting(0,.000044,dark);
 for(let i=1;i<=20;i++){
  const next=runwayLighting(i/20,.000044+.00056*i/20,dark);
  for(const k of ['intensity','pixels','compensation','opacity'])assert.ok(Number.isFinite(next[k])&&next[k]>=prior[k]);
  assert.ok(next.pixels<=6.2&&next.opacity<=1&&next.compensation<=1);
  prior=next;
 }
}
const body=atmo.slice(atmo.indexOf('export function rainMotion'),atmo.indexOf('const rainStreakVertex'));
const rainMotion=Function(body.replace('export function','function')+';return rainMotion')();
const f={vx:12,vz:-5,vertical:1},a=rainMotion(f,'storm',{x:10,y:0,z:-6},null,100);
assert.deepEqual([a.x,a.y,a.z,a.vx,a.vy,a.vz],[0,0,0,12,1,-5]);
const b=rainMotion(f,'storm',{x:12,y:2,z:-4},a,101);
assert.deepEqual([b.x,b.y,b.z],[11,1,-5]);
const c=rainMotion(f,'storm',{x:30,y:9,z:8},b,101);
assert.deepEqual([c.x,c.y,c.z],[11,1,-5]);
const restart=rainMotion(f,'storm',null,b,0);
assert.deepEqual([restart.x,restart.y,restart.z],[0,0,0]);
assert.match(atmo,/const n=snow\?1250:2200/);
assert.match(atmo,/detail==='high'\?2200:700/);
assert.doesNotMatch(atmo,/cloudBaseLight/);
assert.match(airport,/if\(!\(Number\(rain\)>0\)\)/);
assert.match(text('src/fdm/ac07-runtime.js'),/storm:\[10,0,-6,3.2\]/);
assert.match(text('src/ui/afis.js'),/storm:\[10,0,-6,3.2\]/);
assert.match(text('index.html'),/value="storm">Storm/);
console.log('PASS selected storm: bounded lamp opacity/size, monotonic response, rain motion continuity/reset, Low particle parity and weather scope');
