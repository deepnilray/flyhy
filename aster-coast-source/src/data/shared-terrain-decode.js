// Immutable in-session source geography: both flight solver and renderer read these arrays.
// Never modify or transfer their ArrayBuffers. Only audited terrain modules import this cache.
// Reuse promises as well as resolved buffers; a failed decode can be retried.
const retained=new Map();let decodes=0,hits=0;
export function sharedTerrainBuffer(encoded){
 if(retained.has(encoded)){hits++;return retained.get(encoded)}
 const pending=(async()=>{
  decodes++;
  const bytes=typeof Uint8Array.fromBase64==='function'?Uint8Array.fromBase64(encoded):(()=>{const text=atob(encoded),a=new Uint8Array(text.length);for(let i=0;i<text.length;i++)a[i]=text.charCodeAt(i);return a})();
  return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
 })();
 retained.set(encoded,pending);
 pending.catch(()=>{if(retained.get(encoded)===pending)retained.delete(encoded)});
 return pending;
}
// Native-endian Int16 interpretation is identical to the legacy byte-copy path.
// When alignment is unsuitable, keep exactly the legacy copy instead.
export function sharedLakeHeights(lakeBytes){
 if(!lakeBytes)return null;
 const off=lakeBytes.byteOffset,len=lakeBytes.byteLength;
 if(!(off&1)&&!(len&1))return new Int16Array(lakeBytes.buffer,off,len/2);
 const a=new Uint8Array(len);a.set(lakeBytes);return new Int16Array(a.buffer);
}
export function terrainDecodeStats(){return {cached:retained.size,decodes,hits}}
