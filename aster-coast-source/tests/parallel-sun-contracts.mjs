import assert from 'node:assert/strict';
import * as T from '../source-v19/vendor/three.module.min.js';
import {alignParallelLight} from '../source-v19/parallel-sun.js';
const scene=new T.Scene(),lamp=new T.DirectionalLight(0xffefd2,2),direction=new T.Vector3();
scene.add(lamp,lamp.target);
const RAD=Math.PI/180,rot=.223133453;
function sun(lat,dec,hr){
 lat*=RAD;dec*=RAD;const H=(hr-12)*15*RAD,x=-Math.cos(dec)*Math.sin(H),y=Math.sin(lat)*Math.sin(dec)+Math.cos(lat)*Math.cos(dec)*Math.cos(H),z=Math.sin(lat)*Math.cos(dec)*Math.cos(H)-Math.cos(lat)*Math.sin(dec);
 return new T.Vector3(Math.cos(rot)*x+Math.sin(rot)*z,y,-Math.sin(rot)*x+Math.cos(rot)*z).normalize()
}
const directions=[sun(68.2,18,12),sun(68.2,18,5),sun(68.2,0,18.6),sun(68.2,-23.44,12),new T.Vector3(.41,.32,-.85).normalize()];
const actual=()=>{scene.updateMatrixWorld(true);return lamp.getWorldPosition(new T.Vector3()).sub(lamp.target.getWorldPosition(new T.Vector3())).normalize()};
let cases=0,maxError=0,worstBaseline=0,explicitDistanceError=0;
for(const x of [0,-40834.08626,-90000,90000,123456])for(const z of [0,18858.484897,-80000,80000])for(const y of [0,200,1600])for(const from of directions)for(const to of directions){
 lamp.target.position.set(x,y,z);alignParallelLight(lamp,from,2744);
 assert(Math.abs(lamp.position.distanceTo(lamp.target.position)-2744)<1e-7);
 // Old preset formula from b1127d6, relative to world origin (not local target).
 lamp.position.copy(to).multiplyScalar(8000);lamp.updateMatrixWorld();const bad=actual().angleTo(to);worstBaseline=Math.max(worstBaseline,bad);
 // Real preset switch starts from the previous correct shadow-local standoff.
 alignParallelLight(lamp,from,2744);const anchor=lamp.target.position.clone();const span=alignParallelLight(lamp,to);
 assert(anchor.equals(lamp.target.position));assert(Math.abs(span-2744)<1e-7);
 const err=actual().distanceTo(to);maxError=Math.max(maxError,err);assert(err<1e-11);
 // Both explicit shadow-manager transitions retain exact previous standoff.
 lamp.target.position.add(new T.Vector3(91,3,-17));alignParallelLight(lamp,to,8000);
 explicitDistanceError=Math.max(explicitDistanceError,Math.abs(lamp.position.distanceTo(lamp.target.position)-8000));assert(actual().distanceTo(to)<1e-11);
 cases++;
}
lamp.target.position.set(-40834.08626,150,18858.484897);lamp.position.copy(directions[1]).multiplyScalar(8000);lamp.updateMatrixWorld();
const leknesError=actual().angleTo(directions[1])/RAD;
alignParallelLight(lamp,directions[1],2744);const leknesFixed=actual().distanceTo(directions[1]);
assert(scene.children.filter(x=>x.isDirectionalLight).length===1);
console.log(JSON.stringify({cases,maxDirectionVectorError:maxError,maxExplicitDistanceError:explicitDistanceError,worstBaselineAngleDegrees:worstBaseline/RAD,leknesOldPresetAngleDegrees:leknesError,leknesCorrectedDirectionVectorError:leknesFixed,activeDirectionalLights:scene.children.filter(x=>x.isDirectionalLight).length},null,2));
