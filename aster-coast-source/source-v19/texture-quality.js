// Apply GPU anisotropic filtering to genuine mipmapped material maps only.
// Do not change depth, lookup, MRT, cubemap or compressed terrain data filters.
// Re-scan sparingly to include lazy streamed meshes/cast rather than every frame.
import * as T from './vendor/three.module.min.js';
export function installTextureQuality(renderer,scene,terrainMaterial){
 const cap=Math.max(1,renderer.capabilities.getMaxAnisotropy?.()||1),known=new WeakMap();
 let last=-Infinity,lastTier='',stats={cap,requested:1,applied:0};
 const maps=['map','normalMap','roughnessMap','metalnessMap','aoMap','emissiveMap','bumpMap','alphaMap','lightMap','clearcoatMap','clearcoatRoughnessMap','clearcoatNormalMap','specularColorMap'];
 function update(tier='low',postQuality='auto',force=false){
  const level=tier==='ultra'||tier==='high'?16:tier==='medium'||postQuality==='medium'?8:2,n=Math.min(cap,level),now=performance.now();
  if(!force&&lastTier===String(n)&&now-last<1200)return stats;
  last=now;lastTier=String(n);let count=0;
  const tune=t=>{if(!t?.isTexture||t.isCubeTexture||t.isDepthTexture||t.isData3DTexture||t.isDataArrayTexture||!t.generateMipmaps)return;if(![T.NearestMipmapNearestFilter,T.NearestMipmapLinearFilter,T.LinearMipmapNearestFilter,T.LinearMipmapLinearFilter].includes(t.minFilter))return;if(known.get(t)===n&&t.anisotropy===n)return;try{t.anisotropy=n;t.needsUpdate=true;known.set(t,n);count++}catch{}};
  scene.traverse(o=>{if(!o.isMesh)return;for(const m of Array.isArray(o.material)?o.material:[o.material])if(m){for(const k of maps)tune(m[k]);}});
  terrainMaterial?.userData?.setAnisotropy?.(n);stats={cap,requested:n,applied:stats.applied+count};return stats;
 }
 return{update,info:()=>({...stats})};
}
