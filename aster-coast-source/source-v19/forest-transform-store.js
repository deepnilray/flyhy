// Exact forest transform residency: retain the original double-precision
// geographic tree record and just one Float32 aligned height per tree.
// Selected instance buffers already exist. Cache three exact yaw-basis
// Float32 components, then reconstruct the original matrix and colour
// with scalar writes into those buffers only when a holder's selected
// indices or alignment version changes. No per-cluster matrix/color
// allocations on the default path, no geometry/LOD/density policy change.
export function createForestTransformStore(T,{lazy=true}={}){
 const p=new T.Vector3(),q=new T.Quaternion(),s=new T.Vector3(),m=new T.Matrix4(),axis=new T.Vector3(0,1,0),resident=new Map();
 let trees=0,heightBytes=0,basisBytes=0,residentBytes=0,materializations=0,directRows=0,directUpdates=0;
 function heightsFor(rows){
  const heights=new Float32Array(rows.length);for(let i=0;i<rows.length;i++)heights[i]=rows[i].y-.10;
  trees+=rows.length;heightBytes+=heights.byteLength;return heights;
 }
 function compose(t,y){p.set(t.x,y,t.z);q.setFromAxisAngle(axis,t.a);s.set(t.w,t.h,t.w);m.compose(p,q,s);}
 function basisFor(rows){if(!lazy)return null;const basis=new Float32Array(rows.length*3);for(let i=0;i<rows.length;i++){const t=rows[i];compose(t,t.y-.10);basis[i*3]=m.elements[0];basis[i*3+1]=m.elements[2];basis[i*3+2]=m.elements[8];}basisBytes+=basis.byteLength;return basis;}
 // Eager reference path retained only for A/B. Original per-tree matrix
 // and color Float32 values are identical, with distinct cluster ownership.
 function ensure(c){
  if(c.matrices)return;
  const count=c.trees.length,matrices=new Float32Array(count*16),colors=new Float32Array(count*3);
  for(let i=0;i<count;i++){const t=c.trees[i];compose(t,c.heights[i]);matrices.set(m.elements,i*16);colors[i*3]=t.shade;colors[i*3+1]=t.shade;colors[i*3+2]=t.shade*.95;}
  c.matrices=matrices;c.colors=colors;const n=matrices.byteLength+colors.byteLength;resident.set(c,n);residentBytes+=n;materializations++;
 }
 function writeSelection(c,ids,matrices,colors){
  if(!lazy){
   ensure(c);for(let j=0;j<ids.length;j++){const i=ids[j];matrices.set(c.matrices.subarray(i*16,i*16+16),j*16);colors.set(c.colors.subarray(i*3,i*3+3),j*3);}
   return;
  }
  for(let j=0;j<ids.length;j++){
   const i=ids[j],t=c.trees[i],k=i*3,o=j*16,b=c.basis,diag=b[k];
   // Y-axis rotation and equal X/Z scale: the original full matrix is
   // exactly these three stored Float32 components, the original height,
   // translation and constants. Preserve both signed sine entries.
   matrices[o]=diag;matrices[o+1]=0;matrices[o+2]=b[k+1];matrices[o+3]=0;
   matrices[o+4]=0;matrices[o+5]=t.h;matrices[o+6]=0;matrices[o+7]=0;
   matrices[o+8]=b[k+2];matrices[o+9]=0;matrices[o+10]=diag;matrices[o+11]=0;
   matrices[o+12]=t.x;matrices[o+13]=c.heights[i];matrices[o+14]=t.z;matrices[o+15]=1;
   const z=j*3;colors[z]=t.shade;colors[z+1]=t.shade;colors[z+2]=t.shade*.95;
  }
  directRows+=ids.length;directUpdates++;
 }
 function info(){const legacy=trees*76,total=heightBytes+basisBytes+residentBytes;return {lazy,trees,heightBytes,basisBytes,residentClusters:resident.size,residentMatrixColorBytes:residentBytes,legacyMatrixColorBytes:legacy,retainedBytes:total,savedVsLegacyBytes:legacy-total,materializations,directRows,directUpdates};}
 function dispose(){for(const c of resident.keys()){c.matrices=null;c.colors=null;}resident.clear();residentBytes=0;}
 return {lazy,heightsFor,basisFor,ensure,writeSelection,info,dispose};
}
