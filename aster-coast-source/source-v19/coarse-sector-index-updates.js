// Original exact dynamic index compaction: the permanent terrain vertices
// and original index sequences never change. A tile's last compacted start
// proves its existing bytes remain valid when it keeps the same destination.
export function compactCoarseSectorRanges(sector){
 const {entries,mesh,original}=sector,index=mesh.geometry.index,arr=index.array;
 let cursor=0,first=Infinity,last=0,copied=0;
 for(const e of entries){
  if(e.masked){e.compactStart=-1;continue;}
  if(e.compactStart!==cursor){
   arr.set(original.subarray(e.indexStart,e.indexStart+e.indexCount),cursor);
   first=Math.min(first,cursor);last=cursor+e.indexCount;copied+=e.indexCount;
  }
  e.compactStart=cursor;cursor+=e.indexCount;
 }
 mesh.geometry.setDrawRange(0,cursor);mesh.visible=cursor>0;sector.count=cursor;
 // BufferAttribute consumes ranges in element units, not bytes. Three's
 // WebGLAttributes merges pending ranges before uploading; don't clear
 // them here, because several compactions may precede the next render.
 // Initial bufferData still allocates the complete fixed buffer, as before.
 let upload=0;
 if(first!==Infinity){
  if(typeof index.addUpdateRange==='function'){index.addUpdateRange(first,last-first);upload=(last-first)*arr.BYTES_PER_ELEMENT;}
  else upload=arr.byteLength;
  index.needsUpdate=true;
 }
 return {legacyBytes:arr.byteLength,rangeBytes:upload,copiedElements:copied};
}
