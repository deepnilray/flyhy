import assert from 'node:assert/strict';
import * as T from '../source-v19/vendor/three.module.min.js';
import {freezeStaticWorldMeshes} from '../source-v19/static-world-transforms.js';
import {makeGeographicScenery} from '../source-v19/lofoten-scenery.js';
import {prepareOsmSource} from '../source-v19/lofoten-osm-data.js';
await prepareOsmSource();
const root=makeGeographicScenery(),scene=new T.Scene();scene.add(root);scene.updateMatrixWorld(true);
const meshes=[],lights=[];root.traverse(o=>{if(o.isMesh)meshes.push(o);if(o.isLight)lights.push(o)});
const before=meshes.map(o=>({local:o.matrix.toArray(),world:o.matrixWorld.toArray(),g:o.geometry,m:o.material,index:o.geometry.index,visible:o.visible}));
const mutableLights=lights.map(o=>({local:o.matrixAutoUpdate,world:o.matrixWorldAutoUpdate}));
const oldCompose=T.Matrix4.prototype.compose,oldMultiply=T.Matrix4.prototype.multiplyMatrices;
let comp=0,mul=0;T.Matrix4.prototype.compose=function(...a){comp++;return oldCompose.apply(this,a)};T.Matrix4.prototype.multiplyMatrices=function(...a){mul++;return oldMultiply.apply(this,a)};
function run(){comp=mul=0;let t=performance.now();for(let i=0;i<1000;i++)scene.updateMatrixWorld();return {ms:performance.now()-t,comp,mul};}
let baseline,frozen;
try{run();baseline=run();assert.equal(freezeStaticWorldMeshes(root),meshes.length);frozen=run();assert(frozen.comp<baseline.comp/100);assert(frozen.mul<baseline.mul/100);}finally{T.Matrix4.prototype.compose=oldCompose;T.Matrix4.prototype.multiplyMatrices=oldMultiply;}
// Geometry, visibility and transforms survive real world data and repeated updates.
for(let i=0;i<meshes.length;i++){const o=meshes[i],b=before[i];assert.deepEqual(o.matrix.toArray(),b.local);assert.deepEqual(o.matrixWorld.toArray(),b.world);assert.equal(o.geometry,b.g);assert.equal(o.material,b.m);assert.equal(o.geometry.index,b.index);assert.equal(o.visible,b.visible);assert(!o.matrixAutoUpdate&&!o.matrixWorldAutoUpdate);}
// Actual dynamic lamps must retain update semantics in a fixed scene.
assert.equal(lights.length,2);
for(let i=0;i<lights.length;i++){const o=lights[i],b=mutableLights[i];assert.equal(o.matrixAutoUpdate,b.local);assert.equal(o.matrixWorldAutoUpdate,b.world);o.position.set(i*25,10,40);}
scene.updateMatrixWorld(true);for(let i=0;i<lights.length;i++)assert.deepEqual(lights[i].getWorldPosition(new T.Vector3()).toArray(),[i*25,10,40]);
// A world-space terrain mesh can change geometry and visibility normally.
const terrain=new T.Mesh(new T.BoxGeometry(1,1,1),new T.MeshBasicMaterial());scene.add(terrain);const g=terrain.geometry;assert.equal(freezeStaticWorldMeshes(terrain),1);terrain.visible=false;g.attributes.position.setY(0,10);g.attributes.position.needsUpdate=true;scene.updateMatrixWorld(true);assert.equal(g.attributes.position.getY(0),10);assert(!terrain.visible);assert(terrain.matrixWorld.equals(new T.Matrix4()));
console.log(JSON.stringify({meshes:meshes.length,lights:lights.length,iterations:1000,baseline,frozen,exactMatrixEquality:true,geometryVisibilityPreserved:true,lightsRemainDynamic:true,scope:'real geographic generator, unbound default terrain without optional registry; CPU only'}));
