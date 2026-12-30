// Exact extra frustum rejection of fixed coarse world-space terrain sectors.
// Three's bounding sphere can intersect the frustum even if the complete
// geometry AABB does not. Reject only that strictly bounded case, never
// replace index buffers, LOD, materials, camera or surveyed world geometry.
import * as T from './vendor/three.module.min.js';
export function createWholeTerrainBoxCull(terrain){
 const frustum=new T.Frustum(),vp=new T.Matrix4(),identity=new T.Matrix4(),cache=new WeakMap();
 let stats={active:false,rejectedSectors:0,trianglesRejected:0,boundsBuilt:0,ms:0};
 function run(camera,draw,enabled=true){
  const start=performance.now();stats={active:false,rejectedSectors:0,trianglesRejected:0,boundsBuilt:0,ms:0};
  if(!enabled||!terrain?.baseReady)return draw();
  camera.updateMatrixWorld();frustum.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));stats.active=true;const restore=[];
  try{for(const sector of terrain.baseSectors){
    const mesh=sector.mesh,g=mesh.geometry;
    // No altered/parallax/impostor material or shadow caster. Normal DEM
    // shader does not move vertices, and its world matrix is fixed identity.
    if(!mesh.visible||mesh.castShadow||!mesh.frustumCulled||mesh.material!==terrain.mat||!mesh.matrixWorld.equals(identity)||!frustum.intersectsObject(mesh))continue;
    const version=g.attributes.position.version;let r=cache.get(sector);
    if(r?.version!==version){g.computeBoundingBox();r={version,bounds:g.boundingBox.clone().expandByScalar(.5)};cache.set(sector,r);stats.boundsBuilt++;}
    if(frustum.intersectsBox(r.bounds))continue;
    restore.push(mesh);mesh.visible=false;stats.rejectedSectors++;stats.trianglesRejected+=sector.count/3;
   }
   stats.ms=performance.now()-start;return draw();
  }finally{for(const mesh of restore)mesh.visible=true;}
 }
 return {run,info:()=>({...stats})};
}
