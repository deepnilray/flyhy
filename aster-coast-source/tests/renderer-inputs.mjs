import assert from 'node:assert/strict';
import {prepareRendererInputs} from '../src/core/renderer-inputs.js';
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b});return {promise,resolve,reject}};
const starts=[],discards=[],gates=Array.from({length:5},deferred);
const names=['rows','visual','assets','coast','materials'];
const tasks=Object.fromEntries(names.map((name,i)=>[name,()=>{starts.push(name);return gates[i].promise}]));
const pending=prepareRendererInputs(tasks);let complete=false;pending.then(()=>{complete=true},()=>{complete=true});
await Promise.resolve();assert.deepEqual(starts,names);gates[0].resolve(1);gates[1].resolve(2);gates[2].resolve(3);gates[3].resolve(4);await Promise.resolve();assert(!complete);gates[4].resolve(5);assert.deepEqual(await pending,[1,2,3,4,5]);
for(let failed=0;failed<5;failed++){
 const gs=Array.from({length:5},deferred),seen=[];
 const p=prepareRendererInputs(Object.fromEntries(names.map((n,i)=>[n,()=>gs[i].promise])));
 const expected=Error(names[failed]);let caught=false;p.catch(()=>{caught=true});
 gs[failed].reject(expected);await Promise.resolve();assert(!caught);
 for(let i=0;i<5;i++)if(i!==failed)gs[i].resolve({discard:()=>seen.push(i)});
 await assert.rejects(p,e=>e===expected);assert.deepEqual(seen,names.map((_,i)=>i).filter(i=>i!==failed));
}
console.log('PASS five independent inputs start together; strict construction barrier; five rejection positions settle and discard each successful unpublished input');
