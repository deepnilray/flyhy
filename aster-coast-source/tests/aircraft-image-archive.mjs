import assert from 'node:assert/strict';
import * as T from '../source-v19/vendor/three.module.min.js';
import {buildEmbeddedImageArchives,createAircraftImageArchive} from '../source-v19/aircraft-image-archive.js';
// Fake ImageBitmap with real Three Source/Texture identities and embedded
// GLB binary chunk. Actual browser pixel/texture reload gate remains required.
let closed=0,decoded=0;
const img=(w=8,h=4)=>({width:w,height:h,close(){closed++;this.width=this.height=0}});
const original=img(),sharedImage=img(),unknownImage=img(),texture=new T.Texture(original),alias=texture.clone(),shared=new T.Texture(sharedImage),unknown=new T.Texture(unknownImage);
const scene=new T.Scene(),old=new T.Group(),other=new T.Group();scene.add(old,other);
const mesh=t=>new T.Mesh(new T.BoxGeometry(),new T.MeshStandardMaterial({map:t}));
old.add(mesh(texture),mesh(alias),mesh(shared),mesh(unknown));other.add(mesh(shared));
const bytes=new ArrayBuffer(36),d=new DataView(bytes);d.setUint32(12,4,true);d.setUint32(24,4,true);d.setUint32(28,0x004e4942,true);new Uint8Array(bytes,32).set([1,2,3,4]);
const json={textures:[{source:0},{source:1}],images:[{mimeType:'image/png',bufferView:0},{mimeType:'image/png',bufferView:0}],bufferViews:[{buffer:0,byteOffset:0,byteLength:4}]};
const gltf={scene:old,scenes:[old],parser:{associations:new Map([[texture,{textures:0}],[shared,{textures:1}]])}};
const entries=buildEmbeddedImageArchives(gltf,bytes,json);assert.equal(entries.length,3);assert.strictEqual(entries[0][1],entries[1][1]);assert.deepEqual([...new Uint8Array(await entries[0][1].blob.arrayBuffer())],[1,2,3,4]);
let reject=false;const archive=createAircraftImageArchive({decode:async blob=>{decoded++;assert.deepEqual([...new Uint8Array(await blob.arrayBuffer())],[1,2,3,4]);if(reject)throw Error('decode failed');return img()}});archive.register(entries);
archive.suspend(scene,[old]);assert.equal(closed,1);assert.equal(texture.image,null);assert.equal(alias.image,null);assert.strictEqual(shared.image,sharedImage);assert.strictEqual(unknown.image,unknownImage);assert.equal(archive.info().decodedBytesReleased,128);
archive.suspend(scene,[old]);assert.equal(closed,1);
reject=true;await assert.rejects(archive.resume([old]),/decode failed/);assert.equal(texture.image,null);assert.equal(alias.image,null);
reject=false;await archive.resume([old]);assert.strictEqual(texture.image,alias.image);assert.equal(texture.image.width,8);assert.deepEqual(archive.info(),{registeredSources:2,closedImages:1,decodedBytesReleased:128,restoredImages:1,decodedBytesRestored:128});
archive.suspend(scene,[old]);await archive.resume([old]);assert.equal(archive.info().closedImages,2);assert.equal(archive.info().restoredImages,2);
console.log('PASS embedded byte archive, shared Source and protected active/unknown maps, exact decode input, failure atomic, repeat suspend/restore');
