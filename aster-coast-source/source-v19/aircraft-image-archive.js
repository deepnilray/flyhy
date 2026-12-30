// Compressed GLB image archive for civilian aircraft only. The image bytes
// are copied from the already SHA-verified embedded GLB and decoded with
// the exact vendored Three ImageBitmapLoader options. Shared source objects
// keep their identity; materials, transforms, sampler settings and geometry
// never change. Unknown associations and unsupported formats fail open.
function textures(roots,skip=new Set()){
 const found=new Set();
 function take(v){if(v?.isTexture)found.add(v);else if(Array.isArray(v))for(const t of v)take(t)}
 function walk(o){if(!o||skip.has(o))return;for(const m of Array.isArray(o.material)?o.material:[o.material])if(m){for(const value of Object.values(m))take(value);for(const u of Object.values(m.uniforms||{}))take(u?.value)}for(const c of o.children||[])walk(c)}
 for(const root of roots){walk(root);take(root?.background);take(root?.environment)}
 return found;
}
function embeddedImageBlob(bytes,json,index){
 const def=json.images?.[index],view=json.bufferViews?.[def?.bufferView];
 if(!view||view.buffer!==0||!['image/png','image/jpeg','image/webp'].includes(def.mimeType))return null;
 const d=new DataView(bytes),binHeader=20+d.getUint32(12,true);if(binHeader+8>d.byteLength||d.getUint32(binHeader+4,true)!==0x004e4942)return null;
 const binSize=d.getUint32(binHeader,true),off=view.byteOffset||0,len=view.byteLength,start=binHeader+8+off;
 if(!Number.isSafeInteger(off)||!Number.isSafeInteger(len)||off<0||len<=0||off+len>binSize||start+len>bytes.byteLength)return null;
 return new Blob([bytes.slice(start,start+len)],{type:def.mimeType});
}
export function buildEmbeddedImageArchives(gltf,bytes,json){
 const byImage=new Map(),descriptors=new Map(),out=[];
 for(const [t,assoc] of gltf.parser?.associations||[]){
  if(!t?.isTexture||!t.image?.close||!Number.isInteger(assoc?.textures))continue;
  const def=json.textures?.[assoc.textures];if(!def)continue;
  const webp=def.extensions?.EXT_texture_webp?.source;
  // Do not guess which of two different fallback images the browser loaded.
  if(Number.isInteger(webp)&&Number.isInteger(def.source)&&webp!==def.source)continue;
  const index=webp??def.source;if(!Number.isInteger(index))continue;
  if(!byImage.has(t.image))byImage.set(t.image,index);else if(byImage.get(t.image)!==index)byImage.set(t.image,null);
 }
 for(const t of textures(gltf.scenes||[gltf.scene])){
  const image=t.image,index=byImage.get(image);if(!Number.isInteger(index)||!t.source||!image?.close||!(image.width>0&&image.height>0))continue;
  if(!descriptors.has(index)){const blob=embeddedImageBlob(bytes,json,index);descriptors.set(index,blob?{blob,width:image.width,height:image.height}:null)}
  const value=descriptors.get(index);if(value&&value.width===image.width&&value.height===image.height)out.push([t.source,value]);
 }
 return out;
}
export function createAircraftImageArchive({decode=(blob)=>createImageBitmap(blob,{premultiplyAlpha:'none',colorSpaceConversion:'none'})}={}){
 let archive=new WeakMap();
 const stats={registeredSources:0,closedImages:0,decodedBytesReleased:0,restoredImages:0,decodedBytesRestored:0};
 function register(entries){for(const [source,value] of entries||[]){if(!archive.has(source))stats.registeredSources++;archive.set(source,value)}}
 function suspend(scene,roots){
  const inactive=new Set(roots.filter(Boolean)),outside=textures([scene],inactive),inside=textures([...inactive]);
  const outsideSources=new Set([...outside].map(t=>t.source)),outsideImages=new Set([...outside].map(t=>t.image)),groups=new Map();
  for(const t of inside){const image=t.image;if(!image?.close||!(image.width>0&&image.height>0))continue;if(!groups.has(image))groups.set(image,{sources:new Set(),maps:new Set()});const group=groups.get(image);group.sources.add(t.source);group.maps.add(t)}
  for(const [image,{sources,maps}] of groups){
   if(outsideImages.has(image)||[...sources].some(s=>outsideSources.has(s)||!archive.has(s)))continue;
   if([...maps].some(t=>outside.has(t)||t.isRenderTargetTexture||t.isDepthTexture))continue;
   const values=[...sources].map(s=>archive.get(s));if(!values.every(v=>v===values[0]))continue;
   const bytes=image.width*image.height*4;
   for(const t of maps)t.dispose();
   for(const s of sources)s.data=null;
   image.close();stats.closedImages++;stats.decodedBytesReleased+=bytes;
  }
 }
 async function resume(roots){
  const byDescriptor=new Map();
  for(const t of textures(roots)){const s=t.source,value=archive.get(s);if(!value||s.data!==null)continue;if(!byDescriptor.has(value))byDescriptor.set(value,{sources:new Set(),maps:new Set()});const group=byDescriptor.get(value);group.sources.add(s);group.maps.add(t)}
  const groups=[...byDescriptor.entries()];
  const results=await Promise.allSettled(groups.map(async([value])=>{const image=await decode(value.blob);if(image.width!==value.width||image.height!==value.height){image.close();throw Error('Archived aircraft image dimensions changed')}return image}));
  const fail=results.find(r=>r.status==='rejected');if(fail){for(const r of results)if(r.status==='fulfilled')r.value.close();throw fail.reason;}
  for(let i=0;i<groups.length;i++){const [value,group]=groups[i],image=results[i].value;for(const s of group.sources)s.data=image;for(const t of group.maps)t.needsUpdate=true;stats.restoredImages++;stats.decodedBytesRestored+=value.width*value.height*4}
 }
 return Object.freeze({register,suspend,resume,clear(){archive=new WeakMap()},info:()=>({...stats})});
}
