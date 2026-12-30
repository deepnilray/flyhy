// High-only, measured FDT2-derived normal texture. No terrain/collision changes.
import * as T from './vendor/three.module.min.js';
import {FRAME,toProjected,toWorld} from '../src/data/world-frame.js';
export const NORMAL_SIZE=256,NORMAL_STEP=10,NORMAL_SPAN=NORMAL_SIZE*NORMAL_STEP;
const N=NORMAL_SIZE+2,C=Math.cos(FRAME.rotation),S=Math.sin(FRAME.rotation);
const encode=v=>Math.round(255*Math.max(0,Math.min(1,.5+.5*v)));
export function normalFromGradient(e,n){const dx=C*e-S*n,dz=-S*e-C*n,l=Math.hypot(dx,1,dz);return[-dx/l,1/l,-dz/l];}
export function normalWindowBounds(east,north){const e=Math.floor(east/640)*640,n=Math.floor(north/640)*640;return{minE:e-NORMAL_SPAN/2,maxN:n+NORMAL_SPAN/2,key:e+','+n};}
export function createNormalWork(bounds){return {bounds,height:new Float32Array(N*N),valid:new Uint8Array(N*N),pixels:new Uint8Array(NORMAL_SIZE*NORMAL_SIZE*4),sample:0,pixel:0,validPixels:0};}
export function advanceNormalWork(work,provider,maxOps=1024,budgetMs=1,now=()=>performance.now()){
 const start=now();let ops=0;const allowed=()=>ops<maxOps&&(ops%32!==0||now()-start<budgetMs||ops===0);
 while(work.sample<N*N&&allowed()){
  const i=work.sample++,x=i%N,z=Math.floor(i/N),p=toWorld(work.bounds.minE+(x-.5)*NORMAL_STEP,work.bounds.maxN-(z-.5)*NORMAL_STEP);
  const h=provider.rawHeight(p.x,p.z);work.height[i]=Number.isFinite(h)?h:0;work.valid[i]=Number.isFinite(h)&&h>2&&provider.detailResolution(p.x,p.z)<=10?1:0;ops++;
 }
 while(work.sample===N*N&&work.pixel<NORMAL_SIZE*NORMAL_SIZE&&allowed()){
  const i=work.pixel++,x=i%NORMAL_SIZE+1,z=Math.floor(i/NORMAL_SIZE)+1,k=z*N+x,j=i*4;
  const v=work.valid;let normal=[0,1,0];if(v[k]&&v[k-1]&&v[k+1]&&v[k-N]&&v[k+N]){
   normal=normalFromGradient((work.height[k+1]-work.height[k-1])/(2*NORMAL_STEP),(work.height[k-N]-work.height[k+N])/(2*NORMAL_STEP));work.pixels[j+3]=255;work.validPixels++;
  }work.pixels[j]=encode(normal[0]);work.pixels[j+1]=encode(normal[1]);work.pixels[j+2]=encode(normal[2]);ops++;
 }
 return {done:work.pixel===NORMAL_SIZE*NORMAL_SIZE,ops,ms:now()-start};
}
export function createMeasuredNormalWindow({material,provider,enabled=true}){
 let texture=null,work=null,activeBounds=null,rejectedKey=null,builds=0,maxStepMs=0,worked=0;
 const uniforms={uMeasuredSlope:{value:null},uMeasuredBounds:{value:new T.Vector3()}};
 const active=()=>texture!==null;
 function dropTexture(){if(texture){texture.dispose();texture=null;activeBounds=null;uniforms.uMeasuredSlope.value=null;material.needsUpdate=true;}}
 function release(){work=null;rejectedKey=null;dropTexture();}
 const within=(b,p,range=800)=>b&&Math.abs(p.east-(b.minE+NORMAL_SPAN/2))<=range&&Math.abs(p.north-(b.maxN-NORMAL_SPAN/2))<=range;
 function update(camera,quality){
  if(!enabled||quality!=='high'||!provider||material.userData.emergencyTerrain){release();return;}
  const pos=camera.position,dir=camera.matrixWorld.elements,p=toProjected(pos.x-dir[8]*420,pos.z-dir[10]*420);
  // A 640m snapped window avoids rebuilding while the aircraft remains near its center.
  const bounds=normalWindowBounds(p.east,p.north);
  if(rejectedKey===bounds.key&&!within(activeBounds,p,1100))dropTexture();
  if(work&&!within(work.bounds,p))work=null;
  if(!work&&!within(activeBounds,p)&&rejectedKey!==bounds.key){
   // Do not allocate or scan empty ocean/untouched low-resolution regions.
   let possible=false;for(const x of [.17,.5,.83])for(const z of [.17,.5,.83]){const q=toWorld(bounds.minE+x*NORMAL_SPAN,bounds.maxN-z*NORMAL_SPAN);if(provider.detailResolution(q.x,q.z)<=10&&provider.rawHeight(q.x,q.z)>2)possible=true;}
   if(!possible){if(!within(activeBounds,p,1100))dropTexture();rejectedKey=bounds.key;return;}
   work=createNormalWork(bounds);
  }
  if(!work)return;
  const step=advanceNormalWork(work,provider);maxStepMs=Math.max(maxStepMs,step.ms);worked+=step.ops;if(!step.done)return;
  if(work.validPixels<64){rejectedKey=work.bounds.key;work=null;if(!within(activeBounds,p,1100))dropTexture();return;}
  const t=new T.DataTexture(work.pixels,NORMAL_SIZE,NORMAL_SIZE,T.RGBAFormat,T.UnsignedByteType);t.colorSpace=T.NoColorSpace;t.flipY=false;t.minFilter=t.magFilter=T.LinearFilter;t.generateMipmaps=false;t.unpackAlignment=1;t.needsUpdate=true;
  const was=active();if(texture)texture.dispose();texture=t;activeBounds=work.bounds;uniforms.uMeasuredSlope.value=t;uniforms.uMeasuredBounds.value.set(activeBounds.minE-FRAME.east,activeBounds.maxN-FRAME.north,NORMAL_SPAN);work=null;builds++;if(!was)material.needsUpdate=true;
 }
 return Object.freeze({active,uniforms,update,dispose:release,info:()=>({active:active(),size:active()?[NORMAL_SIZE,NORMAL_SIZE]:null,bytes:active()?NORMAL_SIZE*NORMAL_SIZE*4:0,stagingBytes:work?work.height.byteLength+work.valid.byteLength+work.pixels.byteLength:0,sampler:active()?1:0,builds,worked,maxStepMs,bounds:activeBounds})});
}
