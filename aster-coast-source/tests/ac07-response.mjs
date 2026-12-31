import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {JSBSimSdk,loadJSBSimModule} from '../public/fdm/sdk/index.js';
import '../public/fdm/proj4.js';
import {createCivilianFdmBridge,makeProjection} from '../src/fdm/ac07-bridge.js';
import {createAc07Assist,ac07Manual} from '../src/fdm/ac07-assist.js';
const base=new URL('../public/fdm/',import.meta.url),url=p=>new URL(p,base).href;
const moduleUrl=url('sdk/wasm/jsbsim_wasm.mjs'),wasmUrl=url('sdk/wasm/jsbsim_wasm.wasm');
const mod=await loadJSBSimModule({moduleUrl,wasmUrl,log:{console:false}});
const rad=180/Math.PI;
const reached=[];
for(const target of ['ac07','assist']){
for(const speedKnots of [75,92,105])for(const a of [-.35,.35]){
 const assist=createAc07Assist({}),b=await createCivilianFdmBridge({projection:makeProjection(globalThis.proj4),surfaceHeight:()=>0,JSBSimSdk,moduleFactory:async()=>mod,wasmModuleUrl:moduleUrl,wasmBinaryUrl:wasmUrl,loadFile:name=>fs.readFile(new URL('original-ac07/'+name,base),'utf8')});
 try{
 let s=b.initialize({x:0,z:0,y:360,speedKnots,levelTrim:true});
 let maxRate=0,maxSlip=0,deflect=0,peak=0,at1,at2;
 for(let i=0;i<300;i++){
  const demand={roll:i<120?a:0,pitch:0,rudder:0};
  s=b.step(target==='assist'?assist(s,demand,1/60):ac07Manual(s,demand));
  if(i===59)at1=s.roll*rad;if(i===119)at2=s.roll*rad;
  maxRate=Math.max(maxRate,Math.abs(s.fdmRollRate*rad));maxSlip=Math.max(maxSlip,Math.abs(s.beta*rad));deflect=Math.max(deflect,Math.abs(s.controlRoll));peak=Math.max(peak,Math.abs(s.roll*rad));
 }
 const result={target,speedKnots,a,at1,at2,peak,maxRate,maxSlip,after:s.roll*rad,alt:s.y,deflect};
 console.log(JSON.stringify(result,(k,v)=>typeof v==='number'?+v.toFixed(3):v));
 assert.equal(Math.sign(at2),Math.sign(a));
 if(target==='assist'){
  reached.push(Math.abs(at1));
  assert(Math.abs(at2-a*30)<.35&&Math.abs(s.roll*rad)<.1);
  assert(maxSlip<1.2&&Math.abs(s.y-360)<.4);
 }else{
  const reference={75:29.84,92:37.83,105:44.05}[speedKnots];
  assert(Math.abs(Math.abs(at2)-reference)<2);
  assert(maxSlip<5);
 }
 }finally{b.dispose()}
}

}
assert(Math.max(...reached)-Math.min(...reached)<.5);
console.log('PASS native 60 Hz, both directions, three speeds and two control modes');

for(const axis of ['pitch','rudder']){
 const state={near:100,iasKnots:92,phase:'airborne'};
 let previous=-Infinity;
 for(let i=-100;i<=100;i++){
  const c={[axis]:i/100},v=ac07Manual(state,c)[axis];
  assert(v>previous);previous=v;
  if(i===0||Math.abs(i)===100)assert.equal(v,c[axis]);
  assert.equal(ac07Manual({...state,wow:true},c),c);
  assert.equal(ac07Manual({...state,near:2},c),c);
 }
 for(const sign of [-1,1]){
  const b=await createCivilianFdmBridge({projection:makeProjection(globalThis.proj4),surfaceHeight:()=>0,JSBSimSdk,moduleFactory:async()=>mod,wasmModuleUrl:moduleUrl,wasmBinaryUrl:wasmUrl,loadFile:name=>fs.readFile(new URL('original-ac07/'+name,base),'utf8')});
  try{
   let s=b.initialize({x:0,z:0,y:360,speedKnots:92,levelTrim:true});
   const pitch=s.pitch;
   for(let i=0;i<60;i++)s=b.step(ac07Manual(s,{[axis]:sign*.15}));
   const response=sign*(axis==='pitch'?s.pitch-pitch:-s.beta)*rad;
   assert(Math.abs(response-(axis==='pitch'?4:1.65))<.25);
  }finally{b.dispose()}
 }
}
console.log('PASS manual elevator and rudder, 92 kt, both directions, neutral and full stops');
