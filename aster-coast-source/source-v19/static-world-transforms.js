// Permanent, world-space scenery only. Geometry, visibility, shader uniforms,
// instanced matrices, and mutable point-light transforms still update normally.
// Call after attachment to the permanent scene (whose world transform is fixed).
// Never use for aircraft, forest wind rigs, cast, animated props, or any future
// reparented/moving world root. Meshes retain their exact pre-freeze matrices.
export function freezeStaticWorldMeshes(root){
 root.updateWorldMatrix(true,true);
 let count=0;
 root.traverse(o=>{
  if(!o.isMesh||o.isSkinnedMesh||!o.matrixAutoUpdate||!o.matrixWorldAutoUpdate)return;
  o.matrixAutoUpdate=false;o.matrixWorldAutoUpdate=false;count++;
 });
 return count;
}
