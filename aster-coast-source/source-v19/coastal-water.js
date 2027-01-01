import {decodeGeoBytes} from './decode-geodata.js';
import {encodeByteRuns,installImmutableTexelBacking} from './immutable-texel-backing.js';
// Shared real marine shoreline distance + periodic derivative normal texture.
// N50 is actual dry-land coastline, not seabed depth/bathymetry. The distance
// bake excludes polygon cell boundaries and the artificial inland 220m limit.
import * as T from './vendor/three.module.min.js';
import {COAST_DISTANCE_META,COAST_DISTANCE_GZIP} from './coast-distance-data.js';
import {WEST_COAST_META,WEST_COAST_GZIP} from './west-coast-distance-data.js';
async function prepareCoastDistance(encoded,meta){
 const raw=new Uint8Array(await new Response(new Blob([decodeGeoBytes(encoded)]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
 if(raw.length!==meta.width*meta.height)throw Error('Invalid N50 shore distance field');
 return encodeByteRuns(raw);
}
const [eastBacking,westBacking]=await Promise.all([prepareCoastDistance(COAST_DISTANCE_GZIP,COAST_DISTANCE_META),prepareCoastDistance(WEST_COAST_GZIP,WEST_COAST_META)]);
function distanceTexture(codec,meta,label){
 const t=new T.DataTexture(null,meta.width,meta.height,T.RedFormat,T.UnsignedByteType);
 installImmutableTexelBacking(t,()=>codec.decode(),{byteLength:codec.length,packedBytes:codec.bytes,copyRows:codec.copyRows,label});
 t.colorSpace=T.NoColorSpace;t.minFilter=t.magFilter=T.LinearFilter;t.generateMipmaps=false;t.needsUpdate=true;return t;
}
export {COAST_DISTANCE_META};
export const COAST_DISTANCE_GLSL=`
uniform sampler2D uCoastDistance,uWestCoastDistance;uniform vec4 uCoastBounds,uWestCoastBounds;uniform vec2 uCoastCS;
float coastDistanceMeters(vec2 p){
 vec2 en=vec2(uCoastCS.x*p.x-uCoastCS.y*p.y,-uCoastCS.y*p.x-uCoastCS.x*p.y);vec2 uv=(en-uCoastBounds.xy)/uCoastBounds.zw;
 float gate=smoothstep(0.,.009,min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y)));
 float east=texture2D(uCoastDistance,clamp(uv,0.,1.)).r*72.;
 if(gate>.9999)return east; // retain original eastern texture at original resolution
 vec2 westUV=(en-uWestCoastBounds.xy)/uWestCoastBounds.zw;
 vec2 westMargin=min(westUV,1.-westUV)*uWestCoastBounds.zw;
 float westGate=smoothstep(0.,250.,min(westMargin.x,westMargin.y));
 float west=mix(72.,texture2D(uWestCoastDistance,clamp(westUV,0.,1.)).r*72.,westGate);
 return mix(west,east,gate);
}
`;
// Directional broadband derivative spectrum; unchanged GPU atlas dimensions and sampling.
const TAU=Math.PI*2,N=128,clamp=x=>Math.max(-1,Math.min(1,x));
function rng(seed=2755605143){return()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return(seed>>>0)/4294967296;};}
function spectrumWaves(){const random=rng(),waves=[];for(const [lo,hi,count,energy] of [[2,5.5,18,.72],[5.5,12,42,.22],[12,22,36,.06]]){const pool=[];for(let ky=-22;ky<=22;ky++)for(let kx=0;kx<=22;kx++){if(kx===0&&ky<=0)continue;const k=Math.hypot(kx,ky);if(k<lo||k>=hi)continue;const along=(.88*kx+.475*ky)/k,dir=.28+.72*along*along,shape=dir/Math.pow(k,1.8),rank=-Math.log(Math.max(random(),1e-9))/shape;pool.push({kx,ky,k,dir,rank});}pool.sort((a,b)=>a.rank-b.rank||a.kx-b.kx||a.ky-b.ky);const chosen=pool.slice(0,count);let wsum=0;for(const p of chosen){p.weight=p.dir*(.75+.5*random())/Math.pow(p.k,1.8);wsum+=p.weight;}for(const p of chosen)waves.push([p.kx,p.ky,Math.sqrt(energy*p.weight/wsum),TAU*random()]);}return waves;}
function encode(sx,sz,sum,n,target=.59,peakCap=Infinity){const data=new Uint8Array(n*n*4),gain=target/Math.sqrt(sum/(n*n));let rms=0,peak=0;for(let i=0;i<sx.length;i++){let x=clamp(sx[i]*gain),z=clamp(sz[i]*gain);let mag=Math.hypot(x,z);if(mag>peakCap){x*=peakCap/mag;z*=peakCap/mag;}rms+=x*x+z*z;peak=Math.max(peak,Math.hypot(x,z));data[i*4]=Math.round(127.5+127.5*x);data[i*4+1]=Math.round(127.5+127.5*z);data[i*4+2]=Math.round(255*Math.max(0,Math.min(1,.45+.35*Math.hypot(x,z))));data[i*4+3]=255;}return{data,stats:{rmsSlope:Math.sqrt(rms/(n*n)),peakSlope:peak,gain}};}
function broadband(){const n=N,sx=new Float32Array(n*n),sz=new Float32Array(n*n),cx=new Float64Array(n),tx=new Float64Array(n),cz=new Float64Array(n),tz=new Float64Array(n),waves=spectrumWaves();for(const[k,l,amp,ph]of waves){const d=Math.hypot(k,l),ax=amp*k/d,az=amp*l/d;for(let x=0;x<n;x++){const t=TAU*k*x/n+ph;cx[x]=Math.cos(t);tx[x]=Math.sin(t);}for(let z=0;z<n;z++){const t=TAU*l*z/n;cz[z]=Math.cos(t);tz[z]=Math.sin(t);}for(let z=0;z<n;z++){const c=cz[z],s=tz[z],off=z*n;for(let x=0;x<n;x++){const f=cx[x]*c-tx[x]*s,i=off+x;sx[i]+=ax*f;sz[i]+=az*f;}}}let sum=0;for(let i=0;i<sx.length;i++)sum+=sx[i]*sx[i]+sz[i]*sz[i];const out=encode(sx,sz,sum,n,.599,1.25);for(let channel=0;channel<2;channel++){let total=0;for(let i=0;i<n*n;i++)total+=out.data[4*i+channel];let delta=n*n*127.5-total;if(delta===0)continue;const sign=Math.sign(delta);for(let k=0;delta!==0&&k<n*n*2;k++){const i=(k*4051+7217+channel*997)%(n*n),j=i*4;const a=out.data[j]/127.5-1,b=out.data[j+1]/127.5-1;if(Math.hypot(a,b)>.98)continue;const v=out.data[j+channel]+sign;if(v<1||v>254)continue;out.data[j+channel]=v;delta-=sign;}if(delta!==0)throw Error('Ripple DC balance failed');}// Rotate the periodic atlas origin to a measured typical-gradient seam.
 const stride=n*4,row=new Uint8Array(stride),shiftX=32,shiftZ=96;
 for(let z=0;z<n;z++){const off=z*stride;row.set(out.data.subarray(off,off+stride));out.data.set(row.subarray(shiftX*4),off);out.data.set(row.subarray(0,shiftX*4),off+(n-shiftX)*4);}
 for(let group=0;group<32;group++){let cur=group;row.set(out.data.subarray(cur*stride,(cur+1)*stride));for(let k=0;k<3;k++){const next=(cur+shiftZ)%n;out.data.copyWithin(cur*stride,next*stride,(next+1)*stride);cur=next;}out.data.set(row,cur*stride);}
 return {...out,waves};}
export function makeRippleNormal(){
 const n=N,{data,stats:raw}=broadband();
 const tex=new T.DataTexture(data,n,n,T.RGBAFormat);tex.colorSpace=T.NoColorSpace;tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.minFilter=T.LinearMipmapLinearFilter;tex.magFilter=T.LinearFilter;tex.generateMipmaps=true;tex.anisotropy=2;tex.needsUpdate=true;
 return {texture:tex,stats:{size:n,layersLow:2,layersHigh:3,rmsSlope:raw.rmsSlope,peakSlope:raw.peakSlope,mipmapped:true,periodic:true}};
}
let shared=null;
export function makeCoastalWaterUniforms(){
 if(shared)return shared;
 const m=COAST_DISTANCE_META,w=WEST_COAST_META,t=distanceTexture(eastBacking,m,'east coastline'),west=distanceTexture(westBacking,w,'west coastline'),normal=makeRippleNormal();
 shared={uniforms:{uCoastDistance:{value:t},uWestCoastDistance:{value:west},uWestCoastBounds:{value:new T.Vector4(w.minE,w.minN,w.maxE-w.minE,w.maxN-w.minN)},uCoastBounds:{value:new T.Vector4(m.minE,m.minN,m.maxE-m.minE,m.maxN-m.minN)},uCoastCS:{value:new T.Vector2(Math.cos(.223133453),Math.sin(.223133453))},uRippleNormal:{value:normal.texture}},stats:{shore:m,westShore:w,ripple:normal.stats}};return shared;
}
export const RIPPLE_NORMAL_GLSL=`
uniform sampler2D uRippleNormal;
vec2 coastalRippleSlopes(vec2 p,vec2 wind,float quality,vec2 dx,vec2 dy){
 mat2 r1=mat2(.927,-.375,.375,.927),r2=mat2(.342,-.940,.940,.342),r3=mat2(.866,.500,-.500,.866);
 vec2 a=(textureGrad(uRippleNormal,r1*p/64.+wind*.047,r1*dx/64.,r1*dy/64.).rg*2.-1.);
 vec2 b=(textureGrad(uRippleNormal,r2*p/17.3-wind*.10+vec2(.23,.76),r2*dx/17.3,r2*dy/17.3).rg*2.-1.);
 vec2 slope=transpose(r1)*a*.102+transpose(r2)*b*.077;
 if(quality>.5){vec2 c=(textureGrad(uRippleNormal,r3*p/4.7+wind*.28+vec2(.72,.14),r3*dx/4.7,r3*dy/4.7).rg*2.-1.);slope+=transpose(r3)*c*.027;}
 return slope;
}
`;
