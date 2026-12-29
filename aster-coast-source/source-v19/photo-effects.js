// Optional Flyhy photograph finishing. No post-pass or framebuffer allocation in active flight.
// All camera/projection changes are temporary and restored before gameplay resumes.
import * as T from './vendor/three.module.min.js';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export function makeSpeedCamera(){
 let extra=0,lastMode='',lastSpeed=0,accel=0,bank=0;
 return {fov(base,mode,f,dt,reset=false){
  // Camera stays calibrated in cockpit, intro, or manual zoom. The chase/cinema
  // lens widens gently with speed, acceleration and banking, with no extra passes.
  const sp=Math.max(0,Number(f.speed)||0),eligible=(mode==='chase'||mode==='cinema')&&Math.abs((f.zoom||1)-1)<.04;
  const step=Math.max(.008,Math.min(dt||.016,.10)),changed=reset||mode!==lastMode||dt<=0;
  if(changed){lastSpeed=sp;accel=0;bank=0}
  const raw=clamp((sp-lastSpeed)/step,-5,5);accel+=(raw-accel)*(1-Math.exp(-step*2.7));
  bank+=(Math.abs(Number(f.roll)||0)-bank)*(1-Math.exp(-step*3.5));
  const speed=clamp((sp-32)/100,0,1),target=eligible?clamp(3.8*speed*speed*(3-2*speed)+.8*clamp(accel/3,0,1)+.65*clamp(bank/.85,0,1),0,5):0;
  if(changed)extra=target;else extra+=(target-extra)*(1-Math.exp(-step*3.5));
  lastSpeed=sp;lastMode=mode;return base+Math.round(extra*20)/20;
 }};
}
const canvas=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c;};
function photoLook(c,look){
 if(look==='natural')return;
 const w=c.width,h=c.height,ctx=c.getContext('2d',{willReadFrequently:true});
 if(look==='cinema'){
  // Deliberately restrained circular falloff, in photo export only.
  const g=ctx.createRadialGradient(w/2,h/2,Math.min(w,h)*.30,w/2,h/2,Math.hypot(w,h)*.53);
  g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(.7,'rgba(0,0,0,.025)');g.addColorStop(1,'rgba(0,0,0,.16)');ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
  // Static luminance grain, 0.6–1.5 of 255, strongest on midtones. Single shutter-only CPU buffer.
  let im=ctx.getImageData(0,0,w,h),d=im.data,seed=124984;
  for(let i=0;i<d.length;i+=4){seed=(Math.imul(seed,1664525)+1013904223)>>>0;let l=(d[i]*.2126+d[i+1]*.7152+d[i+2]*.0722)/255,noise=((seed>>>16)/65535-.5)*3.2*(.35+.65*4*l*(1-l));d[i]+=noise;d[i+1]+=noise;d[i+2]+=noise;}
  ctx.putImageData(im,0,0);
 }else if(look==='oil'||look==='ink'||look==='lens'){
  const im=ctx.getImageData(0,0,w,h),src=new Uint8ClampedArray(im.data),d=im.data;
  const index=(x,y)=>(clamp(y,0,h-1)*w+clamp(x,0,w-1))*4;
  const lum=i=>.2126*src[i]+.7152*src[i+1]+.0722*src[i+2];
  const buckets=new Int32Array(8),red=new Int32Array(8),green=new Int32Array(8),blue=new Int32Array(8);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    let k=index(x,y);
    if(look==='lens'){
      const nx=(x-w*.5)/w,ny=(y-h*.5)/h,f=Math.min(1,(nx*nx+ny*ny)*4);
      const dx=Math.round(nx*f*5),dy=Math.round(ny*f*5);d[k]=src[index(x+dx,y+dy)];d[k+2]=src[index(x-dx,y-dy)+2];
    }else if(look==='ink'){
      const dx=lum(index(x+1,y))-lum(index(x-1,y)),dy=lum(index(x,y+1))-lum(index(x,y-1)),edge=clamp((Math.hypot(dx,dy)-12)/45,0,1);
      for(let c=0;c<3;c++)d[k+c]=Math.round(src[k+c]/32)*32*(1-edge*.85);
    }else{
      // Quantized luminance-cluster oil paint. Choose most populous brush
      // tone in a small cross; averaging coherent colors preserves silhouettes.
      buckets.fill(0);red.fill(0);green.fill(0);blue.fill(0);
      for(let oy=-2;oy<=2;oy++)for(let ox=-2;ox<=2;ox++){
        const j=index(x+ox,y+oy),bin=Math.min(7,Math.floor(lum(j)/32));buckets[bin]++;red[bin]+=src[j];green[bin]+=src[j+1];blue[bin]+=src[j+2];
      }
      let best=0;for(let b=1;b<8;b++)if(buckets[b]>buckets[best])best=b;
      const n=buckets[best]||1;d[k]=red[best]/n;d[k+1]=green[best]/n;d[k+2]=blue[best]/n;
    }
  }
  ctx.putImageData(im,0,0);
 }else if(look==='detail'){
  // Broad local contrast, not aggressive edge sharpening: 1/8-resolution low-frequency reference.
  // Use the photograph's actual luminance; clamp contrast to avoid black/white halos.
  const small=canvas(Math.max(1,Math.ceil(w/8)),Math.max(1,Math.ceil(h/8))),sctx=small.getContext('2d');sctx.imageSmoothingQuality='high';sctx.drawImage(c,0,0,small.width,small.height);
  const blur=canvas(w,h),bctx=blur.getContext('2d',{willReadFrequently:true});bctx.imageSmoothingQuality='high';bctx.filter='blur(2px)';bctx.drawImage(small,0,0,w,h);
  const im=ctx.getImageData(0,0,w,h),ref=bctx.getImageData(0,0,w,h),d=im.data,b=ref.data;
  for(let i=0;i<d.length;i+=4){let l=d[i]*.2126+d[i+1]*.7152+d[i+2]*.0722,base=b[i]*.2126+b[i+1]*.7152+b[i+2]*.0722,delta=clamp((l-base)*.13,-5,5)*Math.min(1,l/30,(255-l)/30);d[i]+=delta;d[i+1]+=delta;d[i+2]+=delta;}
  ctx.putImageData(im,0,0);small.width=small.height=blur.width=blur.height=1;
 }
}
// Actual subpixel projection samples; no history persistence or display ghosting.
// This is a frozen-frame operation; memory/time budget and capability checks retain fast direct PNG.
export function capturePhoto(view,f,{look='natural',lens='current'}={}){
 const renderer=view.renderer;
 if(!renderer||!view.camera||!view.scene)return view.capture(f);
 const coarse=globalThis.matchMedia?.('(pointer: coarse)').matches||navigator.maxTouchPoints>1;
 const force=new URLSearchParams(location.search).get('photoAA')==='force';
 const gl=renderer.getContext(),w=renderer.domElement.width,h=renderer.domElement.height,n=w*h;
 const quality=view.detail==='high'&&!coarse&&!(navigator.deviceMemory<=4)&&(!view.software||force)&&n<=2500000;
 const styled=['cinema','detail','oil','ink','lens'].includes(look)&&n<=2500000;
 const mm=Number(lens),useLens=[24,35,50,85].includes(mm)&&f.cam!=='cockpit';
 const direct=()=>{view.lastPhotoInfo={samples:1,look:'natural',lens:'current',pixels:n,sceneRenderCount:1,extraSceneRenders:0,livePasses:0};return view.capture(f)};
 if(!(w>0&&h>0)||(!quality&&!styled&&!useLens)||gl.isContextLost())return direct();
 view.frame(f,0,true);
 const cam=view.camera,saveProjection=cam.projectionMatrix.clone(),saveInverse=cam.projectionMatrixInverse.clone(),saveFov=cam.fov,saveZoom=cam.zoom;
 const oldInv=view.atmo?.u?.uInvProjection?.value?.clone(),oldVP=view.atmo?.u?.uCloudVP?.value?.clone();
 const out=canvas(w,h),ctx=out.getContext('2d',{alpha:false}),samples=quality?[[-.375,-.125],[.125,-.375],[.375,.125],[-.125,.375]]:[[0,0]];
 const projection=new T.Matrix4();let captures=0;
 try{
  if(useLens){cam.zoom=1;cam.setFocalLength(mm);}projection.copy(cam.projectionMatrix);
  for(const [dx,dy] of samples){
   cam.projectionMatrix.copy(projection);
   cam.projectionMatrix.elements[8]+=2*dx/w;cam.projectionMatrix.elements[9]+=2*dy/h;
   cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
   view.atmo?.u?.uInvProjection?.value?.copy(cam.projectionMatrixInverse);view.atmo?.u?.uCloudVP?.value?.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse);
   renderer.render(view.scene,cam);ctx.globalAlpha=1/(++captures);ctx.drawImage(renderer.domElement,0,0,w,h);
  }
  ctx.globalAlpha=1;photoLook(out,styled?look:'natural');const result=out.toDataURL('image/png');
  view.lastPhotoInfo={samples:captures,look:styled?look:'natural',lens:useLens?mm:'current',pixels:n,sceneRenderCount:captures+2,extraSceneRenders:captures+1,livePasses:0};return result;
 }catch(e){console.warn('Photo finishing disabled for this shutter',e.message);return direct();}
 finally{
  cam.fov=saveFov;cam.zoom=saveZoom;cam.projectionMatrix.copy(saveProjection);cam.projectionMatrixInverse.copy(saveInverse);
  if(oldInv)view.atmo.u.uInvProjection.value.copy(oldInv);if(oldVP)view.atmo.u.uCloudVP.value.copy(oldVP);
  out.width=out.height=1;renderer.render(view.scene,cam);
 }
}
