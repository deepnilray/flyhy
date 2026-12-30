// Exact CPU backing for immutable geographic vertex attributes only.
// Keep original WebGL attribute types and shader values. The vendored Three
// WebGLAttributes reads array on initial bufferData/context restoration, and
// does not read it on unchanged-version frames. Expand once for that upload,
// then release the transient array. Unexpected extra CPU access or version
// changes fail open to the normal mutable BufferAttribute.
function packZeroRows(array,itemSize){
 const n=array.length/itemSize,bytes=array.BYTES_PER_ELEMENT*itemSize;
 if(!Number.isInteger(n)||n<128||!ArrayBuffer.isView(array)||array instanceof DataView)return null;
 // Copy raw 32-bit words where aligned (including Float32 NaN payloads
 // and signed zero), otherwise bytes. No transient subarray objects per row.
 const wordSize=bytes%4===0&&array.byteOffset%4===0?4:1,View=wordSize===4?Uint32Array:Uint8Array,stride=bytes/wordSize;
 const input=new View(array.buffer,array.byteOffset,array.byteLength/wordSize),mask=new Uint8Array(Math.ceil(n/8));
 let active=0;
 for(let i=0;i<n;i++){let nz=0;for(let k=0;k<stride;k++)nz|=input[i*stride+k];if(nz){mask[i>>3]|=1<<(i&7);active++;}}
 const tightBytes=mask.byteLength+active*bytes;
 if(array.byteLength-tightBytes<1024||tightBytes>array.byteLength*.8)return null;
 const values=new View(active*stride);let cursor=0;
 for(let i=0;i<n;i++)if(mask[i>>3]&(1<<(i&7))){const at=i*stride;for(let k=0;k<stride;k++)values[cursor++]=input[at+k];}
 return {mask,values,Ctor:array.constructor,length:array.length,n,View,stride,originalBytes:array.byteLength,tightBytes};
}
function unpackZeroRows(backing){
 const array=new backing.Ctor(backing.length),raw=new backing.View(array.buffer,array.byteOffset,array.byteLength/backing.View.BYTES_PER_ELEMENT);
 let cursor=0;
 for(let i=0;i<backing.n;i++)if(backing.mask[i>>3]&(1<<(i&7))){const at=i*backing.stride;for(let k=0;k<backing.stride;k++)raw[at+k]=backing.values[cursor++];}
 return array;
}
export function makeGeoBackingStats(){return {attributes:0,originalBytes:0,packedBytes:0,savedBytes:0,expandedBytes:0,peakExpandedBytes:0,expansions:0,firstUploads:0,failOpen:0,decodeMs:0,maxDecodeMs:0,packMs:0};}
export function compactImmutableGeoBacking(attribute,stats){
 if(!attribute||attribute.isInterleavedBufferAttribute||attribute.isInstancedBufferAttribute||attribute.isGLBufferAttribute||attribute.usage!==35044||!['Float32Array','Uint8Array','Int8Array','Uint16Array','Int16Array','Uint32Array','Int32Array'].includes(attribute.array?.constructor?.name))return false;
 const t0=performance.now();let backing=packZeroRows(attribute.array,attribute.itemSize);stats.packMs+=performance.now()-t0;
 if(!backing)return false;
 let expanded=null,reads=0,packed=true;const oldUpload=attribute.onUploadCallback,version=attribute.version,originalBytes=backing.originalBytes,tightBytes=backing.tightBytes;
 stats.attributes++;stats.originalBytes+=originalBytes;stats.packedBytes+=tightBytes;stats.savedBytes+=originalBytes-tightBytes;
 function releaseExpansion(){if(expanded){stats.expandedBytes-=expanded.byteLength;expanded=null;}reads=0;}
 function failOpen(array){
  if(!packed)return array;
  packed=false;releaseExpansion();backing=null;
  stats.packedBytes-=tightBytes;stats.savedBytes-=originalBytes-tightBytes;stats.failOpen++;
  Object.defineProperty(attribute,'array',{value:array,writable:true,enumerable:true,configurable:true});
  attribute.onUploadCallback=oldUpload;
  return array;
 }
 Object.defineProperty(attribute,'array',{enumerable:true,configurable:true,
  get(){
   if(!expanded){const t=performance.now();expanded=unpackZeroRows(backing);const dt=performance.now()-t;stats.decodeMs+=dt;stats.maxDecodeMs=Math.max(stats.maxDecodeMs,dt);stats.expansions++;stats.expandedBytes+=expanded.byteLength;stats.peakExpandedBytes=Math.max(stats.peakExpandedBytes,stats.expandedBytes);}
   // A second read before upload completion is unexpected in the immutable
   // initial-upload path. Keep the exact same mutable array and drop backing,
   // preserving even direct CPU writes through the first returned reference.
   if(++reads>1||attribute.version!==version)return failOpen(expanded);
   return expanded;
  },
  set(array){failOpen(array);}
 });
 attribute.onUploadCallback=function(){
  // Retain original upload hooks. If a hook reads/replaces the array, its
  // ordinary mutable semantics are restored by the accessors above.
  oldUpload.call(this);
  if(!packed)return;
  if(attribute.version!==version){failOpen(expanded);return;}
  // Three retains its local typed-array reference through bufferData, so the
  // synchronous GPU upload still sees every original byte. The next context
  // restoration re-expands untouched immutable data.
  stats.firstUploads++;releaseExpansion();
 };
 return true;
}
