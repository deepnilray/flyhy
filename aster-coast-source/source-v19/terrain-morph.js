// 257 columns can address vertex 65,790 in the last interior row.
export function morphIndices(n,ids){
 return n*n+n-2>65535?Uint32Array.from(ids):Uint16Array.from(ids);
}
// Interpolate the same triangles as terrainGridTopology. Fine cells on
// tile boundaries belong to seam reconciliation and never enter ids.
export function captureSurface(fine,reference,ids){
 const n=fine.userData.terrain.n,m=reference.userData.terrain.n;
 const result=[];
 for(const key of ['normal','color']){
  const attr=fine.geometry.attributes[key],source=reference.geometry.attributes[key];
  if(!attr||!source)continue;
  const data=attr.array,base=source.array;
  const original=new data.constructor(ids.length*3),coarse=new data.constructor(ids.length*3);
  for(let k=0;k<ids.length;k++){
   const id=ids[k],x=(id%(n+1))*m/n,z=Math.floor(id/(n+1))*m/n;
   const i=Math.floor(x),j=Math.floor(z),u=x-i,v=z-j;
   const a=3*(j*(m+1)+i),b=a+3*(m+1);
   for(let c=0;c<3;c++){
    original[3*k+c]=data[3*id+c];
    coarse[3*k+c]=Math.round(u+v<=1
     ?base[a+c]*(1-u-v)+base[a+3+c]*u+base[b+c]*v
     :base[b+3+c]*(u+v-1)+base[a+3+c]*(1-v)+base[b+c]*(1-u));
   }
  }
  result.push({attr,original,coarse});
 }
 return result;
}
export function blendSurface(morph,fineWeight){
 for(const {attr,original,coarse} of morph.surface){
  const dst=attr.array;
  for(let k=0;k<morph.ids.length;k++){
   const j=3*morph.ids[k];
   for(let c=0;c<3;c++){
    const i=k*3+c;
    dst[j+c]=Math.round(coarse[i]+(original[i]-coarse[i])*fineWeight);
   }
  }
  attr.needsUpdate=true;
 }
}
