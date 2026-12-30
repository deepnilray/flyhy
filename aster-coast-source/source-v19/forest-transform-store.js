// Exact forest cluster transform residency. Geographic tree parameters stay
// in their original double precision records. Only aligned translation Y
// is retained as one Float32/tree outside resident render clusters. Matrix
// and colour arrays are regenerated from the same Three.js operations and
// can be released while the cluster has no planned draw. No LOD, geometry,
// density, species, colour, or terrain-alignment policy is changed.
export function createForestTransformStore(T,{lazy=true,spareBytes=256*1024}={}){
 const p=new T.Vector3(),q=new T.Quaternion(),s=new T.Vector3(),m=new T.Matrix4(),axis=new T.Vector3(0,1,0),resident=new Map();
 let trees=0,heightBytes=0,residentBytes=0,materializations=0,evictions=0,inactiveBytes=0;
 function heightsFor(rows){
  const heights=new Float32Array(rows.length);
  for(let i=0;i<rows.length;i++)heights[i]=rows[i].y-.10;
  trees+=rows.length;heightBytes+=heights.byteLength;return heights;
 }
 function ensure(c){
  if(c.matrices){if(lazy){const n=resident.get(c);resident.delete(c);resident.set(c,n);}return;}
  const count=c.trees.length,matrices=new Float32Array(count*16),colors=new Float32Array(count*3);
  for(let i=0;i<count;i++){
   const t=c.trees[i];p.set(t.x,c.heights[i],t.z);q.setFromAxisAngle(axis,t.a);s.set(t.w,t.h,t.w);m.compose(p,q,s);
   matrices.set(m.elements,i*16);colors.set([t.shade,t.shade,t.shade*.95],i*3);
  }
  c.matrices=matrices;c.colors=colors;const n=matrices.byteLength+colors.byteLength;resident.set(c,n);residentBytes+=n;materializations++;
 }
 function trim(){
  if(!lazy)return;
  let inactive=0;for(const [c,n] of resident)if(!c.plans.length)inactive+=n;
  if(inactive>spareBytes)for(const [c,n] of resident){
   if(c.plans.length)continue;
   resident.delete(c);c.matrices=null;c.colors=null;residentBytes-=n;inactive-=n;evictions++;
   if(inactive<=spareBytes)break;
  }
  inactiveBytes=inactive;
 }
 function info(){const legacy=trees*76,total=heightBytes+residentBytes;return {lazy,trees,heightBytes,residentClusters:resident.size,residentMatrixColorBytes:residentBytes,inactiveBytes,spareBytes,legacyMatrixColorBytes:legacy,retainedBytes:total,savedVsLegacyBytes:legacy-total,materializations,evictions};}
 function dispose(){for(const c of resident.keys()){c.matrices=null;c.colors=null;}resident.clear();residentBytes=inactiveBytes=0;}
 return {lazy,heightsFor,ensure,trim,info,dispose};
}
