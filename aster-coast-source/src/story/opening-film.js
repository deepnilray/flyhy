// Standalone video player. Adding this module alone does NOT alter game startup.
export function createOpeningFilm(root=document,{src='cinematics/aster-coast-opening.mp4',captions='cinematics/aster-coast-opening.vtt',title='A letter with no stamp',kind='opening',defaultCaptions=false}={}){
 const el=(tag,cls,text='')=>{const n=root.createElement(tag);n.className=cls;n.textContent=text;return n};
 const style=el('style','aster-film-css');style.textContent=
 '.aster-film{position:fixed;inset:0;z-index:10002;background:#080a0b;display:grid;place-items:center;font:14px/1.2 system-ui;color:#f1e6ce}.aster-film[hidden]{display:none!important}.aster-film video{width:100%;height:100%;max-width:none;object-fit:contain;display:block}.aster-film-bar{position:absolute;top:max(10px,env(safe-area-inset-top));right:max(12px,env(safe-area-inset-right));display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end}.aster-film button{background:#131b20d9;color:#f3e7ce;border:1px solid #ab9671;border-radius:3px;min-height:44px;min-width:48px;padding:9px 12px;font:600 13px system-ui;cursor:pointer}.aster-film button:focus-visible{outline:2px solid #fff;outline-offset:3px}.aster-film-start{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);padding:14px 21px!important}.aster-film-status{position:absolute;left:6%;bottom:6%;font-size:13px;background:#080a0bd9;padding:7px 10px}.aster-film [hidden]{display:none!important}';
 root.head.append(style);
 const panel=el('section','aster-film');panel.hidden=true;panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','true');panel.setAttribute('aria-label',title+' film');
 const video=el('video','aster-film-video');video.playsInline=true;video.preload='none';video.disablePictureInPicture=true;video.setAttribute('aria-label',title);video.setAttribute('playsinline','');
 const track=el('track','aster-film-captions');track.kind='subtitles';track.srclang='en';track.label='English';track.default=defaultCaptions;video.append(track);
 const play=el('button','aster-film-start','Play '+kind);play.type='button';play.hidden=true;
 const bar=el('div','aster-film-bar');const pause=el('button','aster-film-pause','Pause');const mute=el('button','aster-film-mute','Mute');const cc=el('button','aster-film-cc','CC');const skip=el('button','aster-film-skip','Skip '+kind);const back=el('button','aster-film-back','Back');for(const x of [pause,mute,cc,skip,back])x.type='button';cc.setAttribute('aria-label','Toggle English captions');cc.setAttribute('aria-pressed','false');bar.append(pause,mute,cc,skip,back);
 const status=el('p','aster-film-status','Preparing '+kind+'…');status.setAttribute('role','status');panel.append(video,play,status,bar);root.body.append(panel);
 let callback=null,previousFocus=null,active=false,attempt=0,timeout=null,inertBefore=[],panelInert=false;
 const lockPage=()=>{panelInert=!!panel.inert;panel.inert=false;inertBefore=[...root.body.children].filter(n=>n!==panel).map(n=>[n,!!n.inert]);for(const[n]of inertBefore)n.inert=true;};
 const unlockPage=()=>{for(const[n,old]of inertBefore)n.inert=old;inertBefore=[];panel.inert=panelInert;};
 const captionsOn=()=>video.textTracks?.[0]?.mode==='showing';
 const updateCC=()=>cc.setAttribute('aria-pressed',String(captionsOn()));
 function done(reason){
  if(!active)return;active=false;++attempt;clearTimeout(timeout);const next=callback;callback=null;
  panel.hidden=true;video.pause();video.removeAttribute('src');track.removeAttribute('src');video.preload='none';video.load();unlockPage();status.hidden=false;play.hidden=true;
  previousFocus?.focus?.({preventScroll:true});next?.(reason);
 }
 // Only count visible time in which playback was actually requested.
 // A pause, tab change, retry or Back invalidates the outstanding play promise.
 let requested=false,retried=false,resumeAt=0,wantCC=defaultCaptions;
 function hold(message){
  ++attempt;clearTimeout(timeout);requested=false;video.pause();
  pause.textContent='Play';play.hidden=false;status.textContent=message;status.hidden=false;
 }
 function watch(ms){
  clearTimeout(timeout);
  const token=attempt;
  timeout=setTimeout(()=>{
   if(token===attempt&&active&&requested&&!root.hidden&&video.readyState<3)recover();
  },ms);
 }
 function recover(){
  if(!active||!requested||root.hidden)return;
  if(retried){done('error');return}
  retried=true;resumeAt=video.currentTime||0;
  ++attempt;clearTimeout(timeout);
  status.textContent='Reconnecting…';status.hidden=false;
  // Reload the same local asset, preserving mute and caption preferences.
  video.load();void playNow();
 }
 async function playNow(){
  if(!active)return;
  if(root.hidden){hold('Film paused. Tap Play to continue.');return}
  requested=true;
  if(video.error){recover();return}
  const a=++attempt;watch(12000);play.hidden=true;pause.textContent='Pause';
  try{
   await video.play();
   if(a!==attempt||!active)return;
   clearTimeout(timeout);status.hidden=true;
  }catch{
   if(a!==attempt||!active)return;
   if(video.error){recover();return}
   hold('Tap Play to watch with sound.');play.focus({preventScroll:true});
  }
 }
 play.onclick=()=>void playNow();
 pause.onclick=()=>{if(!active)return;if(!requested||video.paused)void playNow();else hold('Film paused. Tap Play to continue.')};
 mute.onclick=()=>{if(!active)return;video.muted=!video.muted;mute.textContent=video.muted?'Unmute':'Mute';mute.setAttribute('aria-pressed',String(video.muted));mute.setAttribute('aria-label',video.muted?'Unmute '+kind+' film sound':'Mute '+kind+' film sound')};
 cc.onclick=()=>{if(!active||!video.textTracks[0])return;wantCC=!captionsOn();video.textTracks[0].mode=wantCC?'showing':'hidden';updateCC()};
 skip.onclick=()=>done('skip');back.onclick=()=>done('menu');
 video.addEventListener('ended',()=>{if(video.ended)done('finished')});
 video.addEventListener('error',()=>{if(video.error)recover()});
 video.addEventListener('playing',()=>{
  if(!active||!requested||video.paused)return;
  clearTimeout(timeout);status.hidden=true;play.hidden=true;pause.textContent='Pause';
 });
 video.addEventListener('waiting',()=>{
  if(active&&requested&&!root.hidden){
   status.textContent='Buffering…';status.hidden=false;watch(15000);
  }
 });
 root.addEventListener('visibilitychange',()=>{
  if(root.hidden&&active)hold('Film paused. Tap Play to continue.');
 });
 video.addEventListener('loadedmetadata',()=>{
  if(!active)return;
  if(resumeAt>0&&resumeAt<video.duration)video.currentTime=resumeAt;
  resumeAt=0;
  if(video.textTracks[0])video.textTracks[0].mode=wantCC?'showing':'hidden';
  updateCC();
 });
 root.addEventListener('keydown',e=>{if(!active)return;if(e.code==='Escape'){e.preventDefault();e.stopPropagation();done('menu')}else if(e.code==='Space'&&!e.target.closest?.('button')){e.preventDefault();e.stopPropagation();pause.click()}else if(e.code==='Tab'){const buttons=[play,pause,mute,cc,skip,back].filter(x=>!x.hidden);let idx=buttons.indexOf(root.activeElement);if(e.shiftKey&&idx<=0){e.preventDefault();buttons.at(-1)?.focus()}else if(!e.shiftKey&&idx===buttons.length-1){e.preventDefault();buttons[0]?.focus()}}},true);
 return Object.freeze({get active(){return active},snapshot:()=>({active,paused:video.paused,muted:video.muted,volume:video.volume,time:video.currentTime,duration:Number.isFinite(video.duration)?video.duration:null,readyState:video.readyState,source:video.getAttribute('src'),captions:captionsOn()}),show(cb){if(active)return false;active=true;callback=cb;previousFocus=root.activeElement;panel.hidden=false;lockPage();video.muted=false;video.defaultMuted=false;try{video.volume=1}catch{}mute.textContent='Mute';mute.setAttribute('aria-pressed','false');mute.setAttribute('aria-label','Mute '+kind+' film sound');status.textContent='Preparing '+kind+'…';status.hidden=false;play.hidden=true;pause.textContent='Pause';track.src=new URL(captions,root.baseURI).href;video.src=new URL(src,root.baseURI).href;video.preload='auto';updateCC();skip.focus({preventScroll:true});retried=false;resumeAt=0;wantCC=defaultCaptions;void playNow();return true},close:()=>done('menu')});
}
