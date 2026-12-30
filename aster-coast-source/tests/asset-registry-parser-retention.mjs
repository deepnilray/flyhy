import assert from 'node:assert/strict';
import * as T from '../source-v19/vendor/three.module.min.js';
import {AssetRegistry} from '../source-v19/asset-registry.js';
function fixture(){
 const chunks=[],bufferViews=[],accessors=[];let length=0;
 const acc=(data,type,componentType,count,extra={})=>{const raw=new Uint8Array(data.buffer,data.byteOffset,data.byteLength);const pad=(-length)&3;if(pad){chunks.push(new Uint8Array(pad));length+=pad}const bv=bufferViews.length;bufferViews.push({buffer:0,byteOffset:length,byteLength:raw.byteLength});chunks.push(raw);length+=raw.byteLength;const id=accessors.length;accessors.push({bufferView:bv,componentType,count,type,...extra});return id};
 const position=acc(new Float32Array([0,0,0,1,0,0,0,1,0]),'VEC3',5126,3,{min:[0,0,0],max:[1,1,0]});
 const joints=acc(new Uint16Array([1,0,0,0,1,0,0,0,1,0,0,0]),'VEC4',5123,3),weights=acc(new Float32Array([1,0,0,0,1,0,0,0,1,0,0,0]),'VEC4',5126,3);
 const index=acc(new Uint16Array([0,1,2]),'SCALAR',5123,3);
 const im=new Float32Array(32);for(let k=0;k<2;k++)for(let i=0;i<4;i++)im[k*16+i*5]=1;
 const inv=acc(im,'MAT4',5126,2),times=acc(new Float32Array([0,1]),'SCALAR',5126,2,{min:[0],max:[1]}),motion=acc(new Float32Array([0,0,0,0,1,0]),'VEC3',5126,2);
 const json={asset:{version:'2.0',generator:'registry parser retention fixture'},extras:{marker:'retained extras'},extensionsUsed:['KHR_lights_punctual'],extensions:{KHR_lights_punctual:{lights:[{type:'point',name:'fixture light',color:[1,.5,.25],intensity:10}]}},buffers:[{byteLength:length}],bufferViews,accessors,materials:[{name:'fixture material',pbrMetallicRoughness:{baseColorFactor:[.25,.5,1,1],metallicFactor:.2,roughnessFactor:.6}}],meshes:[{primitives:[{attributes:{POSITION:position,JOINTS_0:joints,WEIGHTS_0:weights},indices:index,material:0}]}],skins:[{joints:[1,2],skeleton:1,inverseBindMatrices:inv}],animations:[{name:'tip lift',samplers:[{input:times,output:motion,interpolation:'LINEAR'}],channels:[{sampler:0,target:{node:2,path:'translation'}}]}],cameras:[{type:'perspective',perspective:{yfov:.8,znear:.1,zfar:10}}],nodes:[{name:'SkinnedTriangle',mesh:0,skin:0,extras:{nodeMarker:7}},{name:'RootBone',children:[2]},{name:'TipBone'},{name:'LightNode',extensions:{KHR_lights_punctual:{light:0}}},{name:'CameraNode',camera:0}],scenes:[{name:'main scene',nodes:[0,1,3,4]}],scene:0};
 const raw=new TextEncoder().encode(JSON.stringify(json)),jLen=(raw.length+3)&~3,bLen=(length+3)&~3,b=new Uint8Array(28+jLen+bLen),dv=new DataView(b.buffer);dv.setUint32(0,0x46546c67,true);dv.setUint32(4,2,true);dv.setUint32(8,b.length,true);dv.setUint32(12,jLen,true);dv.setUint32(16,0x4e4f534a,true);b.fill(0x20,20,20+jLen);b.set(raw,20);dv.setUint32(20+jLen,bLen,true);dv.setUint32(24+jLen,0x004e4942,true);let off=28+jLen;for(const c of chunks){b.set(c,off);off+=c.length}return b;
}
const bytes=fixture(),manifest={a:{source:'synthetic test fixture',license:'CC0-1.0',bytes},alias:{source:'synthetic test fixture',license:'CC0-1.0',bytes}};
const r=new AssetRegistry({manifest,baseURL:'https://fixture.invalid/'}),[a,alias]=await Promise.all([r.load('a'),r.load('alias')]);
assert.strictEqual(a,alias);assert.equal(r.info().parses,1);assert(!('parser' in a));assert.equal(a.scenes.length,1);assert.strictEqual(a.scene,a.scenes[0]);assert.equal(a.animations.length,1);assert.equal(a.cameras.length,1);assert.equal(a.asset.generator,'registry parser retention fixture');assert.equal(a.userData.marker,'retained extras');
const root=a.scene,clone=r.clone('a',{uniqueMaterials:true}),clone2=r.clone('alias',{uniqueMaterials:true}),src=root.getObjectByName('SkinnedTriangle'),m1=clone.getObjectByName('SkinnedTriangle'),m2=clone2.getObjectByName('SkinnedTriangle');
assert(src.isSkinnedMesh&&m1.isSkinnedMesh&&m2.isSkinnedMesh);assert.strictEqual(src.geometry,m1.geometry);assert.notStrictEqual(src.material,m1.material);assert.equal(src.userData.nodeMarker,7);assert.notStrictEqual(src.skeleton.bones[1],m1.skeleton.bones[1]);assert.notStrictEqual(m1.skeleton.bones[1],m2.skeleton.bones[1]);
assert(clone.getObjectByName('LightNode').isLight);assert(clone.getObjectByName('CameraNode').isCamera);assert.strictEqual(r.animations('a'),a.animations);
const mixer=new T.AnimationMixer(clone);mixer.clipAction(r.animations('a')[0]).play();mixer.setTime(.5);assert(Math.abs(clone.getObjectByName('TipBone').position.y-.5)<1e-7);assert.equal(root.getObjectByName('TipBone').position.y,0);assert.equal(clone2.getObjectByName('TipBone').position.y,0);
assert.throws(()=>r.instances('a',[new T.Matrix4()]),/Animated asset/);
console.log('PASS: parser absent; public scene/cameras/animations/asset/userData preserved; shared parse, skin clones, independent mixer, material clone, lights/camera/metadata intact');

// Drop parsed sources only after clones are authoritative. Shared alias
// keeps one source alive until its own release; no GPU/bitmap disposal.
let disposal=0;src.geometry.addEventListener('dispose',()=>disposal++);
const before=src.geometry.attributes.position.array.slice();assert(r.releaseReadySource('a'));assert(!r.isReady('a'));assert(r.isReady('alias'));assert.equal(r.info().uniqueSources,1);
assert(r.releaseReadySource('alias'));assert.equal(r.info().uniqueSources,0);assert.equal(r.info().assets.a.status,'released-source');assert.equal(disposal,0);
assert.deepEqual(m1.geometry.attributes.position.array,before);mixer.setTime(.75);assert(Math.abs(m1.skeleton.bones[1].position.y-.75)<1e-7);assert.equal(disposal,0);
const fresh=await r.load('a');assert(r.isReady('a'));assert.notStrictEqual(fresh,a);assert.deepEqual(fresh.scene.getObjectByName('SkinnedTriangle').geometry.attributes.position.array,before);assert.equal(r.info().assets.a.status,'ready');assert(!r.releaseReadySource('unknown'));
console.log('PASS installed source forget, alias ownership, live animation/geometry retained without disposal, exact explicit reload');
