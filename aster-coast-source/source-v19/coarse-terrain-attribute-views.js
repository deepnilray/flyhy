// Permanent non-rendered coarse tile meshes retain their BufferAttribute
// identities for terrain sampling, morph references and road/forest stamps.
// Once the sector has copied exact typed arrays, share its backing allocation.
// If a future operation mutates a base mesh, detach first to preserve the
// original separate-sector semantics.
const shared=new WeakMap();
export function shareCoarseAttribute(entries,merged,name){
 if(!merged?.array?.subarray)return 0;
 let bytes=0;
 for(const e of entries){
  const mesh=e.mesh,a=mesh?.geometry?.attributes?.[name],old=a?.array;
  if(!old||!old.subarray||old.constructor!==merged.array.constructor||a.itemSize!==merged.itemSize||a.normalized!==merged.normalized)continue;
  const start=e.vertexStart*a.itemSize,end=start+old.length;
  if(!Number.isSafeInteger(start)||start<0||end>merged.array.length||old.length!==a.count*a.itemSize)continue;
  const slice=merged.array.subarray(start,end);
  if(slice.buffer===old.buffer&&slice.byteOffset===old.byteOffset)continue;
  a.array=slice;
  let names=shared.get(mesh);if(!names){names=new Set();shared.set(mesh,names)}names.add(name);
  bytes+=old.byteLength;
 }
 return bytes;
}
export function detachSharedCoarseAttributes(mesh){
 const names=shared.get(mesh);if(!names)return 0;
 let bytes=0;
 for(const name of names){const a=mesh.geometry.attributes[name];a.array=a.array.slice();bytes+=a.array.byteLength}
 shared.delete(mesh);return bytes;
}
