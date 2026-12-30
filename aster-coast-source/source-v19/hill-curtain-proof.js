// Conservative current-camera terrain occlusion proof. No GPU historical
// query results, synthetic solid bounding boxes, or approximate horizon.
// A continuous, verified opaque heightfield strip must be strictly beneath
// every candidate ray at its near edge and strictly above every ray at its
// far edge. The intermediate value theorem then guarantees an opaque surface
// crossing before the candidate. Ambiguous coverage fails open.
export function projectSlopeBounds(points,eye,forward){
 const side=[forward[1],-forward[0]];let minU=Infinity,maxU=-Infinity,minV=Infinity,maxV=-Infinity,minD=Infinity,maxD=-Infinity;
 for(let i=0;i<points.length;i+=3){const x=points[i]-eye[0],y=points[i+1]-eye[1],z=points[i+2]-eye[2],d=x*forward[0]+z*forward[1];if(!(d>2))return null;const u=(x*side[0]+z*side[1])/d,v=y/d;minU=Math.min(minU,u);maxU=Math.max(maxU,u);minV=Math.min(minV,v);maxV=Math.max(maxV,v);minD=Math.min(minD,d);maxD=Math.max(maxD,d);}
 return {minU,maxU,minV,maxV,minD,maxD};
}
export function curtainCovers(candidate,near,far,{angularMargin=.003,metreMargin=8}={}){
 if(!candidate||!near||!far)return false;
 const d=metreMargin,a=angularMargin;
 // Both independent strip edges span the entire candidate azimuth, with
 // disjoint safe depths. The whole candidate box has strictly later depth.
 for(const line of [near,far])if(!(line.minU<candidate.minU-a&&line.maxU>candidate.maxU+a))return false;
 return near.maxD+d<far.minD&&far.maxD+d<candidate.minD&&near.maxV<candidate.minV-a&&far.minV>candidate.maxV+a;
}
// Real regular-grid vertex strips of an unmodified measured tile. Caller
// must prove both strips belong to the SAME fully dry opaque continuous tile.
export function tileStrips(positions,vertexStart,n){
 const out=[],stride=n+1,rows=[...new Set([0,Math.floor(n/4),Math.floor(n/2),Math.floor(3*n/4),n])];
 for(let axis=0;axis<2;axis++){let set=[];for(const row of rows){const a=new Float32Array(stride*3);for(let i=0;i<stride;i++){const at=(vertexStart+(axis===0?row*stride+i:i*stride+row))*3;a.set(positions.subarray(at,at+3),i*3);}set.push(a);}out.push(set);}
 return out;
}
export function boxPoints(box){const p=[];for(const x of [box.min.x,box.max.x])for(const y of [box.min.y,box.max.y])for(const z of [box.min.z,box.max.z])p.push(x,y,z);return p;}

// Main-pass ONLY whole-sector proof. No index-buffer swaps, no extra GPU
// allocations, no culling of detailed terrain or other scene objects. Each
// current camera is freshly evaluated, with all uncertain geometry retained.
import * as T from './vendor/three.module.min.js';
import {AIRFIELD,LEKNES} from './world.js';
export function createHillCurtainCuller(terrain){
 const cached=new WeakMap(),sectorBounds=new WeakMap(),cameraPosition=new T.Vector3(),direction=new T.Vector3(),frustum=new T.Frustum(),vp=new T.Matrix4(),identity=new T.Matrix4();
 let stats={active:false,rejectedSectors:0,trianglesRejected:0,curtains:0,unknownTiles:0,cpuMs:0};
 function run(camera,draw,enabled=true){
  const start=performance.now();stats={active:false,rejectedSectors:0,trianglesRejected:0,curtains:0,unknownTiles:0,cpuMs:0};
  if(!enabled||!terrain?.baseReady||typeof terrain.hillOpacity!=='function'||terrain.mat.userData.emergencyTerrain)return draw();
  camera.updateMatrixWorld();camera.getWorldPosition(cameraPosition);camera.getWorldDirection(direction);const length=Math.hypot(direction.x,direction.z);if(length<.20)return draw();
  const eye=cameraPosition.toArray(),forward=[direction.x/length,direction.z/length],curtains=[],visible=[],used=new Set();
  frustum.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));stats.active=true;let classified=0;
  for(const sector of terrain.baseSectors){const mesh=sector.mesh,geo=mesh.geometry;
   if(!mesh.visible||mesh.castShadow||!mesh.frustumCulled||mesh.material!==terrain.mat||!mesh.matrixWorld.equals(identity)||!frustum.intersectsObject(mesh))continue;
   visible.push(sector);
   for(const e of sector.entries){if(e.masked)continue;const x=e.cx*1450,z=e.cz*1450,cx=x+725,cz=z+725;
    if(Math.hypot(cx-eye[0],cz-eye[2])>4500||[AIRFIELD,LEKNES].some(a=>Math.hypot(cx-a.x,cz-a.z)<=2500))continue;
    let r=cached.get(e),version=geo.attributes.position.version;
    if(r?.version!==version){r=null;}
    if(!r){if(classified>=1){stats.unknownTiles++;continue;}classified++;
     // A fully tested packed-mask rectangle (including padded cells) is
     // required; source terrain runway discard rectangles are excluded above.
     const allowed=terrain.hillOpacity(x,z,x+1450,z+1450);
     r={version,strips:allowed?tileStrips(geo.attributes.position.array,e.vertexStart,e.geometryLevel):null};cached.set(e,r);
    }
    if(!r.strips)continue;
    for(const ss of r.strips){const p=ss.map(a=>projectSlopeBounds(a,eye,forward));for(const near of p)for(const far of p)if(near&&far&&near.maxD+8<far.minD){curtains.push([near,far]);used.add(sector);}}
   }
  }
  stats.curtains=curtains.length;const restore=[];
  try{for(const sector of visible){if(used.has(sector))continue;const g=sector.mesh.geometry;let record=sectorBounds.get(sector),version=g.attributes.position.version;
    if(record?.version!==version){g.computeBoundingBox();record={version,points:boxPoints(g.boundingBox)};sectorBounds.set(sector,record);}
    const candidate=projectSlopeBounds(record.points,eye,forward);
    if(candidate&&curtains.some(([near,far])=>curtainCovers(candidate,near,far))){restore.push(sector.mesh);sector.mesh.visible=false;stats.rejectedSectors++;stats.trianglesRejected+=sector.count/3;}
   }
   stats.cpuMs=performance.now()-start;return draw();
  }finally{for(const mesh of restore)mesh.visible=true;}
 }
 return {run,info:()=>({...stats})};
}
