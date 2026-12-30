// Offline/local GLB registry. All source files must be self-contained glTF 2.0.
// Geometry, textures and materials are shared by default; clone with uniqueMaterials
// when modifying a material per instance. Do not dispose shared GPU resources.
import * as T from './vendor/three.module.min.js';
import {GLTFLoader} from './vendor/gltf/loaders/GLTFLoader.js';
import {clone as cloneSkeleton} from './vendor/gltf/utils/SkeletonUtils.js';
import {buildEmbeddedImageArchives,createAircraftImageArchive} from './aircraft-image-archive.js';
const MAGIC=0x46546c67, JSON_CHUNK=0x4e4f534a;
function bufferFrom(v){
 if(typeof v==='string'){
  const s=v.replace(/^data:model\/gltf-binary;base64,/i,'').replace(/\s/g,'');
  const b=atob(s),a=new Uint8Array(b.length);
  for(let i=0;i<b.length;i++)a[i]=b.charCodeAt(i);return a.buffer;
 }
 if(v instanceof ArrayBuffer)return v.slice(0);
 if(ArrayBuffer.isView(v))return new Uint8Array(v.buffer,v.byteOffset,v.byteLength).slice().buffer;
 throw new Error('GLB embedded source must be base64 or byte data');
}
function assertSelfContained(b){
 const d=new DataView(b);
 if(b.byteLength<20||d.getUint32(0,true)!==MAGIC||d.getUint32(4,true)!==2||d.getUint32(8,true)!==b.byteLength)throw Error('Expected a complete glTF 2.0 binary (GLB)');
 const n=d.getUint32(12,true);if(d.getUint32(16,true)!==JSON_CHUNK||n<2||20+n>b.byteLength)throw Error('GLB JSON chunk invalid');
 const j=JSON.parse(new TextDecoder().decode(new Uint8Array(b,20,n)));
 if(j.asset?.version!=='2.0')throw Error('GLB asset version must be 2.0');
 for(const a of [...(j.buffers||[]),...(j.images||[])])if(a.uri&&!/^data:/i.test(a.uri))throw Error('GLB external dependencies are forbidden; embed all buffers and images');
 for(const k of j.extensionsRequired||[])if(['KHR_draco_mesh_compression','EXT_meshopt_compression','KHR_texture_basisu'].includes(k))throw Error('Unsupported compressed GLB codec '+k+'; export ordinary embedded glTF geometry and PNG/JPEG');
 // Optional codec references can still invoke external decoder paths: reject those files too.
 for(const k of j.extensionsUsed||[])if(['KHR_draco_mesh_compression','EXT_meshopt_compression','KHR_texture_basisu'].includes(k))throw Error('Unsupported compressed GLB codec '+k);
 return j;
}
function safeLocalURL(path,base){
 if(typeof path!=='string'||!path.toLowerCase().endsWith('.glb')||/[:?#\\]/.test(path)||path.startsWith('/')||path.split('/').some(p=>p==='..')||/%/.test(path))throw Error('Use a local relative .glb path without traversal or query parameters');
 const u=new URL(path,base);if(u.origin!==base.origin||u.protocol!==base.protocol||!u.href.startsWith(base.href))throw Error('Asset is outside local registry base');
 return u.href;
}
async function digest(b){
 if(!globalThis.crypto?.subtle)throw Error('Cannot verify manifest SHA-256 in this environment');
 return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),v=>v.toString(16).padStart(2,'0')).join('');
}
const matKey=m=>Array.isArray(m)?m.map(v=>v.uuid).join(','):m.uuid;
function transformMatrix(v){
 if(v?.isMatrix4)return v;
 if((Array.isArray(v)||ArrayBuffer.isView(v))&&v.length===16)return new T.Matrix4().fromArray(v);
 throw Error('Instance transform must be a Matrix4 or 16 column-major values');
}
export class AssetRegistry{
 constructor({manifest={},baseURL,fetcher=globalThis.fetch?.bind(globalThis)}={}){
  // Inline standalone bundles may replace import.meta.url with undefined; browser location is retained.
  this.baseURL=new URL('.',baseURL||import.meta.url||globalThis.location?.href);this.fetcher=fetcher;this.manifest=new Map();this.sources=new Map();this.entries=new Map();this.releasedSources=new Set();this.imageArchive=createAircraftImageArchive();
  const records=Array.isArray(manifest)?manifest.map(x=>[x.id,x]):Object.entries(manifest);
  for(const [id,asset] of records){
   if(typeof id!=='string'||!id||this.manifest.has(id))throw Error('Missing or duplicate asset ID');
   if(!asset||typeof asset.source!=='string'||!asset.source.trim()||typeof asset.license!=='string'||!asset.license.trim())throw Error('Asset '+id+' needs source and license provenance');
   const embedded=asset.base64??asset.bytes,hasURL=asset.url!==undefined;
   if((embedded===undefined)===!hasURL)throw Error('Asset '+id+' must define exactly one embedded byte source or local URL');
   if(asset.sha256!==undefined&&!/^[a-f0-9]{64}$/i.test(asset.sha256))throw Error('Invalid SHA-256 for '+id);
   const url=hasURL?safeLocalURL(asset.url,this.baseURL):null;
   this.manifest.set(id,Object.freeze({...asset,id,embedded,url}));
  }
 }
 async load(id){
  const rec=this.manifest.get(id);if(!rec)throw Error('Unknown asset '+id);
  const existing=this.entries.get(id);if(existing)return existing.promise;this.releasedSources.delete(id);
  const entry={state:'loading',result:null,error:null,promise:null};this.entries.set(id,entry);
  let key=rec.url??rec.embedded;
  let source=this.sources.get(key);
  if(!source){
   source={promise:null,bytes:0,parses:0,state:'loading'};
   source.promise=(async()=>{
    let b;
    if(rec.url){if(typeof this.fetcher!=='function')throw Error('No local fetch available');const r=await this.fetcher(rec.url);if(!r.ok)throw Error('Asset fetch '+r.status+' '+id);b=await r.arrayBuffer();}
    else b=bufferFrom(rec.embedded);
    source.bytes=b.byteLength;const json=assertSelfContained(b);
    // A shared source only needs a compact digest after parsing. Keeping the
    // complete GLB in the resolved promise doubles large portions of CPU memory.
    const needHash=[...this.manifest.values()].some(a=>(a.url??a.embedded)===key&&a.sha256);
    const sha256=needHash?await digest(b):null;
    const manager=new T.LoadingManager();
    // GLTFLoader uses blob: URLs for embedded images. Do not permit additional network requests.
    manager.setURLModifier(u=>{if(/^(blob:|data:)/i.test(u))return u;throw Error('Unexpected GLB external dependency: '+u)});
    const loader=new GLTFLoader(manager);source.parses++;
    const gltf=await loader.parseAsync(b,'');
    if(!gltf.scene)throw Error('GLB contains no default scene');
    gltf.scene.updateMatrixWorld(true);
    // parseAsync resolves after all dependency/image/extension afterRoot work.
    // Runtime consumers use the finalized public scenes, cameras, animations,
    // asset and userData. Do not hold the parser's private binary/cache graph.
    // Do not dispose any shared scene-owned geometry, textures or ImageBitmaps.
    const archives=rec.archiveDecodedImages?buildEmbeddedImageArchives(gltf,b,json):[];
    delete gltf.parser;
    return {gltf,sha256,archives};
   })().then(result=>{source.state='ready';return result},error=>{source.state='failed';throw error});
   this.sources.set(key,source);
  }
  entry.promise=source.promise.then(async result=>{
   if(rec.sha256&&result.sha256!==rec.sha256.toLowerCase())throw Error('GLB SHA-256 mismatch: '+id);
   this.imageArchive.register(result.archives);entry.state='ready';entry.result=result.gltf;return result.gltf;
  }).catch(error=>{entry.state='failed';entry.error=String(error?.message||error);throw error});
  return entry.promise;
 }
 // After a complete scene owns its clones, the registry's original parsed
 // GLTF scene graph is redundant for this aircraft. Never dispose shared
 // geometry/materials/textures/bitmaps here; clones remain authoritative.
 // Unrelated aliases and environment sources remain retained; explicit load
 // reparses from the same verified manifest when needed.
 isReady(id){return this.entries.get(id)?.state==='ready';}
 releaseReadySource(id){
  const rec=this.manifest.get(id),entry=this.entries.get(id);if(!rec||entry?.state!=='ready')return false;
  const key=rec.url??rec.embedded;this.entries.delete(id);this.releasedSources.add(id);
  const retained=[...this.entries.keys()].some(other=>{const a=this.manifest.get(other);return (a.url??a.embedded)===key;});
  if(!retained)this.sources.delete(key);
  return true;
 }
 // Only a boot registry that was never attached to a scene may be discarded.
 async discardUnpublished(){
  const results=await Promise.allSettled([...this.sources.values()].map(s=>s.promise)),geometry=new Set(),materials=new Set(),textures=new Set(),images=new Set();
  for(const r of results){if(r.status!=='fulfilled')continue;for(const root of r.value.gltf.scenes||[r.value.gltf.scene])root?.traverse(o=>{if(o.geometry)geometry.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material])if(m)materials.add(m)})}
  for(const m of materials)for(const v of Object.values(m))if(v?.isTexture)textures.add(v);
  for(const t of textures){if(t.image?.close)images.add(t.image);t.dispose()}
  for(const m of materials)m.dispose();for(const g of geometry)g.dispose();for(const image of images)image.close();
  this.entries.clear();this.sources.clear();this.releasedSources.clear();this.imageArchive.clear();
 }
 retryFailed(id){const rec=this.manifest.get(id),entry=this.entries.get(id);if(rec&&entry?.state==='failed'){this.entries.delete(id);const key=rec.url??rec.embedded,source=this.sources.get(key);const trusted=[...this.entries].some(([other,e])=>{const a=this.manifest.get(other);return e.state==='ready'&&(a.url??a.embedded)===key;});if(source?.state==='failed'||(!trusted&&entry.error?.includes('GLB SHA-256 mismatch')))this.sources.delete(key);}return this.load(id)}
 async preload(ids=[...this.manifest.keys()]){await Promise.all(ids.map(id=>this.load(id)));return this.info();}
 _ready(id){const e=this.entries.get(id);if(e?.state!=='ready')throw Error('Asset not ready: '+id+' (await registry.preload first)');return e.result;}
 provenance(id){const a=this.manifest.get(id);if(!a)throw Error('Unknown asset '+id);const {source,license,author,sha256,url}=a;return {id,source,license,author:author??null,sha256:sha256??null,url:url??null,embedded:!url};}
 clone(id,{uniqueMaterials=false}={}){
  const gltf=this._ready(id),root=cloneSkeleton(gltf.scene);root.name=root.name||id;
  if(uniqueMaterials){const cache=new Map(),cloneMaterial=m=>{if(!cache.has(m))cache.set(m,m.clone());return cache.get(m);};root.traverse(o=>{if(o.material)o.material=Array.isArray(o.material)?o.material.map(cloneMaterial):cloneMaterial(o.material);});}
  root.userData.assetProvenance=this.provenance(id);return root;
 }
 animations(id){return this._ready(id).animations;}
 instances(id,transforms,{castShadow,receiveShadow,name=id}={}){
  const gltf=this._ready(id),root=gltf.scene,groups=new Map(),placements=Array.from(transforms,transformMatrix);root.updateMatrixWorld(true);
  if(gltf.animations.length)throw Error('Animated asset needs clone(), not static instances()');
  root.traverseVisible(o=>{
   if(o.isSkinnedMesh||o.isInstancedMesh||o.morphTargetInfluences?.length||o.isLine||o.isPoints||o.isLight||o.isCamera)throw Error('Non-static primitive in '+id+'; use clone()');
   if(!o.isMesh)return;
   const cs=castShadow??o.castShadow,rs=receiveShadow??o.receiveShadow,k=[o.geometry.uuid,matKey(o.material),cs,rs,o.renderOrder].join('|');
   if(!groups.has(k))groups.set(k,{geo:o.geometry,mat:o.material,cs,rs,order:o.renderOrder,nodes:[]});
   groups.get(k).nodes.push(o.matrixWorld.clone());
  });
  const out=new T.Group();out.name=name;out.userData.assetProvenance=this.provenance(id);
  const composed=new T.Matrix4();
  for(const g of groups.values()){
   if(!placements.length)continue;
   const mesh=new T.InstancedMesh(g.geo,g.mat,g.nodes.length*placements.length);let i=0;
   mesh.name=name+' batch';mesh.castShadow=g.cs;mesh.receiveShadow=g.rs;mesh.renderOrder=g.order;
   for(const p of placements)for(const n of g.nodes){composed.multiplyMatrices(p,n);if(composed.determinant()<=0)throw Error('Instanced transforms must be non-singular and not mirrored');mesh.setMatrixAt(i++,composed);}
   mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingBox();mesh.computeBoundingSphere();out.add(mesh);
  }
  out.userData.placements=placements.length;return out;
 }
 info(){
  const assets={};for(const [id] of this.manifest){const e=this.entries.get(id);assets[id]={status:e?.state||(this.releasedSources.has(id)?'released-source':'pending'),...this.provenance(id),...(e?.error?{error:e.error}:{})};}
  return {assets,uniqueSources:this.sources.size,sourceBytes:[...this.sources.values()].reduce((n,s)=>n+s.bytes,0),parses:[...this.sources.values()].reduce((n,s)=>n+s.parses,0)};
 }
}
