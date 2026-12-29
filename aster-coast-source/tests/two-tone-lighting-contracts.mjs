import assert from 'node:assert/strict';
import * as T from '../source-v19/vendor/three.module.min.js';
import {makeSkySH} from '../source-v19/flight-lighting.js';
const v=hex=>{const c=new T.Color(hex);return new T.Vector3(c.r,c.g,c.b)};
const luminance=v=>v.x*.2126+v.y*.7152+v.z*.0722;
const presets=[['clear','#b1cbed','#66715f',0,.64,2.5],['overcast','#d5e0eb','#7c8177',1,.4,2.4],['golden','#b7c7df','#746e60',0,.19,2.4],['dusk','#c2d8ed','#766657',.4,.08,2.7],['night','#9dbfe9','#344155',0,.35,3.2]];
let checks=0,minIrr=Infinity;const results=[];
for(const [name,sky,ground,cloudDiffuse,height,threshold] of presets){
 let minRatio=Infinity;
 for(const altitude of [10,400,1000,2000,6000]){
  const sh=makeSkySH({zenith:v(name==='night'?'#101629':'#6493d1'),horizon:v(name==='night'?'#1e2430':'#b7c5d5'),sun:new T.Vector3(.8,height,-.3).normalize(),sky:v(sky),ground:v(ground),hemiIntensity:name==='night'?.17:1.2,fillIntensity:.3,fillColor:v('#b1cbed'),landTint:v('#59664a'),altitude,cloudDiffuse});
  const irradiance=d=>sh.getIrradianceAt(d,new T.Vector3());
  const ratio=luminance(irradiance(new T.Vector3(0,1,0)))/luminance(irradiance(new T.Vector3(0,-1,0)));minRatio=Math.min(minRatio,ratio);
  for(let i=0;i<2000;i++){const y=1-2*(i+.5)/2000,r=Math.sqrt(1-y*y),a=i*Math.PI*(3-Math.sqrt(5));const n=irradiance(new T.Vector3(r*Math.cos(a),y,r*Math.sin(a)));minIrr=Math.min(minIrr,n.x,n.y,n.z);checks+=3;}
 }
 assert(minRatio>threshold,`${name} diffuse orientation ratio ${minRatio}`);results.push({name,minRatio});
}
assert(minIrr>=0);console.log(JSON.stringify({checks,minIrr,results}));
