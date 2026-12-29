// Original integration of the independently audited N50/DTM coastline masks.
// One source classification, used by both terrain and sea materials; no
// duplicate renderer, no replacement mesh, no DEM or physics mutation.
import * as T from '../../source-v19/vendor/three.module.min.js';
import {FRAME,toProjected} from './world-frame.js';
const G=Object.freeze({width:2760,height:2000,minE:415200,maxN:7588200,step:30,size:5520000});
const L=Object.freeze({width:2280,height:2300,minE:439000,maxN:7558100,step:5,size:5244000});
const CODES=Object.freeze({UNKNOWN:0,UNCERTAIN:32,LAKE:64,DRY:128,SEA:255});
const TOTAL=G.size+L.size, MASK_BYTES=TOTAL/2;
const COAST_CODES=[0,32,64,128,255];
function nibble(code){const i=COAST_CODES.indexOf(code);if(i<0)throw Error("Invalid coastal confidence code");return i;}
const URLS={
 global:new URL('./coast-assets/coast-global-guarded.gz',import.meta.url),
 local:new URL('./coast-assets/coast-local-5m.gz',import.meta.url),
 photo:new URL('./coast-assets/leknes-sentinel2-10m.jpg',import.meta.url)
};
const SHA={
 global:'51c14429709325bbdf6d78d49ef024fcd67f2317965652082ec92c8c47384d9b',
 local:'0b0c85f3d41a1fdfe1e3fd58dc78111d0c1d3a3b19c6e66fe2d89116e0b15b61',
 photo:'e5d3e0c0e6c6f003c689eb573f9b282bb194cec29b710ddde26f41187fac3a58'
};
const RAW_SHA={global:'76a22889d9d5f4bc0cadcc5cd885917bbc14fa7ac50ccf4e0ef229278dcbebfc',local:'ecacf7223ce74e31594d6fc8518b360b7ea77a5e6703380b4a054cf4548a7ef5'};
async function digest(b){return [...new Uint8Array(await crypto.subtle.digest('SHA-256',b))].map(x=>x.toString(16).padStart(2,'0')).join('')}
async function checked(url,expected){const r=await fetch(url);if(!r.ok)throw Error('Required geography asset unavailable: '+r.status);const b=await r.arrayBuffer();if(await digest(b)!==expected)throw Error('Geography asset integrity verification failed');return b;}
async function maskData(key,size){const b=await checked(URLS[key],SHA[key]);const bytes=new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());if(bytes.byteLength!==size||await digest(bytes)!==RAW_SHA[key])throw Error('Coastal mask dimensions/integrity failed');return bytes}
function index(e,n,m){const x=Math.floor((e-m.minE)/m.step),y=Math.floor((m.maxN-n)/m.step);return x>=0&&y>=0&&x<m.width&&y<m.height?y*m.width+x:-1;}
export function classifyPacked(data,e,n){const i=index(e,n,L);if(i>=0)return data[G.size+i];const j=index(e,n,G);return j>=0?data[j]:CODES.UNKNOWN}
export function classifyWorld(data,x,z){const {east,north}=toProjected(x,z);return classifyPacked(data,east,north);}
export const COAST_LAYOUT=Object.freeze({global:G,local:L,total:TOTAL,codes:CODES});
export async function prepareCoastalRenderContract({quality='low'}={}){
 const [g,l,jpg]=await Promise.all([maskData('global',G.size),maskData('local',L.size),checked(URLS.photo,SHA.photo)]);
 // Native source is 2400². Tier cap avoids silently spending 28MiB for
 // every 844×390 Low phone. Keep source original in package.
 const size=quality==='high'?2400:quality==='medium'?1200:800;
 const bitmap=await createImageBitmap(new Blob([jpg],{type:'image/jpeg'}),{resizeWidth:size,resizeHeight:size,resizeQuality:'high',imageOrientation:'none'});
 return {g,l,bitmap,size};
}
const DECL=`
uniform sampler2D uCoastPacked;
uniform vec2 uCoastPackedSize,uCoastGlobalOrigin,uCoastLocalOrigin;uniform float uCoastMaskStart;
vec2 coastalEN(vec2 p){return vec2(.9752088472092223*p.x-.22128647569352214*p.y,-.22128647569352214*p.x-.9752088472092223*p.y);}
float coastByte(float idx){
 vec2 xy=vec2(mod(idx,uCoastPackedSize.x),floor(idx/uCoastPackedSize.x));
 return floor(texture2D(uCoastPacked,(xy+.5)/uCoastPackedSize).r*255.+.5);
}
float coastLookup(float idx){
 float byte=coastByte(uCoastMaskStart+floor(idx*.5));
 float k=mod(idx,2.)<.5?floor(byte/16.):mod(byte,16.);
 return k<.5?0.:k<1.5?32.:k<2.5?64.:k<3.5?128.:255.;
}
float coastalCode(vec2 p){
 vec2 en=coastalEN(p);
 vec2 g=floor(vec2(en.x-uCoastGlobalOrigin.x,uCoastGlobalOrigin.y-en.y)/30.);
 vec2 l=floor(vec2(en.x-uCoastLocalOrigin.x,uCoastLocalOrigin.y-en.y)/5.);
 if(all(greaterThanEqual(l,vec2(0.)))&&all(lessThan(l,vec2(2280.,2300.))))return coastLookup(5520000.+l.y*2280.+l.x);
 if(all(greaterThanEqual(g,vec2(0.)))&&all(lessThan(g,vec2(2760.,2000.))))return coastLookup(g.y*2760.+g.x);
 return 0.;
}
`;
const DIST=`
uniform vec4 uCoastDistanceGridEast,uCoastDistanceGridWest;
float packedDistance(vec2 uv,vec4 grid){
 vec2 atlasUV=(grid.xy+clamp(uv*grid.zw,vec2(.5),grid.zw-.5))/uCoastPackedSize;
 return texture2D(uCoastPacked,atlasUV).r*72.;
}
float coastDistanceMeters(vec2 p){
 vec2 en=vec2(uCoastCS.x*p.x-uCoastCS.y*p.y,-uCoastCS.y*p.x-uCoastCS.x*p.y);vec2 uv=(en-uCoastBounds.xy)/uCoastBounds.zw;
 float gate=smoothstep(0.,.009,min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y)));
 float east=packedDistance(clamp(uv,0.,1.),uCoastDistanceGridEast);
 if(gate>.9999)return east;
 vec2 westUV=(en-uWestCoastBounds.xy)/uWestCoastBounds.zw;
 vec2 westMargin=min(westUV,1.-westUV)*uWestCoastBounds.zw;
 float westGate=smoothstep(0.,250.,min(westMargin.x,westMargin.y));
 float west=mix(72.,packedDistance(clamp(westUV,0.,1.),uCoastDistanceGridWest),westGate);
 return mix(west,east,gate);
}
`;
function packDistanceShader(shader){
 shader=replaceChecked(shader,'uniform sampler2D uCoastDistance,uWestCoastDistance;uniform vec4 uCoastBounds,uWestCoastBounds;uniform vec2 uCoastCS;','uniform vec4 uCoastBounds,uWestCoastBounds;uniform vec2 uCoastCS;');
 const start=shader.indexOf('float coastDistanceMeters(vec2 p){'),end=shader.indexOf('\n}',start);
 if(start<0||end<0)throw Error('Measured distance shader integration hook absent');
 return shader.slice(0,start)+DIST+shader.slice(end+2);
}
function replaceChecked(text,hook,replacement){if(!text.includes(hook))throw Error('Coastal shader integration hook absent: '+hook);return text.replace(hook,replacement)}
export function installCoastalRenderContract(view,prepared,terrain,{enabled=true}={}){
 const max=view.renderer.capabilities.maxTextureSize;
 // One R8 texture places both original distance maps into separate
 // rectangles, then packs confidence nibbles in the remaining rows.
 // The distance coordinates clamp to texel centers at each rectangle
 // edge, so original hardware LINEAR filtering cannot bleed. Mask lookups
 // hit exact texel centers and round to byte. No additional sampler slots.
 const east=view.atmo.water.material.uniforms.uCoastDistance.value.image,west=view.atmo.water.material.uniforms.uWestCoastDistance.value.image;
 if(east.data.length!==east.width*east.height||west.data.length!==west.width*west.height)throw Error('Measured distance raster dimensions invalid');
 const width=Math.min(4096,max),westX=east.width,maskY=Math.max(east.height,west.height),maskStart=maskY*width,height=maskY+Math.ceil(MASK_BYTES/width);
 if(width<east.width+west.width||height>max||width*height>=16777216){
  // Guaranteed WebGL2 texture limits may be 2048. Never prevent flight or
  // hide measured terrain when the optional packed GPU atlas is too large.
  // Keep conservative audited coastal classification in a compact CPU mask;
  // render the original visible terrain and original two distance textures.
  const cpu=new Uint8Array(MASK_BYTES);for(const [data,offset] of [[prepared.g,0],[prepared.l,G.size/2]])for(let i=0;i<data.byteLength;i+=2)cpu[offset+i/2]=nibble(data[i])*16+nibble(data[i+1]);
  prepared.g=prepared.l=null;prepared.bitmap?.close();
  let collisionCorrections=0,sourceConflicts=0;
  const sampleCode=(x,z)=>{const {east,north}=toProjected(x,z);let i=index(east,north,L);if(i>=0)i+=G.size;else i=index(east,north,G);if(i<0)return CODES.UNKNOWN;const byte=cpu[Math.floor(i/2)];return COAST_CODES[i%2?byte%16:Math.floor(byte/16)];};
  return Object.freeze({sampleCode,surfaceHeight(x,z){const old=view.surfaceHeight(x,z);if(!enabled||sampleCode(x,z)!==CODES.SEA)return old;if(terrain.rawHeight(x,z)>0.001){sourceConflicts++;return old;}if(old>0.001)collisionCorrections++;return Math.max(0,view.coastalRoofHeight?.(x,z)??-Infinity);},
   info:()=>({model:'guarded N50 CPU mask + original visible geography',enabled:false,visualFallback:true,reason:'GPU texture dimension budget',gpuMaxTextureSize:max,signedNibbleBytes:cpu.byteLength,collisionCorrections,sourceConflicts}),dispose(){}}); 
 }
 const packed=new Uint8Array(width*height);
 for(const [data,offset] of [[prepared.g,maskStart],[prepared.l,maskStart+G.size/2]])for(let i=0;i<data.byteLength;i+=2)packed[offset+i/2]=nibble(data[i])*16+nibble(data[i+1]);
 for(let y=0;y<east.height;y++)packed.set(east.data.subarray(y*east.width,(y+1)*east.width),y*width);
 for(let y=0;y<west.height;y++)packed.set(west.data.subarray(y*west.width,(y+1)*west.width),y*width+westX);
 prepared.g=prepared.l=null;
 const mask=new T.DataTexture(packed,width,height,T.RedFormat,T.UnsignedByteType);
 mask.colorSpace=T.NoColorSpace;mask.minFilter=mask.magFilter=T.LinearFilter;mask.generateMipmaps=false;mask.unpackAlignment=1;mask.needsUpdate=true;
 const photo=new T.Texture(prepared.bitmap);photo.flipY=false;photo.colorSpace=T.SRGBColorSpace;photo.minFilter=T.LinearMipmapLinearFilter;photo.magFilter=T.LinearFilter;photo.generateMipmaps=true;photo.needsUpdate=true;
 const uniform={
  uCoastPacked:{value:mask},uCoastPackedSize:{value:new T.Vector2(width,height)},
  uCoastGlobalOrigin:{value:new T.Vector2(G.minE-FRAME.east,G.maxN-FRAME.north)},
  uCoastLocalOrigin:{value:new T.Vector2(L.minE-FRAME.east,L.maxN-FRAME.north)},
  uCoastMaskStart:{value:maskStart},uCoastDistanceGridEast:{value:new T.Vector4(0,0,east.width,east.height)},uCoastDistanceGridWest:{value:new T.Vector4(westX,0,west.width,west.height)}
 };
 const photoUniform={uLeknesActualPhoto:{value:photo},uLeknesPhotoOrigin:{value:new T.Vector2(428000-FRAME.east,7568000-FRAME.north)}};
 const land=view.terrain.mat,sea=view.atmo.water.material;
 const originalHook=land.onBeforeCompile,originalKey=land.customProgramCacheKey,originalSea=sea.fragmentShader;
 if(enabled){
  land.onBeforeCompile=function(s,r){
   originalHook.call(this,s,r);
   Object.assign(s.uniforms,uniform,photoUniform);
   s.fragmentShader=packDistanceShader(s.fragmentShader);
   s.fragmentShader=replaceChecked(s.fragmentShader,'#include <common>','#include <common>\n'+DECL+'\nuniform sampler2D uLeknesActualPhoto;uniform vec2 uLeknesPhotoOrigin;');
   const coastHook='float dist=length(cameraPosition-rockWorld);';
   s.fragmentShader=replaceChecked(s.fragmentShader,coastHook,`
     // A positive DEM interpolation over confirmed marine cells must not
     // draw false islands or coplanar flicker. Exact-positive shore and all
     // unknown/mixed cells retain the existing measured geometry.
     float mappedCoastCode=coastalCode(rockWorld.xz);
     if(mappedCoastCode>254.)discard;
     `+coastHook);
   const satHook='float satEdge=max(eastGate,regionGate);';
   s.fragmentShader=replaceChecked(s.fragmentShader,satHook,`
     vec2 photoEN=coastalEN(xy);
     vec2 actualPhotoUV=vec2(photoEN.x-uLeknesPhotoOrigin.x,uLeknesPhotoOrigin.y-photoEN.y)/24000.;
     float actualPhotoGate=smoothstep(0.,240./24000.,min(min(actualPhotoUV.x,actualPhotoUV.y),min(1.-actualPhotoUV.x,1.-actualPhotoUV.y)));
     float actualPhotoEdge=min(min(actualPhotoUV.x,actualPhotoUV.y),min(1.-actualPhotoUV.x,1.-actualPhotoUV.y));
     if(actualPhotoEdge<0.)actualPhotoGate=0.;
     vec2 actualPhotoDx=dFdx(actualPhotoUV),actualPhotoDy=dFdy(actualPhotoUV);
     float satEdge=max(max(eastGate,regionGate),actualPhotoGate);
   `);
   const imageHook='// The image contains daylight shadows and observed colour, not measured material albedo.';
   s.fragmentShader=replaceChecked(s.fragmentShader,imageHook,`
     if(actualPhotoGate>.001){
       vec3 detailObs=textureGrad(uLeknesActualPhoto,clamp(actualPhotoUV,0.,1.),actualPhotoDx,actualPhotoDy).rgb;
       observed=mix(observed,detailObs,actualPhotoGate);
     }
     // On mapped dry terrain only, suppress marine-looking Sentinel
     // mixed-pixel contamination; preserve naturally cool high slopes.
     float dryMarineMix=(abs(mappedCoastCode-128.)<.25?1.:0.)*(1.-smoothstep(2.,15.,h))*smoothstep(.008,.048,observed.b-observed.g);
     observed=mix(observed,layer,clamp(dryMarineMix*.92,0.,1.));
     `+imageHook);
  };
  land.customProgramCacheKey=function(){return originalKey.call(this)+'|signed-coast-10m-photo-v1'};
  land.needsUpdate=true;
  // Water optics retain original shared atmosphere, detailed ripples,
  // rain response, measured bathymetry and solar/planar reflectance.
  Object.assign(sea.uniforms,uniform);
  sea.fragmentShader=replaceChecked(DECL+'\n'+packDistanceShader(originalSea),'void main(){',`void main(){
   float mappedCoastCode=coastalCode(vWorld.xz);
   if(abs(mappedCoastCode-128.)<.25||abs(mappedCoastCode-64.)<.25)discard;
  `);
  // Bounded absorption coefficient on body only; reflected sky and
  // naturally bright low-angle Fresnel remain physically motivated.
  sea.fragmentShader=replaceChecked(sea.fragmentShader,'vec3 col=mix(waterBody,refl,fres);','vec3 col=mix(waterBody*vec3(.64,.78,.90),refl,fres);');
  sea.needsUpdate=true;
 }
 let collisionCorrections=0,sourceConflicts=0;
 const sampleCode=(x,z)=>{const {east,north}=toProjected(x,z);let i=index(east,north,L);
  if(i>=0)i+=G.size;else i=index(east,north,G);if(i<0)return CODES.UNKNOWN;
  const q=packed[maskStart+Math.floor(i/2)],n=i%2?q%16:Math.floor(q/16);return COAST_CODES[n];
 };
 return Object.freeze({
  sampleCode,
  surfaceHeight(x,z){
   const old=view.surfaceHeight(x,z);
   if(!enabled||sampleCode(x,z)!==CODES.SEA)return old;
   // Do not erase an independently positive measured elevation. Marine
   // mask is guarded against source disagreement; any runtime conflict
   // remains collision-conservative and counts in QA.
   if(terrain.rawHeight(x,z)>0.001){sourceConflicts++;return old}
   if(old>0.001)collisionCorrections++;
   return Math.max(0,view.coastalRoofHeight?.(x,z)??-Infinity);
  },
  info:()=>({model:'guarded N50 shared signed coastline',enabled,texture:[width,height],atlasBytes:packed.byteLength,photoNative:[2400,2400],photoTier:[prepared.size,prepared.size],photoGPUEstimatedBytes:Math.ceil(prepared.size*prepared.size*4*4/3),netSamplerChange:{terrain:0,sea:-1},packedDistanceBytes:east.data.length+west.data.length,signedNibbleBytes:MASK_BYTES,gpuMaxFragmentSamplers:view.renderer.capabilities.maxTextures,collisionCorrections,sourceConflicts}),
  dispose(){land.onBeforeCompile=originalHook;land.customProgramCacheKey=originalKey;land.needsUpdate=true;sea.fragmentShader=originalSea;for(const key of Object.keys(uniform))delete sea.uniforms[key];sea.needsUpdate=true;mask.dispose();photo.dispose();prepared.bitmap.close();}
 });
}
