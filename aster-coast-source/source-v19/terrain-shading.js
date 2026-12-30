import {createMeasuredNormalWindow} from './measured-normal-window.js';
import {renderTerrain} from '../src/data/render-terrain-binding.js';
import {terrainPhotos} from './terrain-photo-materials.js';
import {HORIZON_REGION_0,HORIZON_REGION_1,HORIZON_REGION_META} from './lofoten-horizons-region-blended.js';
import {COAST_DISTANCE_GLSL,makeCoastalWaterUniforms} from './coastal-water.js';
import {LOFOTEN_RGB} from './lofoten-imagery.js';
import {REGION_RGB} from './lofoten-region-imagery.js';
// Deterministic, dielectric terrain materials, using real Lofoten imagery and measured DEM.
// All macro and micro detail is shading-only; collision geometry remains authoritative.
import * as T from './vendor/three.module.min.js';
import {AERIAL_PERSPECTIVE} from './atmosphere.js';
import {terrainHeight,airfieldBlend,LEKNES} from './world.js';
import {noise,mappedSurface} from './world.js';
import * as DEMS from './lofoten-data.js';

let atlas;
function terrainAtlas(){
 if(atlas)return atlas;
 // Four tile-seam-safe channels: broad variation, broken ridges, canopy clumps, fine aggregate.
 const n=256,rgba=new Uint8Array(n*n*4);
 const hash=(x,z,s)=>{let h=Math.imul(x+13,1597334677)^Math.imul(z+31,3812015801)^Math.imul(s,73856093);h=Math.imul(h^(h>>>16),0x45d9f3b);return ((h^(h>>>16))>>>0)/4294967295;};
 function pn(u,v,k,s){let x=u*k,z=v*k,i=Math.floor(x),j=Math.floor(z),a=x-i,b=z-j;const w=t=>t*t*(3-2*t),m=(x,y,t)=>x+(y-x)*t;
 const at=(x,z)=>hash((x%k+k)%k,(z%k+k)%k,s);
 return m(m(at(i,j),at(i+1,j),w(a)),m(at(i,j+1),at(i+1,j+1),w(a)),w(b));}
 for(let z=0;z<n;z++)for(let x=0;x<n;x++){
  let u=x/n,v=z/n,i=(z*n+x)*4,m=.51*pn(u,v,4,19)+.31*pn(u,v,9,31)+.18*pn(u,v,17,73);
  let r=1-Math.abs(2*pn(u,v,13,57)-1),f=1-Math.abs(2*pn(u,v,31,92)-1);
  let canopy=.60*pn(u,v,28,83)+.28*pn(u,v,45,12)+.12*pn(u,v,87,4);
  rgba[i]=Math.round(255*m);rgba[i+1]=Math.round(255*(.7*r*r+.3*f));
  rgba[i+2]=Math.round(255*canopy);rgba[i+3]=Math.round(255*(.4*pn(u,v,51,37)+.60*pn(u,v,110,57)));
 }
 atlas=new T.DataTexture(rgba,n,n,T.RGBAFormat);
 atlas.colorSpace=T.NoColorSpace;atlas.wrapS=atlas.wrapT=T.RepeatWrapping;
 atlas.magFilter=T.LinearFilter;atlas.minFilter=T.LinearMipmapLinearFilter;atlas.generateMipmaps=true;atlas.anisotropy=2;atlas.needsUpdate=true;
 return atlas;
}

// Original periodic mineral fracture atlas: elongated, warped Voronoi joints,
// two ridged scales and granular mineral/lichen variation. RGBA stores relief,
// fracture depth, mineral shade and lichen suitability. No downloaded rock art.
let rockAtlas;
function fractureAtlas(){
 if(rockAtlas)return rockAtlas;
 const N=256,data=new Uint8Array(N*N*4),clamp=x=>Math.max(0,Math.min(1,x));
 const hash=(i,j,k)=>{let h=Math.imul(i+19,1597334677)^Math.imul(j+31,3812015801)^Math.imul(k+3,0x45d9f3b);h=Math.imul(h^(h>>>16),0x45d9f3b);return((h^(h>>>16))>>>0)/4294967295;};
 const wrap=(x,n)=>(x%n+n)%n;
 function pn(u,v,kx,ky,seed){let x=u*kx,y=v*ky,i=Math.floor(x),j=Math.floor(y),a=x-i,b=y-j;a=a*a*(3-2*a);b=b*b*(3-2*b);const f=(x,y)=>hash(wrap(x,kx),wrap(y,ky),seed);return (f(i,j)*(1-a)+f(i+1,j)*a)*(1-b)+(f(i,j+1)*(1-a)+f(i+1,j+1)*a)*b;}
 function joints(u,v,kx,ky,seed){let x=u*kx,y=v*ky,i=Math.floor(x),j=Math.floor(y),a=x-i,b=y-j,first=10,second=10;
  for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){let cx=i+dx,cy=j+dy,px=dx+.16+.68*hash(wrap(cx,kx),wrap(cy,ky),seed),py=dy+.16+.68*hash(wrap(cx,kx),wrap(cy,ky),seed+1),d=Math.hypot(px-a,(py-b)*.77);if(d<first){second=first;first=d;}else if(d<second)second=d;}
  return Math.exp(-Math.pow((second-first)*7.1,1.35));
 }
 for(let y=0;y<N;y++)for(let x=0;x<N;x++){const u=x/N,v=y/N,k=(y*N+x)*4;let wu=u+(pn(u,v,4,5,21)-.5)*.163,wv=v+(pn(u,v,5,3,79)-.5)*.176;
  const broad=pn(wu,wv,6,4,41),j1=joints(wu,wv,10,7,17),j2=joints(wu+0.27,wv+0.13,21,14,83),grain=pn(wu,wv,43,37,19),vein=1-Math.abs(2*pn(wu,wv,12,8,62)-1);
  const fissure=clamp(Math.max(j1*.69,j2*.34)),height=clamp(.32+.27*broad+.19*vein+.12*grain-.26*fissure);
  data[k]=Math.round(255*height);data[k+1]=Math.round(255*fissure);data[k+2]=Math.round(255*clamp(.48+.25*broad+.22*grain-.22*fissure));data[k+3]=Math.round(255*clamp(pn(u,v,8,9,111)*(.55+.45*pn(u,v,27,31,71))));
 }
 rockAtlas=new T.DataTexture(data,N,N,T.RGBAFormat);rockAtlas.colorSpace=T.NoColorSpace;rockAtlas.wrapS=rockAtlas.wrapT=T.RepeatWrapping;rockAtlas.magFilter=T.LinearFilter;rockAtlas.minFilter=T.LinearMipmapLinearFilter;rockAtlas.generateMipmaps=true;rockAtlas.anisotropy=4;rockAtlas.needsUpdate=true;return rockAtlas;
}

// World-anchored original turf/peat/screed aggregate. The atlas stores relief,
// irregular exposed soil, organic variation and cavity; texture mips preserve
// average cover rather than generating per-pixel random shimmer. 256 KiB base.
let groundAtlas;
function organicGroundAtlas(){
 if(groundAtlas)return groundAtlas;
 const N=256,data=new Uint8Array(N*N*4),wrap=(x,n)=>(x%n+n)%n,clamp=x=>Math.max(0,Math.min(1,x));
 const hash=(x,y,k)=>{let h=Math.imul(x+17,1597334677)^Math.imul(y+29,3812015801)^Math.imul(k+11,73856093);h=Math.imul(h^(h>>>16),0x45d9f3b);return((h^(h>>>16))>>>0)/4294967295;};
 function pn(u,v,k,l,seed){let x=u*k,y=v*l,i=Math.floor(x),j=Math.floor(y),a=x-i,b=y-j;a=a*a*(3-2*a);b=b*b*(3-2*b);const f=(i,j)=>hash(wrap(i,k),wrap(j,l),seed);return(f(i,j)*(1-a)+f(i+1,j)*a)*(1-b)+(f(i,j+1)*(1-a)+f(i+1,j+1)*a)*b;}
 for(let y=0;y<N;y++)for(let x=0;x<N;x++){const u=x/N,v=y/N,k=(y*N+x)*4,wu=u+.046*(pn(u,v,4,5,2)-.5),wv=v+.055*(pn(u,v,5,4,3)-.5);
  const root=pn(wu,wv,7,9,91),patch=.64*root+.24*pn(wu,wv,15,18,53)+.12*pn(u,v,48,57,6);
  const turf=clamp((patch-.30)*2.1+.12),grain=pn(u,v,64,76,38),tuft=pn(wu,wv,32,52,94),cavity=clamp((.50-tuft)*1.6)*(.35+.65*(1.-turf));
  const relief=clamp(.17+.46*turf+.25*tuft+.16*grain-.16*cavity);
  data[k]=Math.round(relief*255);data[k+1]=Math.round((1.-turf)*255);data[k+2]=Math.round(clamp(.22+.44*root+.34*grain)*255);data[k+3]=Math.round(cavity*255);
 }
 const t=new T.DataTexture(data,N,N,T.RGBAFormat);t.colorSpace=T.NoColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=4;t.needsUpdate=true;return groundAtlas=t;
}

// Direct projected N50 map texture (not a per-vertex guess or inferred tree mask).
// R: known forest fraction; G: known landcover fraction. Mips maintain coverage.
let forestMapCache,canopyMapCache;
function forestMaskTextures(){
 if(forestMapCache)return forestMapCache;
 const wide=DEMS.DEM_WIDE,near=DEMS.DEM_NEAR,region=DEMS.DEM_REGION||wide;
 function kindAt(d,e,n){const x=Math.round((e-d.east)/d.step),y=Math.round((d.north-n)/d.step);return x>=0&&x<d.width&&y>=0&&y<d.height?d.n50?.[y*d.width+x]||0:0;}
 function tex(d,prefer=null){const out=new Uint8Array(d.width*d.height*2);for(let y=0;y<d.height;y++)for(let x=0;x<d.width;x++){const i=y*d.width+x,e=d.east+x*d.step,n=d.north-y*d.step,k=(prefer?kindAt(prefer,e,n):0)||d.n50?.[i]||0;out[i*2]=k===4?255:0;out[i*2+1]=k?255:0;}
  const t=new T.DataTexture(out,d.width,d.height,T.RGFormat);t.colorSpace=T.NoColorSpace;t.generateMipmaps=true;t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.anisotropy=4;t.needsUpdate=true;
  return{texture:t,bounds:new T.Vector4(d.east-d.step*.5,d.north+d.step*.5,d.width*d.step,d.height*d.step)};
 }
 return forestMapCache={near:tex(near),wide:tex(region,region===wide?null:wide)};
}
// Original periodic cellular crown-height / edge-occlusion texture, 240m tile.
// Each irregular cell represents a canopy clump, never a surveyed individual tree.
function canopyReliefAtlas(){
 if(canopyMapCache)return canopyMapCache;
 const N=256,K=28,data=new Uint8Array(N*N*4),wrap=i=>(i%K+K)%K;
 const hash=(x,y,k)=>{let h=Math.imul(wrap(x)+317,1597334677)^Math.imul(wrap(y)+219,3812015801)^Math.imul(k+11,73856093);h=Math.imul(h^(h>>>16),0x45d9f3b);return((h^(h>>>16))>>>0)/4294967295;};
 for(let y=0;y<N;y++)for(let x=0;x<N;x++){
  const X=x/N*K,Y=y/N*K,i=Math.floor(X),j=Math.floor(Y),u=X-i,v=Y-j;let a=10,b=10,tone=.5;
  for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const px=dx+.15+.7*hash(i+dx,j+dy,1),py=dy+.15+.7*hash(i+dx,j+dy,2),d=Math.hypot(u-px,v-py);if(d<a){b=a;a=d;tone=hash(i+dx,j+dy,3);}else if(d<b)b=d;}
  const crown=Math.max(0,1-a/.72)**.65,edge=Math.exp(-Math.pow((b-a)*6.5,1.2)),k=(y*N+x)*4;data[k]=Math.round(255*crown);data[k+1]=Math.round(255*edge);data[k+2]=Math.round(255*tone);data[k+3]=255;
 }
 const t=new T.DataTexture(data,N,N,T.RGBAFormat);t.colorSpace=T.NoColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.generateMipmaps=true;t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.anisotropy=4;t.needsUpdate=true;return canopyMapCache=t;
}

// Terrain cavity and field mask are generated on the CPU with tile-independent samples.
// This coarse AO models valleys rather than fake all-over darkness.
export function terrainAux(x,z,h,slope){
 const field=airfieldBlend(x,z),d=80;
 let valley=0;if(h>-5&&field<.999){const c=(terrainHeight(x+d,z)+terrainHeight(x-d,z)+terrainHeight(x,z+d)+terrainHeight(x,z-d))*.25-h;valley=Math.max(0,Math.min(1,c/35));}
 const cover=mappedSurface(x,z).kind,woodland=cover===4?1:0;
 return [valley,field,woodland];
}

export function makeTerrainMaterial(atmo,shadowQuality,shadowPower){
 const portable=atmo.terrainProfile?.mode==='portable';
 const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:1,metalness:0,envMapIntensity:.24,dithering:true});
 const pixel=new T.DataTexture(new Uint8Array([127,127,127,255]),1,1,T.RGBAFormat);pixel.colorSpace=T.SRGBColorSpace;pixel.needsUpdate=true;
 const sat={value:pixel},satReady={value:0},widePixel=new T.DataTexture(new Uint8Array([0,0,0,255]),1,1,T.RGBAFormat);widePixel.colorSpace=T.SRGBColorSpace;widePixel.needsUpdate=true;const satRegion={value:widePixel},satRegionReady={value:0};mat.userData.satelliteReady=()=>satReady.value===1&&satRegionReady.value===1;
 const photoStrength={value:1},rockSampler={value:terrainPhotos.rock??fractureAtlas()};
 const photoFallback=new T.DataTexture(new Uint8Array([127,127,127,127]),1,1,T.RGBAFormat);photoFallback.colorSpace=T.SRGBColorSpace;photoFallback.needsUpdate=true;
 const turfSampler={value:terrainPhotos.turf??photoFallback},moorSampler={value:terrainPhotos.moor??photoFallback},photoReady={value:new T.Vector2(terrainPhotos.turf?1:0,terrainPhotos.moor?1:0)};
 // The diagnostic comparison can switch the same real terrain draw between the previous shader and scans.
 mat.userData.setPhotoMaterials=enabled=>{photoStrength.value=enabled?1:0;rockSampler.value=enabled&&terrainPhotos.rock?terrainPhotos.rock:fractureAtlas();};
 let aniso=4;mat.userData.setAnisotropy=n=>{aniso=Math.max(1,Math.min(16,Math.floor(n||1)));for(const t of[terrainAtlas(),rockSampler.value,organicGroundAtlas(),...(portable?[]:[canopyReliefAtlas(),forestMaskTextures().near.texture,forestMaskTextures().wide.texture]),sat.value,satRegion.value,turfSampler.value,...(portable?[]:[moorSampler.value])])if((t.generateMipmaps||t.mipmaps?.length)&&t.anisotropy!==aniso){t.anisotropy=aniso;t.needsUpdate=true;}};
 mat.userData.terrainMaterials={source:'real Sentinel-2 RGB + scanned CC0 turf/moor/mineral relief, single-shader 4-biome splat',profile:portable?'portable':'full',photoTextures:{grass:!!terrainPhotos.turf,moor:!portable&&!!terrainPhotos.moor,rock:!!terrainPhotos.rock},slopeRock:[.55,.78],wetCliffNormalY:.62,mappedCanopyHandoff:[2150,2500],forestMask:'N50 exact projected raster',fractureAtlas:256,organicGroundAtlas:256,filteredNormalTilt:true,wetSpecular:'dielectric wet film',measuredDEMUnchanged:true};
 new T.TextureLoader().load(LOFOTEN_RGB,t=>{t.flipY=false;t.colorSpace=T.SRGBColorSpace;t.anisotropy=aniso;t.needsUpdate=true;sat.value=t;satReady.value=1;pixel.dispose();});
 new T.TextureLoader().load(REGION_RGB,t=>{t.flipY=false;t.colorSpace=T.SRGBColorSpace;t.anisotropy=aniso;t.needsUpdate=true;satRegion.value=t;satRegionReady.value=1;widePixel.dispose();});

 const horizonTex=(b,w=256,h=288)=>{const t=new T.DataTexture(b,w,h,T.RGBAFormat);t.colorSpace=T.NoColorSpace;t.flipY=false;t.minFilter=t.magFilter=T.LinearFilter;t.generateMipmaps=false;t.needsUpdate=true;return t;};
 const horizon0=horizonTex(HORIZON_REGION_0,HORIZON_REGION_META.width,HORIZON_REGION_META.height),horizon1=horizonTex(HORIZON_REGION_1,HORIZON_REGION_META.width,HORIZON_REGION_META.height),coast=makeCoastalWaterUniforms().uniforms,forestMap=portable?null:forestMaskTextures();
 const measured=createMeasuredNormalWindow({material:mat,provider:renderTerrain(),enabled:!portable&&(atmo.terrainProfile?.units??0)>=24});
 mat.userData.updateLandUse=measured.update;mat.userData.measuredNormalInfo=measured.info;mat.userData.disposeMeasuredNormal=measured.dispose;
 mat.customProgramCacheKey=()=> 'lofoten-terrain-v19-licensed-material-scans-'+(portable?'portable':'full')+(measured.active()?'|surveyed-normal-window-v1':'');
 mat.onBeforeCompile=s=>{
  Object.assign(s.uniforms,{
   uTerrainAtlas:{value:terrainAtlas()},uRockAtlas:rockSampler,uSurfaceTurf:turfSampler,uSurfaceMoor:moorSampler,uPhotoReady:photoReady,uPhotoStrength:photoStrength,uOrganicGround:{value:organicGroundAtlas()},uLeknes:{value:new T.Vector4(LEKNES.x,LEKNES.z,Math.cos(LEKNES.heading),Math.sin(LEKNES.heading))},uLeknesHalf:{value:new T.Vector2(LEKNES.runwayWidth/2-.02,LEKNES.runwayLength/2-.05)},uForestNear:{value:forestMap?.near.texture??photoFallback},uForestWide:{value:forestMap?.wide.texture??photoFallback},uForestNearBounds:{value:forestMap?.near.bounds??new T.Vector4(0,0,1,1)},uForestWideBounds:{value:forestMap?.wide.bounds??new T.Vector4(0,0,1,1)},uCanopyRelief:{value:portable?photoFallback:canopyReliefAtlas()},uSatellite:sat,uSatelliteReady:satReady,uSatelliteRegion:satRegion,uSatelliteRegionReady:satRegionReady,uHorizonA:{value:horizon0},uHorizonB:{value:horizon1},cloudShadowTime:atmo.u.uTime,cloudShadowSun:atmo.u.uSun,cloudShadowQuality:shadowQuality,cloudShadowPower:shadowPower,cloudShadowCoverBias:atmo.u.uCloudCoverBias??{value:0},
   uCoastDistance:atmo.u.uCoastDistance??coast.uCoastDistance,uCoastBounds:atmo.u.uCoastBounds??coast.uCoastBounds,uCoastCS:atmo.u.uCoastCS??coast.uCoastCS,uWestCoastDistance:atmo.u.uWestCoastDistance??coast.uWestCoastDistance,uWestCoastBounds:atmo.u.uWestCoastBounds??coast.uWestCoastBounds,uRainbowAmount:atmo.u.uRainbowAmount??{value:0},
   uWetness:atmo.u.uWetness??{value:0},uSnowCover:atmo.u.uSnowCover??{value:0},uSun:atmo.u.uSun,uZenith:atmo.u.uZenith,uHorizon:atmo.u.uHorizon,uScatter:atmo.u.uScatter,uHazeDensity:atmo.u.uHazeDensity,uTerrainDetail:atmo.u.uWaterDetail
  });
  s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute vec3 terrainAuxData; varying vec3 vTerrainAux; varying vec3 rockWorld;').replace('#include <begin_vertex>','#include <begin_vertex>\nrockWorld=(modelMatrix*vec4(position,1.)).xyz;vTerrainAux=terrainAuxData;');
  s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
#define ASTER_TERRAIN_PORTABLE ${portable?1:0}
uniform sampler2D uTerrainAtlas,uRockAtlas,uOrganicGround,uSatellite,uSatelliteRegion,uHorizonA,uHorizonB,uSurfaceTurf;
#if ASTER_TERRAIN_PORTABLE == 0
 uniform sampler2D uForestNear,uForestWide,uCanopyRelief,uSurfaceMoor;
#endif
uniform vec2 uPhotoReady;
uniform float uPhotoStrength;
uniform vec4 uForestNearBounds,uForestWideBounds,uLeknes;
uniform vec2 uLeknesHalf;
uniform float uSatelliteReady;
uniform float uSatelliteRegionReady;
varying vec3 rockWorld; varying vec3 vTerrainAux;
uniform float cloudShadowTime,cloudShadowQuality,cloudShadowPower,cloudShadowCoverBias,uWetness,uSnowCover;
uniform vec3 cloudShadowSun,uSun,uZenith,uHorizon;
uniform float uScatter,uHazeDensity,uTerrainDetail;
${AERIAL_PERSPECTIVE}
${COAST_DISTANCE_GLSL}
vec2 forestUV(vec2 en,vec4 b){return vec2(en.x-b.x,b.y-en.y)/b.zw;}
float maskEdge(vec2 uv){return min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y));}
float mappedForest(vec2 en){
#if ASTER_TERRAIN_PORTABLE == 1
 return clamp(vTerrainAux.z,0.,1.);
#else
 vec2 a=forestUV(en,uForestNearBounds),b=forestUV(en,uForestWideBounds);
 vec2 adx=dFdx(a),ady=dFdy(a),bdx=dFdx(b),bdy=dFdy(b);
 vec2 w=textureGrad(uForestWide,clamp(b,0.,1.),bdx,bdy).rg;
 vec2 q=textureGrad(uForestNear,clamp(a,0.,1.),adx,ady).rg;
 float old=w.r*step(0.,maskEdge(b)),blend=q.g*smoothstep(0.,.002,maskEdge(a));
 return clamp(mix(old,q.r/max(q.g,.001),blend),0.,1.);
#endif
}
float dtHash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float dn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(dtHash(i),dtHash(i+vec2(1,0)),f.x),mix(dtHash(i+vec2(0,1)),dtHash(i+vec2(1,1)),f.x),f.y);}
// Distinct horizontal and side projections preserve fracture geometry on cliffs.
// Explicit textureGrad prevents steep slope stretching, aliasing and tile seams.
vec4 triplanarRock(vec3 p,vec3 n,float invScale,vec3 pdx,vec3 pdy){
 vec3 q=p*invScale,dx=pdx*invScale,dy=pdy*invScale,w=pow(abs(n),vec3(4.5));w/=max(.001,w.x+w.y+w.z);
 mat2 a=mat2(.83,-.56,.56,.83),b=mat2(.96,.28,-.28,.96);
 vec4 top=textureGrad(uRockAtlas,a*q.xz+vec2(.13,.42),a*dx.xz,a*dy.xz);
 vec4 xface=textureGrad(uRockAtlas,b*q.zy+vec2(.47,.21),b*dx.zy,b*dy.zy);
 vec4 zface=textureGrad(uRockAtlas,vec2(q.x,q.y)+vec2(.72,.58),dx.xy,dy.xy);
 return top*w.y+xface*w.x+zface*w.z;
}
`)
 .replace('#include <color_fragment>',`#include <color_fragment>
 // Real runway slab is authoritative; interpolation of coarse terrain must never bleed through asphalt.
 if(abs(rockWorld.x)<14.98&&abs(rockWorld.z)<474.45)discard;
 vec2 dl=rockWorld.xz-uLeknes.xy;
 if(abs(dot(dl,uLeknes.zw))<uLeknesHalf.x&&abs(dot(dl,vec2(-uLeknes.w,uLeknes.z)))<uLeknesHalf.y)discard;
 float dist=length(cameraPosition-rockWorld);
 float closeFade=1.-smoothstep(mix(550.,1100.,uTerrainDetail),mix(2400.,5100.,uTerrainDetail),dist);
 vec3 worldNormal=normalize(inverseTransformDirection(normalize(vNormal),viewMatrix));
 float slope=1.-max(0.,worldNormal.y),h=rockWorld.y,field=clamp(vTerrainAux.y,0.,1.);
 vec2 xy=rockWorld.xz;
 float pixelFoot=max(length(dFdx(rockWorld)),length(dFdy(rockWorld)));
 vec2 geo=vec2(486288.521882+.975208*xy.x-.221287*xy.y,7569949.741299-.221287*xy.x-.975208*xy.y);
 // Macro fields use distinct rotations and scales so repeating samples cannot look stamped.
 vec4 macroA=texture2D(uTerrainAtlas,.00051*mat2(.83,-.56,.56,.83)*xy+vec2(.12,.49));
 vec4 macroB=texture2D(uTerrainAtlas,.00137*mat2(.38,.925,-.925,.38)*xy+vec2(.71,.27));
 float macro=.64*macroA.r+.36*macroB.r;
 float strataCoord=(h*.006+xy.x*.0010-xy.y*.00077)+(1.0*macroA.g+.33*macroB.r);
 float strata=.5+.5*sin(strataCoord*6.2831853),stratum=smoothstep(.69,.94,strata)*smoothstep(.25,.68,macroA.g);
 // Slope deposition: greenery on lee slopes and in gullies, rock on exposed outcrops;
 // frost only on the highest slopes in this cool maritime archipelago.
 float valley=clamp(vTerrainAux.x,0.,1.);
 // Exact normal-Y material split: below .55 exposed rock; over .78 meadow.
 // Grain and sheltered cavities modify the continuous mix rather than abrupt zones.
 float exposed=1.-smoothstep(.55,.78,worldNormal.y);
 vec3 coarseP=rockWorld+vec3((macroA.r-.5)*29.,(macroB.g-.5)*18.,(macroA.b-.5)*27.);
 vec3 rockDx=dFdx(rockWorld),rockDy=dFdy(rockWorld);
 vec4 rockCoarse=triplanarRock(coarseP,worldNormal,1./255.,dFdx(coarseP),dFdy(coarseP));
 float ridgeRock=smoothstep(310.,850.,h)*smoothstep(.13,.33,slope+(macroB.g-.48)*.065);
 float rock=clamp(max(exposed,ridgeRock*.72)*(1.-valley*.30)+smoothstep(.60,.92,rockCoarse.g)*smoothstep(.13,.30,slope)*.15,0.,1.);
 float forestField=mappedForest(geo);
 float woodland=smoothstep(0.,4.,h)*(1.-field)*forestField;
 float farCanopy=smoothstep(2150.,2500.,dist)*woodland*smoothstep(.55,.80,worldNormal.y);
 float northFacing=dot(worldNormal.xz,vec2(-.221287,-.975208));
 float snowLine=790.-northFacing*210.-valley*105.+(macro-.5)*200.;
 float frost=smoothstep(snowLine-85.,snowLine+120.,h)*smoothstep(.50,.81,worldNormal.y)*smoothstep(.29,.67,.72*macroB.r+.28*rockCoarse.a);
 float gravel=smoothstep(430.,960.,h)*(.60+.40*macroB.g)*(1.-rock*.35);
 float coastDistance=coastDistanceMeters(xy);
 float shore=(1.-smoothstep(7.,30.,coastDistance))*(1.-smoothstep(1.5,5.8,h))*smoothstep(.90,.985,worldNormal.y);
 float canopy=macroB.b;
 float grain=1.,detailAO=1.,detailRelief=(rockCoarse.r-.46)*5.6*rock*(1.-smoothstep(4200.,16000.,dist))*(1.-smoothstep(3.,20.,pixelFoot));
 float fracture=rockCoarse.g,lichen=rockCoarse.a;
 // True mapped forest coverage is conserved at flight altitude. Cellular crown
 // relief and self-occlusion are texture-only beyond the card budget.
 vec2 cuv=mat2(.91,-.4146,.4146,.91)*xy/240.;
 #if ASTER_TERRAIN_PORTABLE == 1
 vec4 cells=vec4(macroB.b,.15,macroA.r,1.);
#else
 vec4 cells=textureGrad(uCanopyRelief,cuv,dFdx(cuv),dFdy(cuv));
#endif
 float canopyPixel=max(length(dFdx(xy)),length(dFdy(xy)));
 float reliefAA=1.-smoothstep(2.,9.,canopyPixel);
 detailRelief+=(cells.r-.47)*2.3*farCanopy*reliefAA;
 detailAO*=1.-.23*cells.g*farCanopy;
 // Mid-scale rock fractures remain visible at ordinary flight altitudes. The
 // extra close detail fades before its texel footprint becomes sub-pixel.
 float mineralFade=(1.-smoothstep(1400.,6100.,dist))*rock*(1.-smoothstep(.7,4.,pixelFoot));
 if(mineralFade>.012){vec4 rockFine=triplanarRock(rockWorld,worldNormal,1./43.,rockDx,rockDy);detailRelief+=(rockFine.r-.45)*1.30*mineralFade;fracture=mix(fracture,max(rockCoarse.g*.7,rockFine.g),mineralFade*.67);lichen=mix(lichen,rockFine.a,mineralFade*.62);}
 detailAO*=1.-.13*fracture*rock;
 vec2 duv=xy/170.,dsy=vec2(rockWorld.z,h)/170.,dsz=vec2(rockWorld.x,h)/170.;
 vec2 dux=dFdx(duv),duy=dFdy(duv),dax=dFdx(dsy),day=dFdy(dsy),dbx=dFdx(dsz),dby=dFdy(dsz);
 if(closeFade>.004){
  // Triplanar rock avoids waterfall-like stretching; flat soil only samples the top.
  vec4 te=textureGrad(uTerrainAtlas,duv,dux,duy);
  if(rock>.1){
    vec3 wn=pow(abs(worldNormal),vec3(4.));wn/=max(.0001,dot(wn,vec3(1.)));
    vec4 sideA=textureGrad(uTerrainAtlas,dsy+vec2(.24,.13),dax,day);
    vec4 sideB=textureGrad(uTerrainAtlas,dsz+vec2(.61,.23),dbx,dby);
    te=te*wn.y+sideA*wn.x+sideB*wn.z;
  }
  grain=mix(1.,.83+.27*te.r+.14*te.a,closeFade);
  float furrow=smoothstep(.32,.78,te.g);
  canopy=mix(canopy,te.b,closeFade*.82);
  detailAO*=mix(1.,1.-.19*furrow,closeFade*rock);
  detailRelief+=(.7*te.r+.3*te.g-.48)*mix(.09,.68,rock)*closeFade;
 }
 // Values are linear, rough dielectric reflectances, not overbright green paint.
 vec3 soil=mix(vec3(.070,.093,.033),vec3(.148,.155,.058),macroB.r);
 float meadowPatch=smoothstep(.23,.79,.50*macroA.r+.32*macroB.b+.18*canopy);
 soil=mix(soil,vec3(.142,.156,.083),meadowPatch*.28);
 vec3 wood=mix(vec3(.023,.043,.020),vec3(.073,.104,.040),smoothstep(.25,.75,canopy));
 wood=mix(wood,mix(vec3(.022,.040,.018),vec3(.096,.134,.055),clamp(.28+.66*cells.r+.17*cells.b-.24*cells.g,0.,1.)),farCanopy);
 vec3 stone=mix(vec3(.145,.145,.138),vec3(.285,.265,.232),macro*.58+.42*rockCoarse.b);
 stone=mix(stone,vec3(.268,.214,.140),stratum*.31*macroB.g);
 stone=mix(stone,vec3(.15,.17,.104),smoothstep(.50,.88,lichen)*.26*(1.-fracture));
 stone*=.88+.23*rockCoarse.b+.10*stratum-.13*fracture;
 float wetCliff=(1.-smoothstep(.54,.70,worldNormal.y))*(1.-field);
 stone=mix(stone,stone*vec3(.52,.60,.64),wetCliff*(.12+.56*uWetness));
 vec3 loose=mix(vec3(.135,.139,.128),vec3(.243,.224,.181),macroB.r);
 vec3 sand=mix(vec3(.25,.25,.20),vec3(.47,.42,.31),macroA.r);
 vec3 ice=mix(vec3(.61,.73,.80),vec3(.80,.83,.82),smoothstep(.22,.72,macro));
 // Four biome weights in this single material shader, continuously normalized.
 vec4 splat=vec4((1.-rock)*(1.-woodland)*(1.-gravel*.55),(1.-rock)*woodland,rock,gravel*(1.-rock)*.55);
 splat/=max(.0001,dot(splat,vec4(1.)));
 vec3 layer=soil*splat.x+wood*splat.y+stone*splat.z+loose*splat.w;
 // Do not recolour every shore as a beach. Actual imagery gate below.
 // Respect authored regional colors and airfield geometry, but avoid uniform green mountains.
 layer=mix(layer,diffuseColor.rgb,.13);
 float wet=smoothstep(-1.,1.,h)*(1.-smoothstep(1.5,5.5,h));
 float marineWet=(1.-smoothstep(2.,18.,coastDistanceMeters(xy)))*(1.-smoothstep(.7,5.,h))*(1.-field);
 layer*=grain*(.81+.39*macro)*(1.-.22*valley)*detailAO*(1.-.20*wet);
 float fieldSpeck=.92+.14*macroB.a;
 layer=mix(layer,vec3(.12,.145,.069)*fieldSpeck,field);

 // Actual 15m resampled Sentinel-2 summer RGB at the authoritative projected location.

 // Measured eight-direction GLO-30 horizon throughout expanded real Lofoten.
 // 150m region grid retains the earlier locally tuned east bake in its
 // interior, blended across 1.2km. No height or collision changes.
 // 150m actual expanded terrain horizon atlas: original east map preblended
 // at the bake (1200m overlap). Same two samplers as old shader for mobile.
 vec2 horizonUV=vec2(geo.x-415200.,7588200.-geo.y)/vec2(82800.,60000.);
 vec2 hx=dFdx(horizonUV),hy=dFdy(horizonUV);
 float horizonShadow=1.,skyVisibility=1.;
 if(all(greaterThan(horizonUV,vec2(0.)))&&all(lessThan(horizonUV,vec2(1.)))){
  vec4 ha=textureGrad(uHorizonA,horizonUV,hx,hy),hb=textureGrad(uHorizonB,horizonUV,hx,hy);
  vec2 hEdge=min(horizonUV,1.-horizonUV)*vec2(82800.,60000.);
  float hg=smoothstep(0.,1200.,min(hEdge.x,hEdge.y));ha*=hg;hb*=hg;
  skyVisibility=clamp(1.-(dot(ha,ha)+dot(hb,hb))*.125,.25,1.);
  vec2 enSun=vec2(.975208*cloudShadowSun.x-.221287*cloudShadowSun.z,-.221287*cloudShadowSun.x-.975208*cloudShadowSun.z);
  float direction=mod(atan(enSun.x,enSun.y)+6.2831853,6.2831853)*1.27323954;
  int a=int(floor(direction)),b=(a+1)%8;
  float va=a<4?ha[a%4]:hb[a%4],vb=b<4?ha[b%4]:hb[b%4];
  float hs=mix(va,vb,fract(direction));horizonShadow=mix(.26,1.,smoothstep(hs-.022,hs+.045,cloudShadowSun.y));
 }
 vec2 satelliteUv=vec2(geo.x-460410.,7578870.-geo.y)/vec2(30540.,27090.);
 vec2 satDx=dFdx(satelliteUv),satDy=dFdy(satelliteUv);
 float eastGate=uSatelliteReady*smoothstep(0.,.012,min(min(satelliteUv.x,satelliteUv.y),min(1.-satelliteUv.x,1.-satelliteUv.y)));
 vec2 regionUV=vec2(geo.x-415200.,7588200.-geo.y)/vec2(82800.,60000.);
 vec2 regDx=dFdx(regionUV),regDy=dFdy(regionUV);
 float regionGate=uSatelliteRegionReady*smoothstep(0.,.006,min(min(regionUV.x,regionUV.y),min(1.-regionUV.x,1.-regionUV.y)));
 float satEdge=max(eastGate,regionGate);
 if(satEdge>.001&&h>0.09&&field<.99){
   vec3 observed=vec3(0.);
   if(regionGate>.001&&eastGate<.995)observed=textureGrad(uSatelliteRegion,clamp(regionUV,0.,1.),regDx,regDy).rgb;
   if(eastGate>.001){vec3 hi=textureGrad(uSatellite,clamp(satelliteUv,0.,1.),satDx,satDy).rgb;observed=mix(observed,hi,regionGate>.001?eastGate:1.);}
   // The image contains daylight shadows and observed colour, not measured material albedo.
   // Moderately lift dark pixels and blend with local rock detail, retaining dynamic illumination.
   vec3 img=pow(max(observed,vec3(.005)),vec3(.85))*.94;
   float hasLand=smoothstep(.004,.030,max(img.r,max(img.g,img.b)));
   // Observed imagery supplies actual geographic colour; mineral shading remains
   // legible in the satellite image's muted steep rock pixels at all quality levels.
   float localWeight=mix(mix(.82,.64,rock),mix(.65,.30,rock),closeFade);
   layer=mix(layer,img*mix(1.,grain,closeFade*.18),satEdge*hasLand*localWeight*(1.-field));
   layer*=mix(1.,.91+.20*rockCoarse.b-.10*fracture,rock*.62*(1.-field));
   // Conservative observed-bright, neutral/warm, gently sloped coastal sand.
   // RGB does not prove lithology; uncertain or unmapped coast stays natural rock.
   float brightness=dot(observed,vec3(.2126,.7152,.0722));
   float warm=smoothstep(-.03,.09,observed.r-observed.b);
   float neutral=1.-smoothstep(.055,.16,max(observed.r,max(observed.g,observed.b))-min(observed.r,min(observed.g,observed.b)));
   float candidate=shore*smoothstep(.17,.34,brightness)*warm*neutral*(1.-forestField)*(1.-field);
   layer=mix(layer,mix(sand,img,.55),candidate*.65);
 }
 // Aerial imagery fixes geographic hue; these procedural near surface variations
 // are applied after the blend so the grass/peat/mineral relief is not washed out.
 float turfFade=(1.-smoothstep(260.,1550.,dist))*(1.-smoothstep(.28,1.7,pixelFoot))*(1.-field)*(1.-woodland)*(1.-smoothstep(.65,.99,rock));
 float turfCavity=0.,turfBare=0.,organics=.5;
 vec2 guv=mat2(.91,.4146,-.4146,.91)*xy/19.5,small=mat2(.58,-.8146,.8146,.58)*xy/2.8;
 vec2 gdx=dFdx(guv),gdy=dFdy(guv),sdx=dFdx(small),sdy=dFdy(small);
 if(turfFade>.002){
   vec4 sod=textureGrad(uOrganicGround,guv,gdx,gdy);
   turfBare=smoothstep(.38,.80,sod.g)*turfFade;
   turfCavity=sod.a*turfFade;organics=sod.b;
   float nearOrganic=(1.-smoothstep(12.,115.,dist))*(1.-smoothstep(.035,.22,pixelFoot));
   if(nearOrganic>.008){
     vec4 fine=textureGrad(uOrganicGround,small,sdx,sdy);
     organics=mix(organics,fine.b,nearOrganic*.63);turfCavity=mix(turfCavity,fine.a*turfFade,nearOrganic*.48);
     detailRelief+=(fine.r-.5)*.042*turfFade*nearOrganic;
   }
   vec3 peat=mix(vec3(.085,.061,.035),vec3(.165,.115,.061),organics);
   layer=mix(layer,peat,turfBare*.29*(1.-gravel*.25));
   layer*=mix(1.,.80+.37*sod.b,turfFade)*(1.-.15*turfCavity);
   detailRelief+=(sod.r-.5)*.23*turfFade;
 }
 // Actual photographed material detail. The near airfield is grass, not bare green paint.
 // No change to survey mesh, no new draw pass, no new distant fragment fetches.
 float photoGrassMask=(1.-smoothstep(.34,.86,rock))*(1.-woodland*.76)*smoothstep(.65,.98,worldNormal.y);
 #if ASTER_TERRAIN_PORTABLE == 0
 float macroPhotoFade=uPhotoStrength*uPhotoReady.y*photoGrassMask*(1.-smoothstep(360.,2600.,dist))*(1.-smoothstep(2.,9.,pixelFoot));
#endif
 float nearPhotoFade=uPhotoStrength*uPhotoReady.x*photoGrassMask*(1.-smoothstep(40.,280.,dist))*(1.-smoothstep(.10,.62,pixelFoot));
 vec2 moorUV=mat2(.946,-.324,.324,.946)*xy/90.,turfUV=mat2(.86,.51,-.51,.86)*xy/1.4;
 vec2 moorDx=dFdx(moorUV),moorDy=dFdy(moorUV),turfDx=dFdx(turfUV),turfDy=dFdy(turfUV);
 #if ASTER_TERRAIN_PORTABLE == 0
 if(macroPhotoFade>.004){
   vec4 moorScan=textureGrad(uSurfaceMoor,moorUV,moorDx,moorDy);
   float relative=clamp(dot(moorScan.rgb,vec3(.2126,.7152,.0722))/.074,.48,1.84);
   layer*=mix(1.,relative,macroPhotoFade*mix(.60,.75,field));
   detailRelief+=(moorScan.a-.5)*.22*macroPhotoFade;
 }
 #endif
 if(nearPhotoFade>.004){
   vec4 grassScan=textureGrad(uSurfaceTurf,turfUV,turfDx,turfDy);
   vec3 naturalTurf=grassScan.rgb*vec3(.96,.97,1.35);
   // Keep underlying terrain hue/peat distribution rather than replacing geography with a repeated paint.
   layer=mix(layer,naturalTurf*mix(.83,1.,field)*(1.-.12*uWetness),nearPhotoFade*mix(.64,.83,field)*(1.-turfBare*.46));
   detailRelief+=(grassScan.a-.5)*.037*nearPhotoFade;
 }
 float shelteredMoss=clamp(.37+.34*northFacing+.48*valley,0.,1.)*smoothstep(.61,.87,worldNormal.y)*(1.-smoothstep(420.,920.,h))*smoothstep(.35,.68,lichen)*(1.-field);
 layer=mix(layer,layer*vec3(.84,1.20,.68)+vec3(.006,.012,.0),shelteredMoss*(.16+.34*rock));
 // Subtle crevice and stratum colour independently of physical lighting; broad
 // bands remain coherent rather than embossed regular cells.
 float mineralContact=rock*(1.-field)*(1.-smoothstep(3500.,15000.,dist));
 layer*=1.-mineralContact*(.14*fracture+.07*stratum);
 // Preserve observed regional hue, but keep actual canopy cells visible after
 // satellite blending; mipmapped contrast naturally disappears at great distance.
 layer*=mix(1.,.83+.34*cells.r-.13*cells.g,farCanopy*.82);
 float snowPatch=smoothstep(.30,.66,.62*macroA.r+.38*macroB.g+.24*uSnowCover);
 float sysSnow=uSnowCover*smoothstep(95.,570.,h)*smoothstep(.50,.86,worldNormal.y)*snowPatch*(1.-field);
 float frostGrass=uSnowCover*.20*(1.-rock)*(1.-smoothstep(180.,700.,h))*smoothstep(.22,.68,macroB.a)*(1.-field);
 float snowCoverage=max(max(sysSnow,frostGrass),frost*.92*(1.-field));
 float snowFine=1.;
 vec2 snowUv=mat2(.93,.368,-.368,.93)*xy/vec2(34.,9.),snowDx=dFdx(snowUv),snowDy=dFdy(snowUv);
 if(closeFade>.006&&snowCoverage>.02){
  vec4 drift=textureGrad(uOrganicGround,snowUv,snowDx,snowDy);
  float snowDetail=closeFade*snowCoverage*(1.-smoothstep(.5,2.5,pixelFoot));
  snowFine=mix(1.,.90+.19*drift.r-.06*drift.a,snowDetail);
  detailRelief+=(drift.r-.5)*.17*snowDetail;
 }
 vec3 snowCol=mix(vec3(.53,.63,.72),vec3(.85,.88,.87),smoothstep(.31,.73,macroB.r));
 layer=mix(layer,snowCol*grain*snowFine*mix(.72,1.,horizonShadow),snowCoverage*.87);
 layer*=(1.-.27*uWetness*(1.-snowCoverage)*(1.-field));
 float twilight=1.-smoothstep(.13,.30,cloudShadowSun.y);
 layer=mix(layer,layer*vec3(1.15,1.,.87),twilight*max(frost,sysSnow)*.48);
 
 if(uTerrainDetail>.5&&dist<180.&&snowCoverage>.03&&pixelFoot<.27){
  float flake=dtHash(floor(xy*4.));vec3 hv=normalize(normalize(cameraPosition-rockWorld)+cloudShadowSun);
  float sparkle=smoothstep(.985,.999,flake)*pow(max(0.,dot(worldNormal,hv)),36.)*(1.-smoothstep(.09,.27,pixelFoot));
  layer+=vec3(.08,.10,.12)*sparkle*snowCoverage;
 }
 layer*=1.-.27*marineWet;
 float groundGrazing=pow(1.-max(0.,dot(worldNormal,normalize(cameraPosition-rockWorld))),5.);
 layer+=vec3(.008,.010,.011)*groundGrazing*uWetness*(1.-field)*(1.-snowCoverage*.42);
 diffuseColor.rgb=layer;
 `)
 .replace('#include <roughnessmap_fragment>',`float wetFilm=uWetness*(1.-snowCoverage)*(1.-field)*(.25+.75*smoothstep(.30,.74,.57*macroB.r+.43*macroA.g));float roughnessFactor=mix(.96,.87,rock);roughnessFactor=mix(roughnessFactor,.88,fracture*rock*.40);roughnessFactor=mix(roughnessFactor,.54,wet*.75);roughnessFactor=mix(roughnessFactor,.45,marineWet*.70);roughnessFactor=mix(roughnessFactor,.86,frost);roughnessFactor=mix(roughnessFactor,.97,field);roughnessFactor=mix(roughnessFactor,mix(.66,.46,rock),wetFilm);roughnessFactor=mix(roughnessFactor,.54,wetCliff*uWetness*.42);roughnessFactor=mix(roughnessFactor,.86,snowCoverage);vec3 nx=dFdx(worldNormal),ny=dFdy(worldNormal);float normalVariance=max(dot(nx,nx),dot(ny,ny));roughnessFactor=sqrt(clamp(roughnessFactor*roughnessFactor+clamp(normalVariance*.24,0.,.16),0.,1.));`)
 .replace('#include <normal_fragment_maps>',`
 // Texture-gradient microrelief uses derivatives of already sampled atlas data (no additional fetch).
 vec3 pt=-vViewPosition;vec3 sx=dFdx(pt),sy=dFdy(pt);
 vec3 r1=cross(sy,normal),r2=cross(normal,sx);float det=dot(sx,r1);
 vec3 grad=sign(det)*(dFdx(detailRelief)*r1+dFdy(detailRelief)*r2);
 float westSteepFar=(1.-smoothstep(457920.,458190.,geo.x))*(1.-smoothstep(.68,.83,worldNormal.y))*smoothstep(550.,1550.,dist);
 if(abs(det)>1e-6){
   // Bounded slope avoids glancing single-pixel specular flashes from very
   // steep derivative discontinuities, with no sub-pixel invented geometry.
   vec3 bump=grad/max(abs(det),1e-6);float mag=length(bump),maxTilt=mix(.32,.58,rock);
   bump*=min(1.,maxTilt/max(1e-5,mag));
   normal=normalize(normal-bump*(1.-field+field*nearPhotoFade*.40)*(1.-westSteepFar));
   roughnessFactor=sqrt(clamp(roughnessFactor*roughnessFactor+.065*smoothstep(.14,.65,mag),0.,1.));
 }
 `)
 .replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
 float cloudMask=0.,cover=1.;
 if(cloudShadowPower>.5&&rockWorld.y<845.){
   float height=655.-rockWorld.y;vec2 cloudPoint=rockWorld.xz+cloudShadowSun.xz*max(height,0.)/max(cloudShadowSun.y,.09);vec2 q=cloudPoint*.001+vec2(cloudShadowTime*.0025,-cloudShadowTime*.001);
   float n=.6*dn(q)+.3*dn(q*2.1+17.)+.1*dn(q*4.2-9.);cover=smoothstep(.42+cloudShadowCoverBias,.55+cloudShadowCoverBias,dn(q*.34+vec2(33.,27.)));
   if(cloudShadowQuality>.5){q=cloudPoint*.00105+vec2(cloudShadowTime*.0024,-cloudShadowTime*.0015);vec2 w=q+vec2(dn(q*.43+6.2)*.8,dn(q*.51+19.2)*.8);n=.56*dn(w)+.29*dn(w*2.08+17.2)+.15*dn(w*4.13+vec2(8.2,14.7))+.19*(dn(q*.29+11.7)-.45);cover=smoothstep(.42+cloudShadowCoverBias,.55+cloudShadowCoverBias,dn(q*.34+vec2(33.,27.)));}
   cloudMask=smoothstep(.41,.68,n)*(1.-smoothstep(620.,845.,rockWorld.y))*cover;
 }
 float cloudDirect=(1.-.68*cloudMask)*mix(horizonShadow,1.,field);reflectedLight.directDiffuse*=cloudDirect;reflectedLight.directSpecular*=cloudDirect;
 float ao=(1.-.33*valley)*(1.-.17*woodland)*(1.-.19*cells.g*farCanopy)*(1.-.13*rock*fracture)*(1.-.16*turfCavity)*mix(.69+.31*skyVisibility,1.,field);
 reflectedLight.indirectDiffuse*=mix(ao,1.,field);reflectedLight.indirectSpecular*=mix(ao,1.,field);reflectedLight.indirectDiffuse*=mix(vec3(1.),vec3(.86,.95,1.06),snowCoverage*.65);
 `)
 .replace('#include <tonemapping_fragment>','gl_FragColor.rgb=asterHaze(gl_FragColor.rgb,rockWorld,uHorizon,uZenith,uSun,uHazeDensity,uScatter);\n#include <tonemapping_fragment>')
 .replace('#include <fog_fragment>','');
 // Only the High/full active variant acquires this additional sampler. The
 // original Low/Medium/portable shader is byte-for-byte unchanged.
 if(measured.active()){
  Object.assign(s.uniforms,measured.uniforms);
  s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nuniform sampler2D uMeasuredSlope;uniform vec3 uMeasuredBounds;');
  const geoLine='vec2 geo=vec2(486288.521882+.975208*xy.x-.221287*xy.y,7569949.741299-.221287*xy.x-.975208*xy.y);';
  if(!s.fragmentShader.includes(geoLine))throw Error('Measured normal shader coordinate hook missing');
  s.fragmentShader=s.fragmentShader.replace(geoLine,geoLine+`
   float measuredBlend=0.;
   vec2 measuredEN=vec2(.9752088472092223*xy.x-.22128647569352214*xy.y,-.22128647569352214*xy.x-.9752088472092223*xy.y);
   vec2 measuredUV=vec2(measuredEN.x-uMeasuredBounds.x,uMeasuredBounds.y-measuredEN.y)/uMeasuredBounds.z;
   vec2 measuredEdge=min(measuredUV,1.-measuredUV);
   float measuredFade=smoothstep(.01,.10,min(measuredEdge.x,measuredEdge.y))*(1.-smoothstep(1600.,2600.,dist))*(1.-smoothstep(6.,16.,pixelFoot))*(1.-field);
   if(measuredFade>.003){
     vec4 survey=texture2D(uMeasuredSlope,measuredUV);
     vec3 surveyNormal=normalize(survey.rgb*2.-1.);
     vec3 normalDelta=surveyNormal-worldNormal;
     measuredBlend=measuredFade*smoothstep(.98,.999,survey.a)*.75;
     normalDelta*=min(1.,.45/max(length(normalDelta),1e-5));
     worldNormal=normalize(worldNormal+normalDelta*measuredBlend);
     slope=1.-max(0.,worldNormal.y);
   }
  `);
  const normalLine='vec3 pt=-vViewPosition;vec3 sx=dFdx(pt),sy=dFdy(pt);';
  if(!s.fragmentShader.includes(normalLine))throw Error('Measured normal lighting hook missing');
  s.fragmentShader=s.fragmentShader.replace(normalLine,'if(measuredBlend>.003) normal=normalize((viewMatrix*vec4(worldNormal,0.)).xyz);\n '+normalLine);
 }
 };
 return mat;
}
