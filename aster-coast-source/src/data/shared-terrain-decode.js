// Immutable in-session source geography: both flight solver and renderer read these arrays.
// Never modify or transfer their ArrayBuffers. Only audited terrain modules import this cache.
// Reuse promises as well as resolved buffers; a failed decode can be retried.
const retained=new Map(),n50Retained=new Map();let decodes=0,hits=0;
async function inflate(encoded){
 decodes++;
 const bytes=typeof Uint8Array.fromBase64==='function'?Uint8Array.fromBase64(encoded):(()=>{const text=atob(encoded),a=new Uint8Array(text.length);for(let i=0;i<text.length;i++)a[i]=text.charCodeAt(i);return a})();
 return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}
export function sharedTerrainBuffer(encoded){
 if(retained.has(encoded)){hits++;return retained.get(encoded)}
 const pending=inflate(encoded);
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
// Exact N50 geography: public .n50 is the unchanged classification mask.
 // Lake heights are losslessly stored in 64-cell pages, with -32768 for all
 // absent values. A copy of the mask and populated pages releases the original
 // compressed raster's decoded backing. Both render and flight share the same
 // immutable result and function; the legacy raw decoder remains independent.
export function sharedN50(encoded,count){
 if(!Number.isSafeInteger(count)||count<=0||count>0xffffffff)throw RangeError('Invalid N50 dimensions');
 const cached=n50Retained.get(encoded);
 if(cached){if(cached.count!==count)throw Error('N50 cached dimensions mismatch');hits++;return cached.promise;}
 const promise=inflate(encoded).then(raw=>{
  if(raw.byteLength!==count*3)throw Error('N50 dimensions mismatch');
  const n50=new Uint8Array(raw,0,count).slice(),lakes=sharedLakeHeights(new Uint8Array(raw,count,count*2));
  const temp=new Uint32Array(Math.ceil(count/64));let pages=0;
  for(let i=0;i<temp.length;i++)for(let j=i*64;j<Math.min(count,(i+1)*64);j++)if(lakes[j]!==-32768){temp[i]=++pages;break;}
  const index=pages<=65535?Uint16Array.from(temp):temp,values=new Int16Array(pages*64);values.fill(-32768);
  for(let i=0;i<index.length;i++)if(index[i])values.set(lakes.subarray(i*64,Math.min(count,(i+1)*64)),(index[i]-1)*64);
  // Closure captures only compact arrays, not the original raw raster.
  return makeN50Result(n50,index,values,count,pages);
 });
 const record={count,promise};n50Retained.set(encoded,record);
 promise.catch(()=>{if(n50Retained.get(encoded)===record)n50Retained.delete(encoded);});
 return promise;
}
function makeN50Result(n50,index,values,count,pages){
 const lakeAt=i=>{if(!Number.isInteger(i)||i<0||i>=count)return undefined;const p=index[i>>>6];return p?values[(p-1)*64+(i&63)]:-32768;};
 return Object.freeze({n50,lakeAt,n50StorageBytes:n50.byteLength+index.byteLength+values.byteLength,n50PageCount:pages});
}
export function terrainDecodeStats(){return {cached:retained.size+n50Retained.size,decodes,hits}}
