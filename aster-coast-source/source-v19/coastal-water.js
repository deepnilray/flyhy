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
const TAU=2*Math.PI;
export function makeRippleNormal(){
 const n=128,data=new Uint8Array(n*n*4),sx=new Float32Array(n*n),sz=new Float32Array(n*n);let sum=0;
 // Periodic directional harmonic height field differentiated analytically. The
 // 2D texture contains signed slope components, not a painted repeating color.
 // Integer wave vectors tile perfectly; two/three independently rotated layers
 // are sampled at distinct spatial scales and directions in the water shader.
 const waves=[[2,1,.65,1.11],[1,3,.55,2.83],[4,-2,.48,5.17],[-2,5,.42,.64],[5,3,.36,3.59],[1,-6,.28,5.86],[7,-4,.22,2.48],[-5,8,.17,.9],[12,5,.10,4.12],[8,-11,.08,5.20]];
 for(let z=0;z<n;z++)for(let x=0;x<n;x++){let u=x/n,v=z/n,a=0,b=0;for(const[k,l,amp,ph]of waves){const d=Math.hypot(k,l),f=amp*Math.cos(TAU*(k*u+l*v)+ph);a+=f*k/d;b+=f*l/d;}let i=z*n+x;sx[i]=a;sz[i]=b;sum+=a*a+b*b;}
 const gain=.59/Math.sqrt(sum/(n*n));let rms=0,peak=0;for(let i=0;i<sx.length;i++){const x=Math.max(-1,Math.min(1,sx[i]*gain)),z=Math.max(-1,Math.min(1,sz[i]*gain));rms+=x*x+z*z;peak=Math.max(peak,Math.hypot(x,z));data[i*4]=Math.round(127.5+127.5*x);data[i*4+1]=Math.round(127.5+127.5*z);data[i*4+2]=Math.round(255*Math.max(0,Math.min(1,.45+.35*Math.hypot(x,z))));data[i*4+3]=255;}
 const tex=new T.DataTexture(data,n,n,T.RGBAFormat);tex.colorSpace=T.NoColorSpace;tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.minFilter=T.LinearMipmapLinearFilter;tex.magFilter=T.LinearFilter;tex.generateMipmaps=true;tex.anisotropy=2;tex.needsUpdate=true;
 return {texture:tex,stats:{size:n,layersLow:2,layersHigh:3,rmsSlope:Math.sqrt(rms/(n*n)),peakSlope:peak,mipmapped:true,periodic:true}};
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
