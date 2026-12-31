// Lossless CPU storage for immutable geographic color/index attributes.
// Preserve original WebGL typed arrays and upload values. Ordinary CPU access
// and changes fall back to a mutable BufferAttribute. No GPU format change.
function packColors(a){
 if(!(a instanceof Uint16Array)||a.length%3)return null;
 const rows=a.length/3,dict=[],map=new Map(),ids=new Uint32Array(rows);
 for(let i=0;i<rows;i++){
  const j=i*3,key=a[j]*4294967296+a[j+1]*65536+a[j+2];let id=map.get(key);
  if(id===undefined){id=map.size;map.set(key,id);dict.push(a[j],a[j+1],a[j+2]);}
  ids[i]=id;
 }
 const C=map.size<=256?Uint8Array:map.size<=65536?Uint16Array:Uint32Array;
 const codes=new C(ids),values=Uint16Array.from(dict),packedBytes=codes.byteLength+values.byteLength;
 if(a.byteLength-packedBytes<1024||packedBytes>a.byteLength*.8)return null;
 return {packedBytes,unpack(){const out=new Uint16Array(rows*3);for(let i=0;i<rows;i++){let j=codes[i]*3,k=i*3;out[k]=values[j];out[k+1]=values[j+1];out[k+2]=values[j+2];}return out;}};
}
function packIndices(a){
 if(!(a instanceof Uint16Array||a instanceof Uint32Array))return null;
 let prev=0,n=0;
 for(let i=0;i<a.length;i++){const d=a[i]-prev;prev=a[i];const z=d>=0?2*d:-2*d-1;n+=z<128?1:z<16384?2:z<2097152?3:z<268435456?4:5;}
 if(a.byteLength-n<1024||n>a.byteLength*.8)return null;
 const data=new Uint8Array(n),Ctor=a.constructor,length=a.length;let j=0;prev=0;
 for(let i=0;i<length;i++){let d=a[i]-prev,z=d>=0?2*d:-2*d-1;prev=a[i];while(z>=128){data[j++]=128+z%128;z=Math.floor(z/128);}data[j++]=z;}
 return {packedBytes:n,unpack(){const out=new Ctor(length);let at=0,last=0;for(let i=0;i<length;i++){let z=0,scale=1,b;do{b=data[at++];z+=(b%128)*scale;scale*=128;}while(b>=128);last+=z%2?-(z+1)/2:z/2;out[i]=last;}return out;}};
}
export function makeRenderBackingStats(){return {attributes:0,originalBytes:0,packedBytes:0,savedBytes:0,expandedBytes:0,peakExpandedBytes:0,expansions:0,firstUploads:0,failOpen:0,packMs:0,decodeMs:0,maxDecodeMs:0,colors:0,indices:0};}
export function compactRenderBacking(attribute,kind,stats){
 if(!attribute||attribute.isInterleavedBufferAttribute||attribute.isInstancedBufferAttribute||attribute.isGLBufferAttribute||attribute.usage!==35044)return false;
 const arr=attribute.array;
 if(!arr||arr.length<128)return false;
 const t0=performance.now();let backing=kind==='color'&&attribute.itemSize===3?packColors(arr):kind==='index'&&attribute.itemSize===1?packIndices(arr):null;stats.packMs+=performance.now()-t0;
 if(!backing)return false;
 let expanded=null,reads=0,packed=true;const oldUpload=attribute.onUploadCallback,version=attribute.version,originalBytes=arr.byteLength,tightBytes=backing.packedBytes;
 stats.attributes++;stats.originalBytes+=originalBytes;stats.packedBytes+=tightBytes;stats.savedBytes+=originalBytes-tightBytes;stats[kind==='color'?'colors':'indices']++;
 function release(){if(expanded){stats.expandedBytes-=expanded.byteLength;expanded=null;}reads=0;}
 function failOpen(array){if(!packed)return array;packed=false;release();backing=null;stats.packedBytes-=tightBytes;stats.savedBytes-=originalBytes-tightBytes;stats.failOpen++;Object.defineProperty(attribute,'array',{value:array,writable:true,enumerable:true,configurable:true});attribute.onUploadCallback=oldUpload;return array;}
 Object.defineProperty(attribute,'array',{enumerable:true,configurable:true,get(){
   if(!expanded){const t=performance.now();expanded=backing.unpack();const dt=performance.now()-t;stats.decodeMs+=dt;stats.maxDecodeMs=Math.max(stats.maxDecodeMs,dt);stats.expansions++;stats.expandedBytes+=expanded.byteLength;stats.peakExpandedBytes=Math.max(stats.peakExpandedBytes,stats.expandedBytes);}
   if(++reads>1||attribute.version!==version)return failOpen(expanded);return expanded;
  },set(array){failOpen(array);}});
 attribute.onUploadCallback=function(){oldUpload.call(this);if(!packed)return;if(attribute.version!==version){failOpen(expanded);return;}stats.firstUploads++;release();};
 return true;
}
export function compactGeographicRenderBacking(root){
 const stats=makeRenderBackingStats(),seen=new Set();
 root.traverse(o=>{if(!o.isMesh||o.isInstancedMesh||o.isSkinnedMesh||!o.geometry?.index||!(o.material?.userData?.geoAttributeRole||o.geometry.attributes.geoFacade&&o.geometry.attributes.geoRoad)||seen.has(o.geometry))return;
  seen.add(o.geometry);const g=o.geometry;compactRenderBacking(g.attributes.color,'color',stats);compactRenderBacking(g.index,'index',stats);
 });
 return stats;
}
