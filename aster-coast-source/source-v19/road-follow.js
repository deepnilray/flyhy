// Ordinary road/paint quads only; the OSM source coordinates, collision DEM,
// buildings, bridge decks, piers, and authored aprons are never modified.
import * as T from './vendor/three.module.min.js';
const CHUNK=1450,key=(x,z)=>Math.floor(x/CHUNK)+','+Math.floor(z/CHUNK);
// Record only contiguous 4-vertex quads and their existing clearance.
// Group by territory for O(changed terrain tile), not per-frame full road traversal.
export function makeRoadFollowers(geometry,records){
 if(!records.length)return null;
 const p=geometry.attributes.position.array,groups=new Map();
 for(let i=0;i<records.length;i+=2){
  const start=records[i],offset=records[i+1],keys=[];
  for(let j=0;j<4;j++){const a=(start+j)*3,k=key(p[a],p[a+2]);if(!keys.includes(k))keys.push(k);}
  keys.sort();const label=keys.join('|')+'|'+offset;
  let g=groups.get(label);if(!g){g={keys,offset,starts:[],stamps:null,shore:null};groups.set(label,g);}g.starts.push(start);
 }
 return [...groups.values()].map(g=>({...g,starts:Uint32Array.from(g.starts)}));
}
const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),d=new T.Vector3(),ab=new T.Vector3(),ac=new T.Vector3(),ad=new T.Vector3(),n1=new T.Vector3(),n2=new T.Vector3(),ns=new T.Vector3();
function normals(pos,norm,start){
 a.fromBufferAttribute(pos,start);b.fromBufferAttribute(pos,start+1);c.fromBufferAttribute(pos,start+2);d.fromBufferAttribute(pos,start+3);
 ab.subVectors(b,a);ac.subVectors(c,a);ad.subVectors(d,a);
 n1.crossVectors(ab,ac);n2.crossVectors(ac,ad);ns.addVectors(n1,n2).normalize();
 norm.setXYZ(start,ns.x,ns.y,ns.z);norm.setXYZ(start+2,ns.x,ns.y,ns.z);
 n1.normalize();n2.normalize();norm.setXYZ(start+1,n1.x,n1.y,n1.z);norm.setXYZ(start+3,n2.x,n2.y,n2.z);
}
function stamp(terrain,k){
 const mesh=terrain.map.get(k)?.mesh||terrain.baseTiles.get(k)?.mesh;
 const [cx,cz]=k.split(',').map(Number);
 return [mesh,mesh?.geometry.attributes.position.version??-1,terrain.safety?.stamp(cx*CHUNK+.5,cz*CHUNK+.5)??0];
}
export function syncRoadFollowers(mesh,terrain,{shoreFloor=()=>-Infinity,stats={},stampCache=new Map()}={}){
 if(!mesh?.userData.roadFollowers||!terrain?.baseReady)return stats;
 const g=mesh.geometry,pos=g.attributes.position,norm=g.attributes.normal,p=pos.array;
 let first=Infinity,last=-1;
 for(const group of mesh.userData.roadFollowers){
  let changedStamp=!group.stamps;const stamps=[];
  for(let i=0;i<group.keys.length;i++){const k=group.keys[i];let next=stampCache.get(k);if(!next){next=stamp(terrain,k);stampCache.set(k,next);}stamps.push(next);
   const old=group.stamps?.[i];if(!old||next[0]!==old[0]||next[1]!==old[1]||next[2]!==old[2])changedStamp=true;
  }
  if(!changedStamp)continue;
  group.stamps=stamps;
  const firstShore=!group.shore;if(firstShore)group.shore=new Uint8Array(group.starts.length);stats.changedGroups=(stats.changedGroups||0)+1;
  for(let k=0;k<group.starts.length;k++){
   const start=group.starts[k];let changed=false;
   for(let j=0;j<4;j++){
    const i=start+j,o=i*3,x=p[o],z=p[o+2],raw=terrain.visualHeight(x,z);
    if(firstShore&&Number.isFinite(shoreFloor(x,z)))group.shore[k]|=1<<j;
    const surface=Math.max(raw,group.shore[k]&(1<<j)?.18:-Infinity);
    stats.sampled=(stats.sampled||0)+1;
    if(!Number.isFinite(surface)){stats.unsupported=(stats.unsupported||0)+1;continue;}
    const y=Math.fround(surface+group.offset);
    if(p[o+1]===y)continue;p[o+1]=y;changed=true;
    a.set(x,y,z);if(g.boundingSphere)g.boundingSphere.radius=Math.max(g.boundingSphere.radius,a.distanceTo(g.boundingSphere.center));if(g.boundingBox)g.boundingBox.expandByPoint(a);
   }
   if(changed){normals(pos,norm,start);first=Math.min(first,start);last=Math.max(last,start+4);stats.changedQuads=(stats.changedQuads||0)+1;}
  }
 }
 if(last>=0){
  pos.addUpdateRange(first*3,(last-first)*3);norm.addUpdateRange(first*3,(last-first)*3);
  pos.needsUpdate=norm.needsUpdate=true;
  stats.uploadScalars=(stats.uploadScalars||0)+(last-first)*3*2;
 }
 return stats;
}
