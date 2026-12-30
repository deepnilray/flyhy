import assert from 'node:assert/strict';
import * as old from './last-light.orig.mjs';
import * as cur from './last-light.mjs';
const ids=['letters-1','cooler-1','classroom-1','catch-1','ferry-1','repair-1','harbour-1','harbour-2'];
assert.deepEqual(cur.options,old.options);
assert.equal(cur.HISTORY_KEY,old.HISTORY_KEY);
let entries=0, histories=0;
for(let k=0;k<256;k++){
 let h=cur.createLastLightHistory(), b=old.createLastLightHistory();
 Object.entries(cur.options).forEach(([id,v],i)=>{h.choose(id,v[(k>>i)&1]);b.choose(id,v[(k>>i)&1]);});
 assert.deepEqual(h.snapshot(),b.snapshot());
 for(let id of ids){for(let type of ['opening','arrival']){let a=cur[type]({id},h);assert(Array.isArray(a)&&a.length);for(let v of a){assert(v.speaker&&v.text);entries++; if(v.options)assert.deepEqual(v.options.map(o=>o.id),cur.options[v.id]);}}}
 let a=cur.epilogue(h),o=old.epilogue(b);assert.deepEqual(a.find(v=>v.film),o.find(v=>v.film));histories++;
}
const one=cur.opening({id:'letters-1'},cur.createLastLightHistory()).map(v=>v.text).join(' ');
assert(!/saved us|link was alleged|within his authority/.test(one));
assert(cur.arrival({id:'repair-1'},cur.createLastLightHistory()).some(v=>v.text.includes('I kept going when they pressed me to')));
console.log(JSON.stringify({histories,sceneEntries:entries,ids,epilogueMediaFallback:'exact'},null,2))
