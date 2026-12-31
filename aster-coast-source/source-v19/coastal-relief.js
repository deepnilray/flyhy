import * as T from './vendor/three.module.min.js';

// The regional image and this normal map share a north-up footprint.
// Gzipped RG8, no colour transform. One extra lookup, no scene pass.
// A failed download leaves the original streamed vertex normals in place.
export const RELIEF={width:2070,height:1500};
export function unpackRelief(bytes){
 const {width,height}=RELIEF;
 if(bytes.length!==width*height*2)throw Error('Unexpected relief grid length');
 const map=new T.DataTexture(bytes,width,height,T.RGFormat);
 map.colorSpace=T.NoColorSpace;map.flipY=false;
 map.generateMipmaps=true;map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter;map.needsUpdate=true;
 return map;
}
export function loadRelief(material,uniforms){
 const controller=new AbortController();
 let map;
 material.addEventListener('dispose',()=>{controller.abort();map?.dispose()});
 if(typeof DecompressionStream==='undefined'||typeof document==='undefined')return;
 fetch(new URL('data/relief-40.rg',document.baseURI),{signal:controller.signal,priority:'low'}).then(async response=>{
  if(!response.ok||!response.body)return;
  const raw=response.body.pipeThrough(new DecompressionStream('gzip'));
  const bytes=new Uint8Array(await new Response(raw).arrayBuffer());
  if(controller.signal.aborted)return;
  map=unpackRelief(bytes);
  uniforms.uRelief.value=map;
  uniforms.uReliefReady.value=1;
  material.userData.reliefLoaded=true;
 }).catch(()=>{ /* Optional. Coast geometry and the original lighting still work. */ });
}
