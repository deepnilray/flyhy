// Static geometry memory optimization. Preserve position/index/UV and exact
// collision geometry. Normalize 16-bit color/normal values on GPU.
import * as T from './vendor/three.module.min.js';
export function compactStaticAttributes(geometry,{minVertices=1024}={}){
 const stats={geometry:1,vertices:0,bytesBefore:0,bytesAfter:0,bytesSaved:0,converted:0};
 if(!geometry?.isBufferGeometry||geometry.morphAttributes?.position?.length||geometry.morphAttributes?.normal?.length||geometry.getAttribute('skinIndex')||geometry.getAttribute('skinWeight'))return stats;
 const count=geometry.getAttribute('position')?.count||0;if(count<minVertices)return stats;stats.vertices=count;
 for(const [name,lower,upper,Ctor] of [['normal',-1,1,Int16Array],['color',0,1,Uint16Array]]){
  const a=geometry.getAttribute(name);if(!a||a.isInterleavedBufferAttribute||a.usage!==T.StaticDrawUsage||!(a.array instanceof Float32Array)||a.normalized||a.itemSize!==3)continue;
  // Any HDR/unexpected or invalid source values leave the attribute untouched.
  if(!a.array.every(v=>Number.isFinite(v)&&v>=lower-1e-6&&v<=upper+1e-6))continue;
  const max=lower<0?32767:65535,q=new Ctor(a.array.length);
  for(let i=0;i<q.length;i++)q[i]=Math.round(Math.max(lower,Math.min(upper,a.array[i]))*max);
  geometry.setAttribute(name,new T.BufferAttribute(q,3,true));
  stats.bytesBefore+=a.array.byteLength;stats.bytesAfter+=q.byteLength;stats.converted++;
 }
 stats.bytesSaved=stats.bytesBefore-stats.bytesAfter;return stats;
}
// Call only on new immutable batches before their first upload.
export function compactStaticTree(root,opts){
 let total={geometry:0,vertices:0,bytesBefore:0,bytesAfter:0,bytesSaved:0,converted:0};const seen=new Set();
 root?.traverse(o=>{if(!o.isMesh||o.isSkinnedMesh||!o.geometry||seen.has(o.geometry))return;seen.add(o.geometry);const s=compactStaticAttributes(o.geometry,opts);for(const k in total)total[k]+=s[k];});return total;
}
