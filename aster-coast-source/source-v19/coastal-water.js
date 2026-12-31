// Shared real marine shoreline distance + periodic derivative normal texture.
// N50 is actual dry-land coastline, not seabed depth/bathymetry. The distance
// bake excludes polygon cell boundaries and the artificial inland 220m limit.
import * as T from './vendor/three.module.min.js';
import {COAST_DISTANCE_META,COAST_DISTANCE_GZIP} from './coast-distance-data.js';
import {WEST_COAST_META,WEST_COAST_GZIP} from './west-coast-distance-data.js';
const raw=Uint8Array.from(atob(COAST_DISTANCE_GZIP),c=>c.charCodeAt(0));
const coastBytes=new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
if(coastBytes.length!==COAST_DISTANCE_META.width*COAST_DISTANCE_META.height)throw Error('Invalid N50 shore distance field');
const westPacked=Uint8Array.from(atob(WEST_COAST_GZIP),c=>c.charCodeAt(0));
const westBytes=new Uint8Array(await new Response(new Blob([westPacked]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
if(westBytes.length!==WEST_COAST_META.width*WEST_COAST_META.height)throw Error('Invalid west N50 distance field');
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
const TAU=2*Math.PI;
export function makeRippleNormal(){
 const n=128,data=new Uint8Array(n*n*4),sx=new Float32Array(n*n),sz=new Float32Array(n*n);let sum=0;
 // Periodic directional harmonic height field differentiated analytically. The
 // 2D texture contains signed slope components, not a painted repeating color.
 // Integer wave vectors tile perfectly; two/three independently rotated layers
 // are sampled at distinct spatial scales and directions in the water shader.
 // A broad deterministic spectrum keeps a few low harmonics from
 // printing a checkerboard over the airborne view. Build once, with
 // cached circular phases rather than one trig call per wave per texel.
 const waves=[],cosine=Float32Array.from({length:n},(_,i)=>Math.cos(TAU*i/n));
 let seed=19653;
 const draw=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
 for(let j=0;j<80;j++){
  const angle=(draw()+draw()-1)*1.65+.22,frequency=4+draw()*23;
  waves.push([Math.round(Math.cos(angle)*frequency),Math.round(Math.sin(angle)*frequency),1/Math.sqrt(frequency),Math.floor(draw()*n)]);
 }
 for(const [k,l,amp,phase] of waves){
  const scale=amp/Math.hypot(k,l);
  for(let z=0,i=0;z<n;z++)for(let x=0;x<n;x++,i++){
   const slope=scale*cosine[(k*x+l*z+phase)&(n-1)];
   sx[i]+=slope*k;sz[i]+=slope*l;
  }
 }
 for(let i=0;i<sx.length;i++)sum+=sx[i]*sx[i]+sz[i]*sz[i];
 const gain=.59/Math.sqrt(sum/(n*n));let rms=0,peak=0;for(let i=0;i<sx.length;i++){const x=Math.max(-1,Math.min(1,sx[i]*gain)),z=Math.max(-1,Math.min(1,sz[i]*gain));rms+=x*x+z*z;peak=Math.max(peak,Math.hypot(x,z));data[i*4]=Math.round(127.5+127.5*x);data[i*4+1]=Math.round(127.5+127.5*z);data[i*4+2]=Math.round(255*Math.max(0,Math.min(1,.45+.35*Math.hypot(x,z))));data[i*4+3]=255;}
 const tex=new T.DataTexture(data,n,n,T.RGBAFormat);tex.colorSpace=T.NoColorSpace;tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.minFilter=T.LinearMipmapLinearFilter;tex.magFilter=T.LinearFilter;tex.generateMipmaps=true;tex.anisotropy=2;tex.needsUpdate=true;
 return {texture:tex,stats:{size:n,layersLow:2,layersHigh:3,rmsSlope:Math.sqrt(rms/(n*n)),peakSlope:peak,mipmapped:true,periodic:true}};
}
let shared=null;
export function makeCoastalWaterUniforms(){
 if(shared)return shared;
 const m=COAST_DISTANCE_META,t=new T.DataTexture(coastBytes,m.width,m.height,T.RedFormat,T.UnsignedByteType);t.colorSpace=T.NoColorSpace;t.minFilter=t.magFilter=T.LinearFilter;t.generateMipmaps=false;t.needsUpdate=true;const normal=makeRippleNormal(),w=WEST_COAST_META,west=new T.DataTexture(westBytes,w.width,w.height,T.RedFormat,T.UnsignedByteType);west.colorSpace=T.NoColorSpace;west.minFilter=west.magFilter=T.LinearFilter;west.generateMipmaps=false;west.needsUpdate=true;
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
