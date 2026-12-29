import assert from 'node:assert/strict';
import * as T from '../source-v19/vendor/three.module.min.js';
import {blendSolarBeam} from '../source-v19/flight-lighting.js';
const L=c=>.2126*c.r+.7152*c.g+.0722*c.b;let checks=0,maxLumaDelta=0,maxStep=0;
for(const [clear,covered]of [[0xfff0da,0xe1e5e9],[0xffc895,0xe3dbcf],[0xffd9aa,0xaeb9c3]]){
 const a=new T.Color(clear),b=new T.Color(covered),result=new T.Color();let prev=null;
 for(let i=0;i<=10000;i++){
  const c=i/10000;blendSolarBeam(a,b,c,result);maxLumaDelta=Math.max(maxLumaDelta,Math.abs(L(result)-L(b)));assert(result.r>=0&&result.g>=0&&result.b>=0);if(c>=.72)assert(result.equals(b));if(c<=.18)assert(Math.abs(result.r/result.b-a.r/a.b)<1e-12);if(prev)maxStep=Math.max(maxStep,Math.hypot(result.r-prev.r,result.g-prev.g,result.b-prev.b));prev=result.clone();checks++;
 }
}
assert(maxLumaDelta<1e-12&&maxStep<.002);console.log(JSON.stringify({checks,maxLumaDelta,maxStep}));
