// Opt-in ownership of immutable satellite JPEGs. Keep the uploaded WebGL
// texture, not a second decoded CPU ImageBitmap. Re-decode the same source
// only for a genuinely changed sampler or context restoration, and retain
// the currently valid texture until the replacement is ready.
export function createSatelliteTextureResidency({placeholder,decode,makeTexture,onSwap,now=()=>performance.now()}){
 let active=null,desired=4,pending=null,disposed=false,placeholderOwned=true,retryAt=0,restoreRequested=false;
 let decoded=0,closed=0,closedRGBABytes=0,swaps=0,failures=0;
 const closeImage=(record,uploaded=false)=>{
  if(!record?.bitmap)return;
  const img=record.bitmap,w=img.width,h=img.height;record.bitmap=null;
  if(uploaded){
   // No version change: the renderer already owns the valid GPU image.
   // Prevent an accidental CPU re-upload from a released source; sampler
   // changes use a new live bitmap/texture, never mark this one for upload.
   record.texture.source.dataReady=false;
   record.texture.image={width:w,height:h};
   record.released=true;record.releasedRGBABytes=w*h*4;record.texture.onUpdate=null;
  }
  img.close();closed++;closedRGBABytes+=w*h*4;
 };
 const releaseRecord=record=>{if(!record)return;closeImage(record,false);record.texture.onUpdate=null;record.texture.dispose();};
 const releasePlaceholder=()=>{if(placeholderOwned){placeholderOwned=false;placeholder.dispose();}};
 function request(force=false){
  if(disposed)return;
  if(force)restoreRequested=true;
  if(pending)return pending;
  if(now()<retryAt)return;
  if(active&&!restoreRequested&&active.texture.anisotropy===desired)return;
  if(active&&!active.released){
   // Either the first bitmap is still live, or the browser fallback is
   // a regular HTML image. Standard Three texture update is safe.
   active.texture.anisotropy=desired;active.texture.needsUpdate=true;
   restoreRequested=false;return;
  }
  pending=Promise.resolve().then(decode).then(({image,bitmap})=>{
   decoded++;
   if(disposed){if(bitmap){const w=image.width,h=image.height;image.close();closed++;closedRGBABytes+=w*h*4;}return;}
   if(active&&!restoreRequested&&active.texture.anisotropy===desired){
    if(bitmap){const w=image.width,h=image.height;image.close();closed++;closedRGBABytes+=w*h*4;}return;
   }
   let texture;
   try{texture=makeTexture(image,desired)}catch(error){if(bitmap){const w=image.width,h=image.height;image.close();closed++;closedRGBABytes+=w*h*4;}throw error;}
   const record={texture,bitmap:bitmap?image:null,released:false};
   if(bitmap)texture.onUpdate=()=>{if(active===record&&!disposed)closeImage(record,true);};
   try{onSwap(texture);}catch(error){releaseRecord(record);throw error;}
   const prior=active;active=record;restoreRequested=false;swaps++;releasePlaceholder();releaseRecord(prior);
  }).catch(()=>{failures++;retryAt=now()+20000;}).finally(()=>{pending=null;});
  return pending;
 }
 const api=Object.freeze({
  start(){return request();},
  setAnisotropy(n){desired=n;return request();},
  restore(){return request(true);},
  dispose(){if(disposed)return;disposed=true;releaseRecord(active);active=null;releasePlaceholder();},
  wait(){return pending??Promise.resolve()},
  info(){return {active:!!active,released:!!active?.released,releasedActiveRGBABytes:active?.releasedRGBABytes??0,anisotropy:active?.texture.anisotropy??null,desired,pending:!!pending,decoded,closed,closedRGBABytes,swaps,failures,disposed};}
 });
 return api;
}
