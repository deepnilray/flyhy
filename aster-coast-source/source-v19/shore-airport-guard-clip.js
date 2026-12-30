// Exact positive-area partition of one projected terrain triangle outside
// a rectangular airport guard. New vertices retain barycentric weights for
// all original attributes. Unintersecting faces return null (byte-exact fast path).
export const HELLE_GUARD_RECT=Object.freeze({minX:-43,maxX:43,minZ:-490,maxZ:490});
export const defaultAirportGuard=(x,z)=>Math.abs(x)<43&&Math.abs(z)<490;
const lerp=(a,b,t)=>a+(b-a)*t;
function clean(p){
 const out=[];for(const v of p){const a=out.at(-1);if(!a||Math.abs(a.x-v.x)>1e-9||Math.abs(a.z-v.z)>1e-9)out.push(v);}
 if(out.length>1&&Math.abs(out[0].x-out.at(-1).x)<=1e-9&&Math.abs(out[0].z-out.at(-1).z)<=1e-9)out.pop();
 return out;
}
function cut(p,axis,bound,sign){const out=[];for(let i=0;i<p.length;i++){const a=p[i],b=p[(i+1)%p.length],da=(a[axis]-bound)*sign,db=(b[axis]-bound)*sign,ain=da>=0,bin=db>=0;
 if(ain)out.push(a);if(ain!==bin){const t=da/(da-db),v={x:lerp(a.x,b.x,t),z:lerp(a.z,b.z,t),weights:a.weights.map((w,j)=>lerp(w,b.weights[j],t))};v[axis]=bound;out.push(v);}
 }return clean(out);}
export function planarArea(p){let sum=0;for(let i=0;i<p.length;i++){const a=p[i],b=p[(i+1)%p.length];sum+=a.x*b.z-a.z*b.x;}return Math.abs(sum)*.5;}
export function clipOutsideAirportGuard(triangle,rect=HELLE_GUARD_RECT){
 if(triangle.length!==3)throw Error('Expected triangle');
 const {minX,maxX,minZ,maxZ}=rect,loX=Math.min(...triangle.map(v=>v.x)),hiX=Math.max(...triangle.map(v=>v.x)),loZ=Math.min(...triangle.map(v=>v.z)),hiZ=Math.max(...triangle.map(v=>v.z));
 if(hiX<=minX||loX>=maxX||hiZ<=minZ||loZ>=maxZ)return null;
 const t=triangle.map((v,i)=>({x:v.x,z:v.z,weights:[Number(i===0),Number(i===1),Number(i===2)]}));
 const mid=cut(cut(t,'x',minX,1),'x',maxX,-1),inside=cut(cut(mid,'z',minZ,1),'z',maxZ,-1),insideArea=planarArea(inside);
 if(insideArea<=1e-8)return null;
 const polygons=[cut(t,'x',minX,-1),cut(t,'x',maxX,1),cut(mid,'z',minZ,-1),cut(mid,'z',maxZ,1)].filter(p=>p.length>=3&&planarArea(p)>1e-8);
 return {polygons,insideArea,outsideArea:polygons.reduce((sum,p)=>sum+planarArea(p),0)};
}

// Append only newly clipped fragments; preserve the old mesh's already
// computed normals and all old attribute bytes. Previously retained crossing
// faces were included in the old normal calculation before their index removal.
export function appendGuardFragments(T,geometry,oldIndices,repairs){
 const remove=new Set(repairs.filter(r=>r.oldIndex!==null).map(r=>r.oldIndex)),names=['position','uv','color','terrainAuxData','normal'],original=Object.fromEntries(names.map(k=>[k,geometry.attributes[k]]));
 const extraVertices=repairs.reduce((n,r)=>n+r.polygons.reduce((m,p)=>m+p.length,0),0),count=original.position.count,arrays={};
 for(const k of names){const a=original[k];arrays[k]=new a.array.constructor(a.array.length+extraVertices*a.itemSize);arrays[k].set(a.array);}
 const index=[];for(let i=0;i<oldIndices.length;i+=3)if(!remove.has(i))index.push(oldIndices[i],oldIndices[i+1],oldIndices[i+2]);let cursor=count,addedTriangles=0;
 const p0=new T.Vector3(),p1=new T.Vector3(),p2=new T.Vector3(),u=new T.Vector3(),v=new T.Vector3(),normal=new T.Vector3();
 for(const r of repairs){const ids=r.indices;p0.fromBufferAttribute(original.position,ids[0]);p1.fromBufferAttribute(original.position,ids[1]);p2.fromBufferAttribute(original.position,ids[2]);normal.crossVectors(u.subVectors(p1,p0),v.subVectors(p2,p0)).normalize();
  const fallback=normal.toArray(),normalSources=ids.map(id=>{const a=original.normal.array,o=id*3,n=[a[o],a[o+1],a[o+2]];return Math.hypot(...n)>1e-8?n:fallback;});
  for(const poly of r.polygons){const start=cursor;for(const point of poly){const weights=point.weights;
    for(const k of names){const a=original[k],target=arrays[k],o=cursor*a.itemSize;for(let j=0;j<a.itemSize;j++){let n=0;for(let i=0;i<3;i++)n+=weights[i]*(k==='normal'?normalSources[i][j]:a.array[ids[i]*a.itemSize+j]);target[o+j]=n;}}
    arrays.position[cursor*3]=point.x;arrays.position[cursor*3+2]=point.z;cursor++;
   }
   for(let i=1;i+1<poly.length;i++){const a=poly[0],b=poly[i],d=poly[i+1],up=(b.z-a.z)*(d.x-a.x)-(b.x-a.x)*(d.z-a.z);if(Math.abs(up)<1e-7)continue;if(up>0)index.push(start,start+i,start+i+1);else index.push(start,start+i+1,start+i);addedTriangles++;}
  }
 }
 for(const k of names){const a=original[k];geometry.setAttribute(k,new T.BufferAttribute(arrays[k],a.itemSize,a.normalized));}geometry.setIndex(index);
 return {addedTriangles,removedTriangles:remove.size,addedVertices:extraVertices};
}
