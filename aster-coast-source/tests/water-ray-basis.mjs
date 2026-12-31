import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from '../source-v19/vendor/three.module.min.js';
const src=readFileSync(new URL('../source-v19/atmosphere.js',import.meta.url),'utf8');
const code=src.slice(src.indexOf('export function waterRayBasis('),src.indexOf('export class Atmosphere{'));
const basis=Function(code.replace('export function','function')+';return waterRayBasis')();
let count=0,maxDelta=0;
for(const [w,h,ox,oy] of [[840,480,0,0],[1920,1080,12,33],[480,840,0,0],[1260,720,200,100]])for(const fov of [35,55,75])for(const off of [0,.71,-.38]){
 const camera=new T.PerspectiveCamera(fov,w/h,.1,100000);
 camera.position.set(3241,243,-8200);camera.rotation.set(-.27,.91,.05,'YXZ');
 camera.updateMatrixWorld();camera.projectionMatrix.elements[8]+=off*2/w;camera.projectionMatrix.elements[9]-=off*2/h;camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
 const vp=new T.Vector4(ox,oy,w,h),ray0=new T.Vector3(),dx=new T.Vector3(),dy=new T.Vector3();
 basis(camera,vp,ray0,dx,dy);
 for(const u of [.01,.2,.5,.8,.99])for(const v of [.01,.2,.5,.8,.99]){
  const ray=ray0.clone().addScaledVector(dx,ox+u*w).addScaledVector(dy,oy+v*h);
  const exact=new T.Vector3(u*2-1,v*2-1,0).unproject(camera).sub(camera.position);
  const delta=ray.normalize().distanceTo(exact.normalize());maxDelta=Math.max(maxDelta,delta);assert(delta<5e-9);
  const t=-camera.position.y/ray.y,expected=-camera.position.y/exact.y;
  if(t>0&&expected>0&&t<45000){const wp=ray.clone().multiplyScalar(t).add(camera.position),ref=exact.clone().multiplyScalar(expected).add(camera.position);assert(wp.distanceTo(ref)<.0001)}
  count++;
 }
}
assert.match(src,/this.water.onBeforeRender=\(renderer,_,camera\)=>\{renderer.getCurrentViewport\(waterVP\)/);
const coast=readFileSync(new URL('../src/data/coastal-render-contract.js',import.meta.url),'utf8');
assert.ok(coast.includes("'vec3 delta=cameraPosition-vWorld;'")&&coast.includes('float mappedCoastCode=coastalCode(vWorld.xz);'));
assert.match(src,/uLakeSurface<\.5&&abs\(cameraPosition.y\)>\.01/);
console.log('PASS actual Three.js projection ray basis, shifted viewports, portrait, TAA projection offsets, close/far ocean plane points',count,'max direction delta',maxDelta);