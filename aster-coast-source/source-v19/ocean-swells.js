// Two optional, physically inspired water-normal models. The authoritative N50
// shoreline and water elevation are unchanged; neither effect displaces water
// geometry at the coast or represents surveyed currents/bathymetry.
import * as T from './vendor/three.module.min.js';
const N=64,L=256,TAU=Math.PI*2,windX=.88,windZ=.475;
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
function rng(seed=0xa3f49871){return()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return(seed>>>0)/4294967296;};}
export function makeSpectralOcean(){
 const random=rng(),gauss=()=>Math.sqrt(-2*Math.log(Math.max(.000001,random())))*Math.cos(TAU*random()),h0r=new Float64Array(N*N),h0i=new Float64Array(N*N),omega=new Float64Array(N*N),re=new Float64Array(N*N),im=new Float64Array(N*N),data=new Uint8Array(N*N*4),dx=new Float32Array(N*N),dz=new Float32Array(N*N);let scale=0;
 for(let y=0;y<N;y++)for(let x=0;x<N;x++){const i=y*N+x,kx=TAU*(x<N/2?x:x-N)/L,kz=TAU*(y<N/2?y:y-N)/L,k=Math.hypot(kx,kz);if(k<1e-7)continue;
  const along=(kx*windX+kz*windZ)/k,phillips=Math.exp(-1/(k*k*90*90))*along*along*Math.exp(-k*k*.66)/Math.pow(k,4);
  const amp=Math.sqrt(phillips*.5);h0r[i]=gauss()*amp;h0i[i]=gauss()*amp;omega[i]=Math.sqrt(9.81*k);
 }
 // Radix-2 inverse FFT in-place, row/column strides, normalize only after both axes.
 function ifft(start,stride){
  for(let i=1,j=0;i<N;i++){let bit=N>>1;for(;j&bit;bit>>=1)j^=bit;j^=bit;if(i<j){const a=start+i*stride,b=start+j*stride;let q=re[a];re[a]=re[b];re[b]=q;q=im[a];im[a]=im[b];im[b]=q;}}
  for(let len=2;len<=N;len<<=1){const wr0=Math.cos(TAU/len),wi0=Math.sin(TAU/len);for(let i=0;i<N;i+=len){let wr=1,wi=0;for(let j=0;j<len/2;j++){const a=start+(i+j)*stride,b=start+(i+j+len/2)*stride,vr=re[b]*wr-im[b]*wi,vi=re[b]*wi+im[b]*wr,ur=re[a],ui=im[a];re[a]=ur+vr;im[a]=ui+vi;re[b]=ur-vr;im[b]=ui-vi;const q=wr*wr0-wi*wi0;wi=wr*wi0+wi*wr0;wr=q;}}}
 }
 const tex=new T.DataTexture(data,N,N,T.RGBAFormat);tex.colorSpace=T.NoColorSpace;tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;tex.generateMipmaps=true;
 function update(time){
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){const i=y*N+x,j=((N-y)%N)*N+(N-x)%N,w=omega[i]*time,c=Math.cos(w),s=Math.sin(w);re[i]=(h0r[i]+h0r[j])*c-(h0i[i]+h0i[j])*s;im[i]=(h0r[i]-h0r[j])*s+(h0i[i]-h0i[j])*c;}
  for(let j=0;j<N;j++)ifft(j*N,1);for(let i=0;i<N;i++)ifft(i,N);
  // Normalize deterministic RMS slope to a physically calm/moderate visual field.
  let sum=0;for(let y=0;y<N;y++)for(let x=0;x<N;x++){let i=y*N+x,a=re[y*N+(x+1)%N]-re[y*N+(x+N-1)%N],b=re[((y+1)%N)*N+x]-re[((y+N-1)%N)*N+x];dx[i]=a;dz[i]=b;sum+=a*a+b*b;}
  const rms=Math.sqrt(sum/(N*N));if(!scale)scale=.085/Math.max(1e-5,rms);const factor=scale;let imaginary=0;for(const v of im)imaginary=Math.max(imaginary,Math.abs(v)/(N*N));
  for(let i=0;i<N*N;i++){data[i*4]=Math.round(255*clamp(.5-dx[i]*factor*2.5));data[i*4+1]=Math.round(255*clamp(.5-dz[i]*factor*2.5));data[i*4+2]=Math.round(255*clamp(.5+re[i]/(N*N)*.08));data[i*4+3]=255;}
  tex.needsUpdate=true;return{rmsSlope:rms*factor,imaginary};
 }
 const initial=update(0);
 return{texture:tex,update,initial};
}
function makeFlow(){
 // Static, periodic flow vector texture: a gentle procedural wind curl, not
 // actual Norwegian current records. Advects normal details by position.
 const n=64,a=new Uint8Array(n*n*4);for(let y=0;y<n;y++)for(let x=0;x<n;x++){const u=x/n*TAU,v=y/n*TAU,i=(y*n+x)*4;
  const vx=.54+.19*Math.sin(v+Math.sin(u)*.7)+.12*Math.cos(2*u-v),vz=.32+.21*Math.cos(u-Math.sin(v)*.8)-.10*Math.sin(2*v+u);a[i]=Math.round(255*(.5+.48*vx));a[i+1]=Math.round(255*(.5+.48*vz));a[i+2]=Math.round(255*(.5+.5*Math.sin(u+v)));a[i+3]=255;
 }
 const tex=new T.DataTexture(a,n,n,T.RGBAFormat);tex.colorSpace=T.NoColorSpace;tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.magFilter=tex.minFilter=T.LinearFilter;tex.generateMipmaps=false;tex.needsUpdate=true;return tex;
}
const header=`
uniform float uSeaModel,uSeaFlowEnabled,uSeaSpectralMix;uniform sampler2D uSeaSpectral,uSeaSpectralPrev,uSeaFlow;
vec3 gerstnerNormal(vec2 p,float tm,float wet){
 vec3 tangentX=vec3(1.,0.,0.),tangentZ=vec3(0.,0.,1.);
 // True trochoidal-wave tangents (horizontal particle displacement included).
 // Four directional swells with dispersion omega=sqrt(g*k); shading derivatives
 // only, so the actual shoreline mesh remains fixed and seam-free.
 for(int i=0;i<4;i++){
  float k=i==0?.107:i==1?.193:i==2?.325:.48;
  float amp=(i==0?.35:i==1?.22:i==2?.12:.06)*(1.+wet*.7),q=.34;
  vec2 d=i==0?normalize(vec2(.88,.475)):i==1?normalize(vec2(.54,.84)):i==2?normalize(vec2(-.32,.948)):normalize(vec2(.96,-.28));
  float phase=dot(p,d)*k-tm*sqrt(9.81*k),waveAA=1.-smoothstep(.45,2.3,fwidth(phase)),ka=k*amp*waveAA,sn=sin(phase),co=cos(phase);
  tangentX+=vec3(-q*ka*d.x*d.x*sn,ka*d.x*co,-q*ka*d.x*d.y*sn);
  tangentZ+=vec3(-q*ka*d.x*d.y*sn,ka*d.y*co,-q*ka*d.y*d.y*sn);
 }
 return normalize(cross(tangentZ,tangentX));
}
`;
export function installOceanSwells(sea,{defaultUltra='fft'}={}){
 const mat=sea.material,hook='float ndv=clamp(dot(N,view),0.,1.)';if(!mat.fragmentShader.includes(hook))throw Error('Ocean shading hook absent');const original=mat.fragmentShader,flow=makeFlow(),placeholder=new T.DataTexture(new Uint8Array([128,128,128,255]),1,1,T.RGBAFormat);placeholder.needsUpdate=true;
 let spectral=null,previous=null,mode='classic',lastBucket=-Infinity,updates=0,maxImaginary=0,costMs=0;
 const u={uSeaModel:{value:0},uSeaFlowEnabled:{value:0},uSeaSpectral:{value:placeholder},uSeaSpectralPrev:{value:placeholder},uSeaSpectralMix:{value:0},uSeaFlow:{value:flow}};Object.assign(mat.uniforms,u);
 mat.fragmentShader=header+original.replace(hook,`
 if(lake<.5&&uSeaModel>.5&&waveBlend>.001){
  vec2 flow=texture2D(uSeaFlow,p/1600.).rg*2.-1.;
  vec2 drift=flow*uSeaFlowEnabled*uTime*.65;
  vec3 swell=vec3(0.,1.,0.);
  if(uSeaModel<1.5)swell=gerstnerNormal(p-drift,uTime,uWetness);
  else {
   vec2 uv=(p-drift)/256.;vec2 slopes=(mix(texture2D(uSeaSpectralPrev,uv).rg,texture2D(uSeaSpectral,uv).rg,uSeaSpectralMix)*2.-1.)*.20;
   swell=normalize(vec3(slopes.x*(1.+uWetness*.7),1.,slopes.y*(1.+uWetness*.7)));
  }
  // Add physically based swell slopes without replacing the visible capillary field.
  vec2 total=N.xz/max(.55,N.y)+swell.xz/max(.55,swell.y)*waveBlend*.56;
  N=normalize(vec3(total.x,1.,total.y));
 }
 `+hook);mat.needsUpdate=true;
 const query=new URLSearchParams(globalThis.location?.search||'');
 function update(camera,{quality='low',time=0,choice}={}){
  const named=(choice&&choice!=='auto'?choice:null)||query.get('ocean')||(quality==='ultra'?defaultUltra:quality==='high'?'gerstner':'classic');
  mode=quality==='low'?'classic':['classic','gerstner','fft'].includes(named)?named:'classic';u.uSeaModel.value=mode==='fft'?2:mode==='gerstner'?1:0;u.uSeaFlowEnabled.value=mode==='classic'?0:1;
  if(mode==='fft'&&sea.visible&&camera.position.y<2200){
   if(!spectral){spectral=makeSpectralOcean();previous=new T.DataTexture(new Uint8Array(spectral.texture.image.data),N,N,T.RGBAFormat);previous.colorSpace=T.NoColorSpace;previous.wrapS=previous.wrapT=T.RepeatWrapping;previous.magFilter=T.LinearFilter;previous.minFilter=T.LinearMipmapLinearFilter;previous.generateMipmaps=true;previous.needsUpdate=true;u.uSeaSpectral.value=spectral.texture;u.uSeaSpectralPrev.value=previous;maxImaginary=spectral.initial.imaginary;}
   const period=.14,bucket=Math.floor(time/period);
   if(bucket!==lastBucket){const start=performance.now();if(bucket!==lastBucket+1){const r=spectral.update(bucket*period);maxImaginary=Math.max(maxImaginary,r.imaginary);updates++}
    previous.image.data.set(spectral.texture.image.data);previous.needsUpdate=true;
    const r=spectral.update((bucket+1)*period);maxImaginary=Math.max(maxImaginary,r.imaginary);updates++;lastBucket=bucket;costMs=Math.round((performance.now()-start)*100)/100;
   }
   u.uSeaSpectralMix.value=clamp(time/period-bucket);
  }
 }
 return{update,info:()=>({mode,flow:mode!=='classic',fft:!!spectral,fftSize:[N,N],updates,imaginaryResidual:maxImaginary,costMs,geometryDisplacement:false}),dispose(){mat.fragmentShader=original;for(const k in u)delete mat.uniforms[k];mat.needsUpdate=true;flow.dispose();placeholder.dispose();spectral?.texture.dispose();previous?.dispose()}};
}
