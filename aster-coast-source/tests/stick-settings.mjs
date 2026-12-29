import assert from 'node:assert/strict';
import {shapeStick} from '../src/core/input.js';
let cases=0;
const near=(a,b)=>assert(Math.abs(a-b)<1e-12);
for(let i=-50;i<=50;i++)for(let j=-50;j<=50;j++){
 const x=i/43,y=j/43,len=Math.hypot(x,y),m=Math.max(0,Math.min(1,(len-.1)/.9)),s=shapeStick(x,y);
 near(s.pitch,len?y/len*m:0);near(s.roll,len?x/len*m:0);cases++;
}
for(const response of ['linear','precise','quick'])for(const dead of [.05,.1,.15,.2]){
 const p={response,dead};near(shapeStick(0,dead,p).pitch,0);
 near(shapeStick(0,-1,p).pitch,-1);near(shapeStick(0,1,p).pitch,1);
 let last=0;for(let i=0;i<=100;i++){let v=shapeStick(0,i/100,p).pitch;assert(v>=last);last=v;cases++}
 const diag=shapeStick(1,1,p);near(Math.hypot(diag.roll,diag.pitch),1);
}
assert.equal(shapeStick(NaN,0).roll,0);assert.equal(shapeStick(0,Infinity).pitch,0);
console.log('PASS '+cases+' response and original touch parity checks, 12 selectable combinations, full endpoints, bounded diagonal, invalid input neutral.');
