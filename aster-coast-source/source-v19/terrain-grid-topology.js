// One immutable regular terrain index topology per grid resolution per
// Terrain lifetime. Geometry positions/materials remain individually built.
// Each geometry owns its own BufferAttribute identity and GPU lifetime;
// only the read-only CPU typed array is shared. No terrain code writes a
// tile's index array (sector compaction owns a different mutable buffer).
export function terrainGridTopology(n,cache=null){
 if(!Number.isSafeInteger(n)||n<1||n>256)throw RangeError('Invalid terrain grid topology');
 if(cache?.has(n))return cache.get(n);
 const side=n+1,vertices=side*side+4*side;
 const index=new (vertices>65535?Uint32Array:Uint16Array)(6*n*n+24*n);
 let offset=0;
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){
  const a=j*side+i,b=a+side;
  index[offset++]=a;index[offset++]=b;index[offset++]=a+1;
  index[offset++]=a+1;index[offset++]=b;index[offset++]=b+1;
 }
 const edges=Object.freeze([
  Object.freeze(Array.from({length:side},(_,i)=>i)),
  Object.freeze(Array.from({length:side},(_,i)=>i*side+n)),
  Object.freeze(Array.from({length:side},(_,i)=>n*side+n-i)),
  Object.freeze(Array.from({length:side},(_,i)=>(n-i)*side))
 ]);
 for(let d=0;d<4;d++){
  const ids=edges[d],base=side*side+d*side;
  for(let i=0;i<n;i++){
   const a=ids[i],b=ids[i+1];
   index[offset++]=a;index[offset++]=base+i;index[offset++]=b;
   index[offset++]=b;index[offset++]=base+i;index[offset++]=base+i+1;
  }
 }
 if(offset!==index.length)throw Error('Terrain topology size mismatch');
 const topology=Object.freeze({index,edges});
 cache?.set(n,topology);return topology;
}
