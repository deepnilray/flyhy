import {defaultAirportGuard,clipOutsideAirportGuard,appendGuardFragments} from './shore-airport-guard-clip.js';
import{N50_SHORE}from './n50-shore.js';
// Exact-positive mapped dry-land query; false means no positive evidence in correction band,
// not proof of water outside that band. Built lazily; 60m cell index avoids scanning polygons.
export function makeN50ShoreQuery({theta=.223133453}={}){
 const c=Math.cos(theta),s=Math.sin(theta),oE=N50_SHORE.originE,oN=N50_SHORE.originN,cell=60,index=new Map();
 for(const sector of N50_SHORE.sectors)for(const p of sector){let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;for(let i=0;i<p[0].length;i+=2){const x=p[0][i]+oE,y=p[0][i+1]+oN;minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y)}
  for(let i=Math.floor(minX/cell);i<=Math.floor(maxX/cell);i++)for(let j=Math.floor(minY/cell);j<=Math.floor(maxY/cell);j++){const k=i+','+j;if(!index.has(k))index.set(k,[]);index.get(k).push(p);}}
 const inside=(r,x,y)=>{let hit=false;for(let i=0,j=r.length-2;i<r.length;j=i,i+=2){const xi=r[i],yi=r[i+1],xj=r[j],yj=r[j+1];if((yi>y)!==(yj>y)&&x<(xj-xi)*(y-yi)/(yj-yi)+xi)hit=!hit}return hit};
 const isExactLand=(x,z)=>{const e=c*x-s*z,n=-s*x-c*z,b=index.get(Math.floor((e+oE)/cell)+','+Math.floor((n+oN)/cell));return !!b&&b.some(p=>inside(p[0],e,n)&&!p.slice(1).some(r=>inside(r,e,n)))};
 return {isExactLand,shoreGroundHeight:(x,z,height)=>isExactLand(x,z)?Math.max(.18,height(x,z)):height(x,z)};
}
// Conservative low-elevation visual shoreline repair only, not new relief or bathymetry.
// Actual mapped dry-land polygon shape; terrain remains visible above this subtle land floor.
// Use same terrain material with supplied color/aux attrs, shared no new textures/pass.
export function makeN50Shore(T,material,{height,color,theta=.223133453,landFloor=.18,maxFloor=.85,batchSize=1920,airportGuard=defaultAirportGuard}={}){
 if(typeof height!=='function')throw Error('Shore correction requires terrain height sampler');
 const root=new T.Group();root.name='Kartverket actual dry coastal ground';const c=Math.cos(theta),s=Math.sin(theta),chunks=[];
 let triangles=0,vertices=0,bad=0,polygons=0,omitted=0;
 const clipGuard=airportGuard===defaultAirportGuard&&new URLSearchParams(globalThis.location?.search||'').get('shoreGuardClip')==='on',guardStats={enabled:clipGuard,faces:0,recoveredArea:0,removedInsideArea:0,addedTriangles:0,removedTriangles:0,addedVertices:0,affectedSectors:0};
 const merged=new Map();for(const src of N50_SHORE.sectors){let a=Infinity,b=Infinity,d=-Infinity,e=-Infinity;for(const p of src){const r=p[0];for(let i=0;i<r.length;i+=2){a=Math.min(a,r[i]);b=Math.min(b,r[i+1]);d=Math.max(d,r[i]);e=Math.max(e,r[i+1])}}const k=Math.floor(((a+d)*.5+N50_SHORE.originE)/batchSize)+','+Math.floor(((b+e)*.5+N50_SHORE.originN)/batchSize);if(!merged.has(k))merged.set(k,[]);merged.get(k).push(...src)}
 for(const sector of merged.values()){const p=[],uv=[],co=[],aux=[],ix=[],repairs=[];
  for(const poly of sector){const rings=poly.map(flat=>{const ring=[];for(let i=0;i<flat.length;i+=2)ring.push(new T.Vector2(flat[i],flat[i+1]));return ring});
   const face=T.ShapeUtils.triangulateShape(rings[0],rings.slice(1)),flat=rings.flat();if(!face.length){bad++;continue;}
   const pts=flat.map(v=>{const x=c*v.x-s*v.y,z=-s*v.x-c*v.y,h=height(x,z);return{x,z,h,y:Math.max(landFloor,Math.min(maxFloor,h+.045))}});
   if(pts.every(v=>v.h>8)){omitted++;continue;} // irrelevant upper slopes aren't visible
   const base=p.length/3;for(const v of pts){p.push(v.x,v.y,v.z);uv.push(v.x/48,v.z/48);const a=color?color(v.x,v.z,Math.max(2.5,v.y),0):[.18,.24,.12];co.push(...a);aux.push(0,0,0);}
   let used=0;for(let f of face){let [a,b,d]=f,pa=pts[a],pb=pts[b],pd=pts[d];
    const oldSkip=[pa,pb,pd].some(v=>airportGuard(v.x,v.z));
    if(oldSkip&&!clipGuard)continue;
    let up=(pb.z-pa.z)*(pd.x-pa.x)-(pb.x-pa.x)*(pd.z-pa.z);if(Math.abs(up)<1e-7)continue;if(up<0)[b,d]=[d,b];
    const ids=[base+a,base+b,base+d],cut=clipGuard?clipOutsideAirportGuard([pts[a],pts[b],pts[d]]):null;
    if(cut){
     const oldIndex=oldSkip?null:ix.length;if(!oldSkip){ix.push(...ids);triangles++;}
     if(cut.polygons.length||oldIndex!==null)repairs.push({indices:ids,oldIndex,polygons:cut.polygons});
     guardStats.faces++;if(oldSkip)guardStats.recoveredArea+=cut.outsideArea;else guardStats.removedInsideArea+=cut.insideArea;
     if(cut.polygons.length)used++;continue;
    }
    if(oldSkip)continue;ix.push(...ids);used++;triangles++;
   }
   if(used)polygons++;vertices+=pts.length;
  }
  if(!ix.length&&!repairs.length)continue;
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setAttribute('color',new T.Float32BufferAttribute(co,3));g.setAttribute('terrainAuxData',new T.Float32BufferAttribute(aux,3));g.setIndex(ix);g.computeVertexNormals();if(repairs.length){const q=appendGuardFragments(T,g,ix,repairs);triangles+=q.addedTriangles-q.removedTriangles;vertices+=q.addedVertices;guardStats.addedTriangles+=q.addedTriangles;guardStats.removedTriangles+=q.removedTriangles;guardStats.addedVertices+=q.addedVertices;guardStats.affectedSectors++;}g.computeBoundingSphere();const m=new T.Mesh(g,material);m.frustumCulled=true;m.name='Actual dry land edge sector';root.add(m);chunks.push(m);
 }
 root.userData.stats={triangles,vertices,polygons,omitted,bad,chunks:chunks.length,minFloor:landFloor,maxFloor,...(clipGuard?{guardClip:guardStats}:{})};
 root.userData.update=(camera,range=15000)=>{const pos=camera.position||camera;let visible=0;for(const m of chunks){const b=m.geometry.boundingSphere;m.visible=Math.max(0,pos.distanceTo(b.center)-b.radius)<range;if(m.visible)visible++;}root.userData.visibleChunks=visible;};return root;
}
