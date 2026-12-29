import assert from 'node:assert/strict';
import {cameraBankRoll} from '../source-v19/camera-bank.js';
import * as T from '../source-v19/vendor/three.module.min.js';
import {fitChaseFrame} from '../source-v19/chase-framing.js';
const D=Math.PI/180,wrap=x=>Math.atan2(Math.sin(x),Math.cos(x));
let checks=0;for(const mode of ['cockpit','chase','cinema']){
 for(let i=-1800;i<=1800;i++){const a=i/10*D;assert(Math.abs(wrap(cameraBankRoll(a,mode)-cameraBankRoll(a+Math.PI*2,mode)))<1e-11);checks++}
 for(const a of [-Math.PI/4,0,Math.PI/4])assert.equal(cameraBankRoll(a,mode),a*(mode==='cockpit'?1:mode==='chase'?.65:.15));
 assert(Math.abs(wrap(cameraBankRoll(Math.PI-1e-5,mode)-cameraBankRoll(-Math.PI+1e-5,mode)))<.001)
}
// Frame fit is bounded and idempotent when supplied nominal camera zoom each draw.
globalThis.innerWidth=844;Object.defineProperty(globalThis,'navigator',{value:{maxTouchPoints:1},configurable:true});
let frames=0;
for(const a of ['jet','prop','concorde'])for(const aspect of [1.25,1.78,2.16])for(const roll of [-Math.PI,-1,0,1,Math.PI]){
 const camera=new T.PerspectiveCamera(a==='concorde'?40:54,aspect,.4,65000);const plane=new T.Group();
 plane.position.set(200,350,-300);plane.rotation.set(.12,.4,roll,'YXZ');plane.updateMatrixWorld(true);
 camera.position.copy(plane.position).add(new T.Vector3(a==='concorde'?12:2.5,a==='concorde'?15:4.5,a==='concorde'?87:18.6).applyQuaternion(plane.quaternion));camera.lookAt(plane.position);
 camera.rotateZ(cameraBankRoll(roll,'chase'));camera.updateMatrixWorld(true);
 const original=camera.quaternion.clone();fitChaseFrame(camera,plane,{aircraft:a},1);const zoom=camera.zoom,rotation=camera.quaternion.clone();
 assert(Number.isFinite(zoom)&&zoom>.1&&zoom<=1.600001);assert(Number.isFinite(rotation.x));
 camera.zoom=1;camera.quaternion.copy(original);camera.updateProjectionMatrix();fitChaseFrame(camera,plane,{aircraft:a},1);
 assert(Math.abs(camera.zoom-zoom)<1e-10);assert(Math.abs(camera.quaternion.dot(rotation)-1)<1e-9);frames++;
}
console.log('PASS',checks,'wrapped roll comparisons;',frames,'chase frame repeatability tests')
