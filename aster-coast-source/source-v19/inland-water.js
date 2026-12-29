import {N50_LAKES} from './n50-lakes.js';
// Mesh only lakes with an actual N50 surface altitude. Depth/bathymetry is unknown.
// Caller supplies water ShaderMaterial. Set glint and depth logic for the per-vertex lake height
// (world y), not sea level 0. Geometry has a +0.08m visual bias to avoid coplanar terrain.
export function makeInlandWater(T,material,{theta=.223133453,cell=1800,minArea=100}={}){
 const root=new T.Group();root.name='Kartverket N50 inland lakes';const c=Math.cos(theta),s=Math.sin(theta),batches=new Map();
 let known=0,unknown=0,polys=0,triangles=0,skipped=0;
 for(const lake of N50_LAKES.lakes){if(lake.area<minArea)continue;if(!Number.isFinite(lake.h)){unknown++;continue;}known++;
  const [a,b,d,e]=lake.bounds,key=Math.floor((a+d)*.5/cell)+','+Math.floor((b+e)*.5/cell);
  if(!batches.has(key))batches.set(key,{p:[],n:[],ix:[],h:[]});const dst=batches.get(key);
  for(const p of lake.polygons){
   const rings=p.map(flat=>{const ring=[];for(let i=0;i<flat.length;i+=2)ring.push(new T.Vector2(flat[i],flat[i+1]));return ring});
   if(rings[0].length<3){skipped++;continue;}
   const faces=T.ShapeUtils.triangulateShape(rings[0],rings.slice(1)),verts=rings.flat(),base=dst.p.length/3;
   if(!faces.length){skipped++;continue;}
   for(const v of verts){const x=c*v.x-s*v.y,z=-s*v.x-c*v.y;dst.p.push(x,lake.h+.08,z);dst.n.push(0,1,0);dst.h.push(lake.h);}
   for(const f of faces){let i=base+f[0],j=base+f[1],k=base+f[2],a=3*i,b=3*j,d=3*k;
    const uy=(dst.p[b+2]-dst.p[a+2])*(dst.p[d]-dst.p[a])-(dst.p[b]-dst.p[a])*(dst.p[d+2]-dst.p[a+2]);if(Math.abs(uy)<1e-7)continue;if(uy<0)[j,k]=[k,j];dst.ix.push(i,j,k);triangles++;
   }polys++;
  }
 }
 const chunks=[];for(const d of batches.values()){if(!d.ix.length)continue;const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(d.p,3));geo.setAttribute('normal',new T.Float32BufferAttribute(d.n,3));geo.setAttribute('lakeHeight',new T.Float32BufferAttribute(d.h,1));geo.setIndex(d.ix);geo.computeBoundingSphere();const m=new T.Mesh(geo,material);m.name='N50 lake sector';m.frustumCulled=true;root.add(m);chunks.push(m);}
 root.userData.stats={known,unknown,polys,triangles,skipped,chunks:chunks.length};
 // Configurable range gates are optional; geometry itself still has real frustum bounds.
 // Far lake silhouette should remain present even when detailed shader fades; don't hide by low tier distance.
 root.userData.update=(camera,range=Infinity)=>{const pos=camera.position||camera;let count=0;for(const m of chunks){const b=m.geometry.boundingSphere;m.visible=pos.distanceTo(b.center)-b.radius<range;if(m.visible)count++;}root.userData.visibleChunks=count;};
 return root;
}
