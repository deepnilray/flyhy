// Bounded local material scans, CC0: ambientCG Grass004; Poly Haven Rocky Terrain 02 and Aerial Rocks 02.
import * as T from './vendor/three.module.min.js';
import turfURL from './assets/materials/turf-photo.webp';
import moorURL from './assets/materials/moor-photo.webp';
import rockURL from './assets/materials/rock-relief.png';
export const terrainPhotos={turf:null,moor:null,rock:null};
let pending=null;
export function prepareTerrainPhotoMaterials(){
 if(pending)return pending;
 const loader=new T.TextureLoader();
 pending=Promise.allSettled([['turf',turfURL,T.SRGBColorSpace],['moor',moorURL,T.SRGBColorSpace],['rock',rockURL,T.NoColorSpace]].map(async ([name,url,colorSpace])=>{
  const t=await loader.loadAsync(url);t.colorSpace=colorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.generateMipmaps=true;t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;t.anisotropy=4;t.needsUpdate=true;terrainPhotos[name]=t;
 }));
 return pending;
}

// Failed unpublished boot only; all texture-load promises already settled.
export function discardUnpublishedTerrainPhotos(){for(const name of Object.keys(terrainPhotos)){terrainPhotos[name]?.dispose();terrainPhotos[name]=null}pending=null;}
