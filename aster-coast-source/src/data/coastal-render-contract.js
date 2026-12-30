// Original integration of the independently audited N50/DTM coastline masks.
// One source classification, used by both terrain and sea materials; no
// duplicate renderer, no replacement mesh, no DEM or physics mutation.
import * as T from '../../source-v19/vendor/three.module.min.js';
import {releaseCoastalDistanceSources,restoreCoastalDistanceSources} from '../../source-v19/coastal-water.js';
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
 photo:new URL('./coast-assets/leknes-sentinel2-10m.jpg',import.meta.url),
 reine:new URL('./coast-assets/reine-sentinel2-relief.webp',import.meta.url),
 reineDistance:new URL('./coast-assets/reine-coast-distance-10m.gz',import.meta.url)
};
const SHA={
 global:'51c14429709325bbdf6d78d49ef024fcd67f2317965652082ec92c8c47384d9b',
 local:'0b0c85f3d41a1fdfe1e3fd58dc78111d0c1d3a3b19c6e66fe2d89116e0b15b61',
 photo:'e5d3e0c0e6c6f003c689eb573f9b282bb194cec29b710ddde26f41187fac3a58',
 reine:'051c0bfc9075c6236ed0fdc62d73e5566200179ee1f5e059c4755e6a1c08b6d0',
 reineDistance:'a43d67ca3e56847d3e66a0d5a7d8177eae84150565496511d9298d5226bed19b'
};
const RAW_SHA={global:'76a22889d9d5f4bc0cadcc5cd885917bbc14fa7ac50ccf4e0ef229278dcbebfc',local:'ecacf7223ce74e31594d6fc8518b360b7ea77a5e6703380b4a054cf4548a7ef5',reineDistance:'4bd6d7dbb78d5470ce888182e5b58644507f5fdc9d9644477def8936be7b8806'};
async function digest(b){return [...new Uint8Array(await crypto.subtle.digest('SHA-256',b))].map(x=>x.toString(16).padStart(2,'0')).join('')}
async function checked(url,expected){const r=await fetch(url);if(!r.ok)throw Error('Required geography asset unavailable: '+r.status);const b=await r.arrayBuffer();if(await digest(b)!==expected)throw Error('Geography asset integrity verification failed');return b;}
async function maskData(key,size){const b=await checked(URLS[key],SHA[key]);const bytes=new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());if(bytes.byteLength!==size||await digest(bytes)!==RAW_SHA[key])throw Error('Coastal mask dimensions/integrity failed');return bytes}
function index(e,n,m){const x=Math.floor((e-m.minE)/m.step),y=Math.floor((m.maxN-n)/m.step);return x>=0&&y>=0&&x<m.width&&y<m.height?y*m.width+x:-1;}
export function classifyPacked(data,e,n){const i=index(e,n,L);if(i>=0)return data[G.size+i];const j=index(e,n,G);return j>=0?data[j]:CODES.UNKNOWN}
export function classifyWorld(data,x,z){const {east,north}=toProjected(x,z);return classifyPacked(data,east,north);}
export const COAST_LAYOUT=Object.freeze({global:G,local:L,total:TOTAL,codes:CODES});
// A single active local photo sampler. Reine is a real 10m Sentinel-2
// surface-reflectance crop, and the existing Leknes tile remains unchanged.
// Both cannot consume GPU texture memory simultaneously.
export const LOCAL_PHOTOS=Object.freeze({
 leknes:Object.freeze({asset:'photo',minE:428000,maxN:7568000,span:24000,native:2400,kind:0}),
 reine:Object.freeze({asset:'reine',minE:415200,maxN:7546000,span:16000,native:1600,kind:1,mime:'image/webp'})
});
export function chooseLocalPhoto(position,current='leknes'){
 if(!position||!Number.isFinite(position.x)||!Number.isFinite(position.z))return 'leknes';
 const {east,north}=toProjected(position.x,position.z),r=LOCAL_PHOTOS.reine,m=current==='reine'?4100:2300;
 return east>=r.minE-m&&east<=r.minE+r.span+m&&north<=r.maxN+m&&north>=r.maxN-r.span-m?'reine':'leknes';
}
export function localPhotoSize(key,quality){
 const cap=quality==='high'||quality==='ultra'?2400:quality==='medium'?1200:800;
 return Math.min(LOCAL_PHOTOS[key].native,cap);
}
async function loadLocalPhoto(key,quality,source=null){
 const spec=LOCAL_PHOTOS[key],size=localPhotoSize(key,quality);
 // Reuse the one active, verified compressed file for same-region tier changes.
 // No repeated fetch, no persistent decoded bitmap cache, no extra GPU sampler.
 const blob=source||new Blob([await checked(URLS[spec.asset],SHA[spec.asset])],{type:spec.mime||'image/jpeg'});
 const bitmap=await createImageBitmap(blob,{resizeWidth:size,resizeHeight:size,resizeQuality:'high',imageOrientation:'none',...(spec.kind?{premultiplyAlpha:'none',colorSpaceConversion:'none'}:{})});
 return {bitmap,size,photoKey:key,photoBlob:blob};
}
export async function prepareCoastalRenderContract({quality='low',position=null}={}){
 const key=chooseLocalPhoto(position),[g,l,photo,reineDistance]=await Promise.all([maskData('global',G.size),maskData('local',L.size),loadLocalPhoto(key,quality).catch(error=>{if(key==='leknes')throw error;return loadLocalPhoto('leknes',quality)}),maskData('reineDistance',1000000).catch(()=>null)]);
 return {g,l,...photo,reineDistance};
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
uniform vec4 uCoastDistanceGridEast,uCoastDistanceGridWest,uReineDistanceBounds;uniform vec2 uReineDistanceOrigin;uniform float uReineDistanceReady;
float packedDistance(vec2 uv,vec4 grid){
 vec2 atlasUV=(grid.xy+clamp(uv*grid.zw,vec2(.5),grid.zw-.5))/uCoastPackedSize;
 return texture2D(uCoastPacked,atlasUV).r*72.;
}
// The 1000² source is folded into two 1000×501 overlapping bands
// in the already unused space below the east atlas. Exact shared row
// interpolation prevents any sampling seam or new texture allocation.
float packedReineDistance(vec2 uv){
 vec2 texel=clamp(uv*1000.,vec2(.5),vec2(999.5));float part=step(500.,texel.y);
 vec2 atlas=uReineDistanceOrigin+vec2(part*1000.+texel.x,texel.y-part*499.);
 return texture2D(uCoastPacked,atlas/uCoastPackedSize).r*72.;
}
float reineDistanceGate(vec2 p){
 vec2 en=vec2(uCoastCS.x*p.x-uCoastCS.y*p.y,-uCoastCS.y*p.x-uCoastCS.x*p.y);
 vec2 localUV=(en-uReineDistanceBounds.xy)/uReineDistanceBounds.zw;
 vec2 localMargin=min(localUV,1.-localUV)*uReineDistanceBounds.zw;
 return uReineDistanceReady*smoothstep(0.,220.,min(localMargin.x,localMargin.y));
}
float legacyCoastDistanceMeters(vec2 p){
 vec2 en=vec2(uCoastCS.x*p.x-uCoastCS.y*p.y,-uCoastCS.y*p.x-uCoastCS.x*p.y);
 vec2 uv=(en-uCoastBounds.xy)/uCoastBounds.zw;
 float gate=smoothstep(0.,.009,min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y)));
 float east=packedDistance(clamp(uv,0.,1.),uCoastDistanceGridEast);
 if(gate>.9999)return east;
 vec2 westUV=(en-uWestCoastBounds.xy)/uWestCoastBounds.zw;
 vec2 westMargin=min(westUV,1.-westUV)*uWestCoastBounds.zw;
 float westGate=smoothstep(0.,250.,min(westMargin.x,westMargin.y));
 float west=mix(72.,packedDistance(clamp(westUV,0.,1.),uCoastDistanceGridWest),westGate);
 return mix(west,east,gate);
}
float coastDistanceMeters(vec2 p){
 vec2 en=vec2(uCoastCS.x*p.x-uCoastCS.y*p.y,-uCoastCS.y*p.x-uCoastCS.x*p.y);
 vec2 localUV=(en-uReineDistanceBounds.xy)/uReineDistanceBounds.zw;
 float localGate=reineDistanceGate(p);
 if(localGate>.9999)return packedReineDistance(localUV);
 float oldDistance=legacyCoastDistanceMeters(p);
 if(localGate>.001)oldDistance=mix(oldDistance,packedReineDistance(localUV),localGate);return oldDistance;
}
`;
function packDistanceShader(shader){
 shader=replaceChecked(shader,'uniform sampler2D uCoastDistance,uWestCoastDistance;uniform vec4 uCoastBounds,uWestCoastBounds;uniform vec2 uCoastCS;','uniform vec4 uCoastBounds,uWestCoastBounds;uniform vec2 uCoastCS;');
 const start=shader.indexOf('float coastDistanceMeters(vec2 p){'),end=shader.indexOf('\n}',start);
 if(start<0||end<0)throw Error('Measured distance shader integration hook absent');
 return shader.slice(0,start)+DIST+shader.slice(end+2);
}
function replaceChecked(text,hook,replacement){if(!text.includes(hook))throw Error('Coastal shader integration hook absent: '+hook);return text.replace(hook,replacement)}
// Inland lake surface is always 1. Its original marine-distance lookup
// occurs solely in the unreachable lake<.5 branch. No geographic or
// shading operation in the actual inland path is replaced.
export function specializeInlandLakeDistance(shader){
 const decl='uniform sampler2D uCoastDistance,uWestCoastDistance;uniform vec4 uCoastBounds,uWestCoastBounds;uniform vec2 uCoastCS;';
 const start=shader.indexOf('float coastDistanceMeters(vec2 p){'),end=shader.indexOf('\n}',start);
 const branch=shader.indexOf('if(dist<10500.&&lake<.5){'),call=shader.indexOf('float actualCoast=uGeoWater>.5?coastDistanceMeters(p):72.;'),next=shader.indexOf('float ndv=',branch);
 if(start<0||end<0||branch<0||call<branch||next<call||shader.split(decl).length!==2)throw Error('Inland water coast-distance contract changed');
 let out=shader.slice(0,start)+shader.slice(end+2);
 out=replaceChecked(out,decl,'');
 out=replaceChecked(out,'float actualCoast=uGeoWater>.5?coastDistanceMeters(p):72.;','float actualCoast=72.;');
 if(/\buCoastDistance\b|\buWestCoastDistance\b|\bcoastDistanceMeters\b/.test(out))throw Error('Unexpected inland coast sampler use');
 return out;
}
export function installCoastalRenderContract(view,prepared,terrain,{enabled=true,releaseLegacyDistance=new URLSearchParams(globalThis.location?.search||'').get('coastDistanceRelease')==='on'}={}){
 const max=view.renderer.capabilities.maxTextureSize;
 // One R8 texture places both original distance maps into separate
 // rectangles, then packs confidence nibbles in the remaining rows.
 // The distance coordinates clamp to texel centers at each rectangle
 // edge, so original hardware LINEAR filtering cannot bleed. Mask lookups
 // hit exact texel centers and round to byte. No additional sampler slots.
 let eastTexture=view.atmo.water.material.uniforms.uCoastDistance.value,westTexture=view.atmo.water.material.uniforms.uWestCoastDistance.value;
 let east=eastTexture.image,west=westTexture.image;
 const distanceBytes=east.data.length+west.data.length;
 if(east.data.length!==east.width*east.height||west.data.length!==west.width*west.height)throw Error('Measured distance raster dimensions invalid');
 const width=Math.min(4096,max),westX=east.width,maskY=Math.max(east.height,west.height),maskStart=maskY*width,height=maskY+Math.ceil(MASK_BYTES/width);
 if(width<east.width+west.width||height>max||width*height>=16777216){
  // Guaranteed WebGL2 texture limits may be 2048. Never prevent flight or
  // hide measured terrain when the optional packed GPU atlas is too large.
  // Keep conservative audited coastal classification in a compact CPU mask;
  // render the original visible terrain and original two distance textures.
  const cpu=new Uint8Array(MASK_BYTES);for(const [data,offset] of [[prepared.g,0],[prepared.l,G.size/2]])for(let i=0;i<data.byteLength;i+=2)cpu[offset+i/2]=nibble(data[i])*16+nibble(data[i+1]);
  prepared.g=prepared.l=prepared.reineDistance=prepared.photoBlob=null;prepared.bitmap?.close();
  let collisionCorrections=0,sourceConflicts=0;
  const sampleCode=(x,z)=>{const {east,north}=toProjected(x,z);let i=index(east,north,L);if(i>=0)i+=G.size;else i=index(east,north,G);if(i<0)return CODES.UNKNOWN;const byte=cpu[Math.floor(i/2)];return COAST_CODES[i%2?byte%16:Math.floor(byte/16)];};
  return Object.freeze({sampleCode,surfaceHeight(x,z){const old=view.surfaceHeight(x,z);if(!enabled||sampleCode(x,z)!==CODES.SEA)return old;if(terrain.rawHeight(x,z)>0.001){sourceConflicts++;return old;}if(old>0.001)collisionCorrections++;return Math.max(0,view.coastalRoofHeight?.(x,z)??-Infinity);},
   info:()=>({model:'guarded N50 CPU mask + original visible geography',enabled:false,visualFallback:true,reason:'GPU texture dimension budget',gpuMaxTextureSize:max,signedNibbleBytes:cpu.byteLength,collisionCorrections,sourceConflicts}),dispose(){}}); 
 }
 const packed=new Uint8Array(width*height);
 for(const [data,offset] of [[prepared.g,maskStart],[prepared.l,maskStart+G.size/2]])for(let i=0;i<data.byteLength;i+=2)packed[offset+i/2]=nibble(data[i])*16+nibble(data[i+1]);
 for(let y=0;y<east.height;y++)packed.set(east.data.subarray(y*east.width,(y+1)*east.width),y*width);
 for(let y=0;y<west.height;y++)packed.set(west.data.subarray(y*west.width,(y+1)*west.width),y*width+westX);
 // No new GPU bytes: old atlas leaves 2048×701 below the shorter east
 // rectangle. Use two 1000×501 bands with the same two seam rows.
 const reineDistanceReady=prepared.reineDistance?.length===1000000&&east.width>=2000&&east.height+501<=maskY;
 if(reineDistanceReady){const d=prepared.reineDistance;for(let y=0;y<=500;y++){packed.set(d.subarray(y*1000,(y+1)*1000),(east.height+y)*width);packed.set(d.subarray((499+y)*1000,(500+y)*1000),(east.height+y)*width+1000);}}
 prepared.g=prepared.l=prepared.reineDistance=null;
 const mask=new T.DataTexture(packed,width,height,T.RedFormat,T.UnsignedByteType);
 mask.colorSpace=T.NoColorSpace;mask.minFilter=mask.magFilter=T.LinearFilter;mask.generateMipmaps=false;mask.unpackAlignment=1;mask.needsUpdate=true;
 const photoAnisotropy=(key,size)=>key==='reine'&&size>=1600?Math.min(4,view.renderer.capabilities.getMaxAnisotropy?.()||1):1;
 const makePhotoTexture=(bitmap,key,size)=>{const t=new T.Texture(bitmap);t.flipY=false;t.colorSpace=T.SRGBColorSpace;t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;t.generateMipmaps=true;t.anisotropy=photoAnisotropy(key,size);t.needsUpdate=true;return t;};
 let photoKey=prepared.photoKey||'leknes',photoBitmap=prepared.bitmap,photoSize=prepared.size,photoBlob=prepared.photoBlob||null,photo=makePhotoTexture(photoBitmap,photoKey,photoSize),photoPending=null,photoRetryBlob=null,photoRetryAt=0,photoDisposed=false,photoSwitches=0,photoTierSwitches=0;
 prepared.photoBlob=null;

 const uniform={
  uCoastPacked:{value:mask},uCoastPackedSize:{value:new T.Vector2(width,height)},
  uCoastGlobalOrigin:{value:new T.Vector2(G.minE-FRAME.east,G.maxN-FRAME.north)},
  uCoastLocalOrigin:{value:new T.Vector2(L.minE-FRAME.east,L.maxN-FRAME.north)},
  uCoastMaskStart:{value:maskStart},uCoastDistanceGridEast:{value:new T.Vector4(0,0,east.width,east.height)},uCoastDistanceGridWest:{value:new T.Vector4(westX,0,west.width,west.height)},
  uReineDistanceBounds:{value:new T.Vector4(417800-FRAME.east,7534000-FRAME.north,10000,10000)},uReineDistanceOrigin:{value:new T.Vector2(0,east.height)},uReineDistanceReady:{value:reineDistanceReady?1:0}
 };
 const currentSpec=()=>LOCAL_PHOTOS[photoKey];
 const photoUniform={uLeknesActualPhoto:{value:photo},uLeknesPhotoOrigin:{value:new T.Vector2(currentSpec().minE-FRAME.east,currentSpec().maxN-FRAME.north)},uActualPhotoSpan:{value:currentSpec().span},uActualPhotoKind:{value:currentSpec().kind}};
 function updatePhoto(position,quality){
  if(photoDisposed)return;
  const key=chooseLocalPhoto(position,photoKey),size=localPhotoSize(key,quality);
  const an=quality==='high'||quality==='ultra'?photoAnisotropy(photoKey,photoSize):1;
  if(photo.anisotropy!==an){photo.anisotropy=an;photo.needsUpdate=true;}
  if(photoRetryBlob&&photoRetryBlob.key!==key)photoRetryBlob=null;
  if((key===photoKey&&size===photoSize)||photoPending||performance.now()<photoRetryAt)return;
  const source=key===photoKey?photoBlob:photoRetryBlob?.blob||null;
  photoPending=loadLocalPhoto(key,quality,source).then(next=>{
   if(photoDisposed){next.bitmap.close();return;}
   // A rapid quality/region change can invalidate a decode before it completes.
   // Keep the previously valid texture in use and discard the stale bitmap.
   const desired=chooseLocalPhoto(lastPhotoPosition,photoKey),desiredSize=localPhotoSize(desired,lastPhotoQuality);
   if(desired!==key||desiredSize!==next.size){
    // A changed tier for the same incoming region can reuse the verified
    // compressed bytes even though its decoded dimensions are obsolete.
    photoRetryBlob=desired===key&&key!==photoKey?{key,blob:next.photoBlob}:null;
    next.bitmap.close();return;
   }
   const old=photo,oldBitmap=photoBitmap,oldKey=photoKey,oldSize=photoSize;
   let nextTexture;
   try{nextTexture=makePhotoTexture(next.bitmap,key,next.size);}catch(error){next.bitmap.close();throw error;}
   photoBitmap=next.bitmap;photoSize=next.size;photoKey=key;photoBlob=next.photoBlob;photoRetryBlob=null;photo=nextTexture;
   photoUniform.uLeknesActualPhoto.value=photo;photoUniform.uLeknesPhotoOrigin.value.set(currentSpec().minE-FRAME.east,currentSpec().maxN-FRAME.north);photoUniform.uActualPhotoSpan.value=currentSpec().span;photoUniform.uActualPhotoKind.value=currentSpec().kind;
   old.dispose();oldBitmap.close();if(oldKey!==key)photoSwitches++;else if(oldSize!==photoSize)photoTierSwitches++;
  }).catch(()=>{photoRetryAt=performance.now()+20000;}).finally(()=>{photoPending=null;});
 }
 let lastPhotoPosition=null,lastPhotoQuality='low';

 const land=view.terrain.mat,sea=view.atmo.water.material;
 const originalHook=land.onBeforeCompile,originalKey=land.customProgramCacheKey,originalSea=sea.fragmentShader;
 let releasedDistanceBytes=0,disposed=false,lakeRestores=[];
 if(enabled){
  land.onBeforeCompile=function(s,r){
   originalHook.call(this,s,r);
   Object.assign(s.uniforms,uniform,photoUniform);
   s.fragmentShader=packDistanceShader(s.fragmentShader);
   s.fragmentShader=replaceChecked(s.fragmentShader,'#include <common>','#include <common>\n'+DECL+'\nuniform sampler2D uLeknesActualPhoto;uniform vec2 uLeknesPhotoOrigin;uniform float uActualPhotoSpan,uActualPhotoKind;');
   const coastHook='float dist=length(cameraPosition-rockWorld);';
   s.fragmentShader=replaceChecked(s.fragmentShader,coastHook,`
     // A positive DEM interpolation over confirmed marine cells must not
     // draw false islands or coplanar flicker. Exact-positive shore and all
     // unknown/mixed cells retain the existing measured geometry.
     float mappedCoastCode=coastalCode(rockWorld.xz);
     if(mappedCoastCode>254.)discard;
     float reineMeasuredRelief=0.;
     `+coastHook);
   const satHook='float satEdge=max(eastGate,regionGate);';
   s.fragmentShader=replaceChecked(s.fragmentShader,satHook,`
     vec2 photoEN=coastalEN(xy);
     vec2 actualPhotoUV=vec2(photoEN.x-uLeknesPhotoOrigin.x,uLeknesPhotoOrigin.y-photoEN.y)/uActualPhotoSpan;
     float actualPhotoGate=smoothstep(0.,240./uActualPhotoSpan,min(min(actualPhotoUV.x,actualPhotoUV.y),min(1.-actualPhotoUV.x,1.-actualPhotoUV.y)));
     float actualPhotoEdge=min(min(actualPhotoUV.x,actualPhotoUV.y),min(1.-actualPhotoUV.x,1.-actualPhotoUV.y));
     if(actualPhotoEdge<0.)actualPhotoGate=0.;
     vec2 actualPhotoDx=dFdx(actualPhotoUV),actualPhotoDy=dFdy(actualPhotoUV);
     float satEdge=max(max(eastGate,regionGate),actualPhotoGate);
   `);
   const imageHook='// The image contains daylight shadows and observed colour, not measured material albedo.';
   s.fragmentShader=replaceChecked(s.fragmentShader,imageHook,`
     if(actualPhotoGate>.001){
       vec4 detailSample=textureGrad(uLeknesActualPhoto,clamp(actualPhotoUV,0.,1.),actualPhotoDx,actualPhotoDy);
       vec3 detailObs=detailSample.rgb;
       if(uActualPhotoKind>.5){
         // Scene solar azimuth 177.42°, elevation 43.24°. Remove only a
         // bounded portion of slope illumination before live lighting.
         vec3 sourceSun=normalize(vec3(.193,.685,.702));
         float sourceIncidence=.32+.68*max(0.,dot(worldNormal,sourceSun));
         float sourceHorizontal=.32+.68*sourceSun.y;
         detailObs*=clamp(pow(sourceHorizontal/sourceIncidence,.50),.76,1.56);
         // The alpha byte is not transparency: it is the verified 10m
         // terrain residual highpass, quantized in .25m steps at [96,160].
         // Only use bounded sub-mesh shading, not additional elevation.
         float measured=(detailSample.a*255.-128.)*.25;
         float reliefFade=actualPhotoGate*(1.-smoothstep(7.,25.,pixelFoot))*(1.-smoothstep(4200.,10500.,dist))*(1.-field);
         reineMeasuredRelief=measured*reliefFade*smoothstep(.10,.54,rock)*mix(.37,.55,uTerrainDetail);
       }
       observed=mix(observed,detailObs,actualPhotoGate);
     }
     // On mapped dry terrain only, suppress marine-looking Sentinel
     // mixed-pixel contamination; preserve naturally cool high slopes.
     float dryMarineMix=(abs(mappedCoastCode-128.)<.25?1.:0.)*(1.-smoothstep(2.,15.,h))*smoothstep(.008,.048,observed.b-observed.g);
     observed=mix(observed,layer,clamp(dryMarineMix*.92,0.,1.));
     `+imageHook);
   // Higher geographic colour confidence at flight distances for the
   // actual 10m Reine crop, while original close material scans and the
   // existing Leknes/eastern imagery policy stay unchanged.
   const weightHook='float localWeight=mix(mix(.82,.64,rock),mix(.65,.30,rock),closeFade);';
   s.fragmentShader=replaceChecked(s.fragmentShader,weightHook,weightHook+'\n float westPhoto=actualPhotoGate*uActualPhotoKind*smoothstep(140.,540.,dist);localWeight=mix(localWeight,mix(.93,.82,rock),westPhoto);');
   const imgHook='vec3 img=pow(max(observed,vec3(.005)),vec3(.85))*.94;';
   s.fragmentShader=replaceChecked(s.fragmentShader,imgHook,imgHook+'\n img=mix(img,clamp(observed*1.28,vec3(.003),vec3(.94)),actualPhotoGate*uActualPhotoKind*.72);');
   // Most Reine shores are rock, not generic bright beaches. Existing
   // observed neutral/bright gate still controls where the tint appears.
   const rockHook='layer*=mix(1.,.91+.20*rockCoarse.b-.10*fracture,rock*.62*(1.-field));';
   s.fragmentShader=replaceChecked(s.fragmentShader,rockHook,rockHook+'\n layer*=mix(1.,.86+.26*rockCoarse.b-.07*fracture,westPhoto*rock*(1.-smoothstep(4.,18.,pixelFoot)));');
   const shoreHook='layer=mix(layer,mix(sand,img,.55),candidate*.65);';
   s.fragmentShader=replaceChecked(s.fragmentShader,shoreHook,'layer=mix(layer,mix(mix(sand,img,.55),mix(stone,img,.70),actualPhotoGate*uActualPhotoKind),candidate*.65);');
   // The existing westSteepFar suppression remains for procedural bump.
   // Add only the bounded true surveyed residual gradient in western
   // scenes; same actual normal lighting, no new geometry or sample.
   const gradHook='vec3 grad=sign(det)*(dFdx(detailRelief)*r1+dFdy(detailRelief)*r2);';
   s.fragmentShader=replaceChecked(s.fragmentShader,gradHook,gradHook+'\n vec3 realGrad=sign(det)*(dFdx(reineMeasuredRelief)*r1+dFdy(reineMeasuredRelief)*r2);');
   const normalHook='normal=normalize(normal-bump*(1.-field+field*nearPhotoFade*.40)*(1.-westSteepFar));';
   s.fragmentShader=replaceChecked(s.fragmentShader,normalHook,`vec3 realBump=realGrad/max(abs(det),1e-6);realBump*=min(1.,.31/max(length(realBump),1e-5));
   normal=normalize(normal-bump*(1.-field+field*nearPhotoFade*.40)*(1.-westSteepFar)-realBump);`);
  };
  land.customProgramCacheKey=function(){return originalKey.call(this)+'|signed-coast-local-sentinel-relief-v4'};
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
  sea.fragmentShader=replaceChecked(sea.fragmentShader,'vec3 col=mix(waterBody,refl,fres);',`vec3 absorbed=waterBody*vec3(.60,.67,.74);
   float bodyL=dot(absorbed,vec3(.2126,.7152,.0722));
   vec3 fjordBody=mix(absorbed,bodyL*vec3(.82,.96,1.10),.20*(1.-shore));
   vec3 col=mix(mix(waterBody,fjordBody,uGeoWater*(1.-lake)),refl,fres);`);
  // Fine mapped skerries may be smaller than the rendered terrain mesh.
  // Do not draw their surf or shallow water over open water. Keep the
  // original broad marine distance surface; the survey refines land only.
  sea.fragmentShader=replaceChecked(sea.fragmentShader,'float actualCoast=uGeoWater>.5?coastDistanceMeters(p):72.;','float actualCoast=uGeoWater>.5?legacyCoastDistanceMeters(p):72.;');
  // Sheltered, clear aerial fjords rarely carry continuous bright surf.
  // Wet/storm response and all locations outside this crop stay unchanged.
  sea.fragmentShader=replaceChecked(sea.fragmentShader,'vec3 foamTint=vec3(.70,.79,.83)*surfaceDiffuse;',`whitewater*=mix(1.,.16,reineDistanceGate(p)*(1.-smoothstep(.12,.60,uWetness+uRainRate*.25))*(1.-lake));
  vec3 foamTint=vec3(.70,.79,.83)*surfaceDiffuse;`);
  sea.needsUpdate=true;
  if(releaseLegacyDistance&&view.lakes?.traverse){
   // No other shaders in the current atmo/terrain integration use the
   // legacy coast samplers. Inland materials share one immutable lake
   // uniform; retain originals on any unrecognized source configuration.
   try{
    const materials=new Set();view.lakes.traverse(o=>{if(o.isMesh){for(const m of Array.isArray(o.material)?o.material:[o.material])materials.add(m);}});
    const plans=[...materials].map(m=>{if(m?.uniforms?.uLakeSurface?.value!==1||typeof m.fragmentShader!=='string')throw Error('Inland lake surface not immutable');return{m,original:m.fragmentShader,shader:specializeInlandLakeDistance(m.fragmentShader)};});
    if(plans.length){
     lakeRestores=plans;
     for(const plan of plans){plan.m.fragmentShader=plan.shader;plan.m.needsUpdate=true;}
     releasedDistanceBytes=releaseCoastalDistanceSources(eastTexture,westTexture);
     if(releasedDistanceBytes===distanceBytes)east=west=eastTexture=westTexture=null;
     else {for(const plan of lakeRestores){plan.m.fragmentShader=plan.original;plan.m.needsUpdate=true;}lakeRestores=[];}
    }
   }catch(error){if(!releasedDistanceBytes){for(const plan of lakeRestores){plan.m.fragmentShader=plan.original;plan.m.needsUpdate=true;}lakeRestores=[];}console.warn('Legacy coast distance retirement skipped: '+String(error?.message||error));}
  }
 }
 let collisionCorrections=0,sourceConflicts=0;
 const sampleCode=(x,z)=>{const {east,north}=toProjected(x,z);let i=index(east,north,L);
  if(i>=0)i+=G.size;else i=index(east,north,G);if(i<0)return CODES.UNKNOWN;
  const q=packed[maskStart+Math.floor(i/2)],n=i%2?q%16:Math.floor(q/16);return COAST_CODES[n];
 };
 return Object.freeze({
  sampleCode,
  updatePhoto(position,quality){lastPhotoPosition=position&&{x:position.x,z:position.z};lastPhotoQuality=quality;updatePhoto(lastPhotoPosition,quality);},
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
  info:()=>({model:'guarded N50 shared signed coastline',enabled,texture:[width,height],atlasBytes:packed.byteLength,localReineDistance:reineDistanceReady?{step:10,atlasBytesAdded:0,source:'Kartverket N50 Kystkontur'}:null,photoRegion:photoKey,photoSwitches,photoTierSwitches,photoLoading:!!photoPending,photoNative:[currentSpec().native,currentSpec().native],photoTier:[photoSize,photoSize],photoAnisotropy:photo.anisotropy,photoGPUEstimatedBytes:Math.ceil(photoSize*photoSize*4*4/3),netSamplerChange:{terrain:0,sea:-1,lake:releasedDistanceBytes?-2:0},packedDistanceBytes:distanceBytes,legacyDistanceReleasedBytes:releasedDistanceBytes,signedNibbleBytes:MASK_BYTES,gpuMaxFragmentSamplers:view.renderer.capabilities.maxTextures,collisionCorrections,sourceConflicts}),
  dispose({terminal=false}={}){
   if(disposed)return;disposed=true;photoDisposed=true;
   const finish=()=>{land.onBeforeCompile=originalHook;land.customProgramCacheKey=originalKey;land.needsUpdate=true;sea.fragmentShader=originalSea;for(const key of Object.keys(uniform))delete sea.uniforms[key];sea.needsUpdate=true;for(const plan of lakeRestores){plan.m.fragmentShader=plan.original;plan.m.needsUpdate=true;}lakeRestores=[];mask.dispose();photo.dispose();photoBitmap.close();photoBlob=photoRetryBlob=null;};
   // A terminal renderer teardown does not need dead source textures.
   // For the optional nonterminal restoration, rehydrate exact source
   // bytes first, then restore original shaders; await the returned promise.
   if(releasedDistanceBytes&&!terminal)return restoreCoastalDistanceSources().then(finish,error=>{disposed=false;photoDisposed=false;throw error;});
   finish();
  }
 });
}
