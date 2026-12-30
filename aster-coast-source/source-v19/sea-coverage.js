// Conservative intersection of the actual perspective view frustum with the sea plane.
// The existing opaque marine mesh remains two triangles; only its world extent grows.
// In WebGL NDC the near/far clip corners are z=-1/+1. Camera is unparented in Visual.
export function createSeaCoverage(T,baseHalf=45000){
 const corners=Array.from({length:8},()=>new T.Vector3());
 const edges=[];
 for(let i=0;i<8;i++)for(const bit of [1,2,4])if((i&bit)===0)edges.push([i,i|bit]);
 return function requiredHalf(camera,cx,cz){
  let extent=baseHalf;
   for(let i=0;i<8;i++){
   const v=corners[i].set(i&1?1:-1,i&2?1:-1,i&4?1:-1)
    .applyMatrix4(camera.projectionMatrixInverse).applyQuaternion(camera.quaternion).add(camera.position);
   if(!Number.isFinite(v.x)||!Number.isFinite(v.y)||!Number.isFinite(v.z)){
    const tan=Math.tan(camera.fov*Math.PI/360)/Math.max(.01,camera.zoom||1);
    return Math.max(baseHalf,Math.ceil((camera.far*Math.hypot(1,tan,tan*camera.aspect)+Math.hypot(camera.position.x-cx,camera.position.z-cz)+2)/1000)*1000);
   }
   if(Math.abs(v.y)<1e-7)extent=Math.max(extent,Math.abs(v.x-cx),Math.abs(v.z-cz));
  }
  for(const [i,j] of edges){
   const a=corners[i],b=corners[j];
   if((a.y<0&&b.y>0)||(a.y>0&&b.y<0)){
    const t=a.y/(a.y-b.y);
    extent=Math.max(extent,Math.abs(a.x+(b.x-a.x)*t-cx),Math.abs(a.z+(b.z-a.z)*t-cz));
   }
  }
  // Quantize upwards, with a tiny geometric guard, avoiding transform churn.
  // Preserve the exact original size when the visible polygon already fits.
  return extent>baseHalf?Math.ceil((extent+2)/1000)*1000:baseHalf;
 };
}
