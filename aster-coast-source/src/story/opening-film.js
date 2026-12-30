// Standalone video player. Adding this module alone does NOT alter game startup.
export function createOpeningFilm(root=document,{src='cinematics/aster-coast-opening.mp4',captions='cinematics/aster-coast-opening.vtt',title='A letter with no stamp',kind='opening',defaultCaptions=false,recoverable=false}={}){
 const el=(tag,cls,text='')=>{const n=root.createElement(tag);n.className=cls;n.textContent=text;return n};
 const style=el('style','aster-film-css');style.textContent=
 '.aster-film{position:fixed;inset:0;z-index:10002;background:#080a0b;display:grid;place-items:center;font:14px/1.2 system-ui;color:#f1e6ce}.aster-film[hidden]{display:none!important}.aster-film video{position:absolute;inset:0;width:100%;height:100%;max-width:100%;max-height:100%;object-fit:contain;display:block}.aster-film-bar{position:absolute;top:max(10px,env(safe-area-inset-top));right:max(12px,env(safe-area-inset-right));display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end}.aster-film button{background:#131b20d9;color:#f3e7ce;border:1px solid #ab9671;border-radius:3px;min-height:44px;min-width:48px;padding:9px 12px;font:600 13px system-ui;cursor:pointer}.aster-film button:focus-visible{outline:2px solid #fff;outline-offset:3px}.aster-film-start{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);padding:14px 21px!important}.aster-film-status{position:absolute;left:6%;bottom:6%;font-size:13px;background:#080a0bd9;padding:7px 10px} .aster-film-recovery{position:absolute;inset:0;display:grid;place-content:center;max-width:100%;padding:72px 18px 24px;box-sizing:border-box;gap:12px;text-align:center;pointer-events:none}.aster-film-recovery p{margin:0;max-width:420px;line-height:1.5}.aster-film-recovery div{display:flex;gap:10px;justify-content:center;flex-wrap:wrap;pointer-events:auto}.aster-film [hidden]{display:none!important}';
 root.head.append(style);
 const panel=el('section','aster-film');panel.hidden=true;panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','true');panel.setAttribute('aria-label',title+' film');
 const video=el('video','aster-film-video');video.playsInline=true;video.preload='none';video.disablePictureInPicture=true;video.setAttribute('aria-label',title);video.setAttribute('playsinline','');
 const track=el('track','aster-film-captions');track.kind='subtitles';track.srclang='en';track.label='English';track.default=defaultCaptions;video.append(track);
 const play=el('button','aster-film-start','Play '+kind);play.type='button';play.hidden=true;
 const bar=el('div','aster-film-bar');const pause=el('button','aster-film-pause','Pause');const mute=el('button','aster-film-mute','Mute');const cc=el('button','aster-film-cc','CC');const skip=el('button','aster-film-skip','Skip '+kind);const back=el('button','aster-film-back','Back');for(const x of [pause,mute,cc,skip,back])x.type='button';cc.hidden=!captions;cc.setAttribute('aria-label','Toggle English captions');cc.setAttribute('aria-pressed','false');bar.append(pause,mute,cc,skip,back);
 const status=el('p','aster-film-status','Preparing '+kind+'…');status.setAttribute('role','status');const recovery=el('div','aster-film-recovery'),explain=el('p','aster-film-recovery-text','The briefing video could not load. You can retry or continue with essential mission instructions.');explain.setAttribute('role','alert');const actions=el('div','aster-film-recovery-actions'),retry=el('button','aster-film-retry','Retry video'),proceed=el('button','aster-film-continue','Continue to mission');retry.type=proceed.type='button';actions.append(retry,proceed);recovery.append(explain,actions);recovery.hidden=true;panel.append(video,play,status,bar,recovery);root.body.append(panel);
 let callback=null,previousFocus=null,active=false,failed=false,attempt=0,timeout=null,inertBefore=[],panelInert=false;
 const lockPage=()=>{panelInert=!!panel.inert;panel.inert=false;inertBefore=[...root.body.children].filter(n=>n!==panel).map(n=>[n,!!n.inert]);for(const[n]of inertBefore)n.inert=true;};
 const unlockPage=()=>{for(const[n,old]of inertBefore)n.inert=old;inertBefore=[];panel.inert=panelInert;};
 const captionsOn=()=>video.textTracks?.[0]?.mode==='showing';
 const updateCC=()=>cc.setAttribute('aria-pressed',String(captionsOn()));
 function done(reason){
  if(!active)return;active=false;++attempt;clearTimeout(timeout);const next=callback;callback=null;
  panel.hidden=true;video.pause();video.removeAttribute('src');track.removeAttribute('src');video.preload='none';video.load();unlockPage();status.hidden=false;play.hidden=true;recovery.hidden=true;failed=false;
  previousFocus?.focus?.({preventScroll:true});next?.(reason);
 }
 function mediaFailure(){
  if(!active||failed)return;if(!recoverable){done('error');return}
  failed=true;++attempt;clearTimeout(timeout);video.pause();video.removeAttribute('src');video.preload='none';video.load();status.hidden=play.hidden=true;pause.hidden=mute.hidden=cc.hidden=skip.hidden=true;recovery.hidden=false;retry.focus({preventScroll:true});
 }
 function loadMedia(){
  failed=false;recovery.hidden=true;pause.hidden=mute.hidden=skip.hidden=false;cc.hidden=!captions;status.textContent='Preparing '+kind+'…';status.hidden=false;play.hidden=true;pause.textContent='Pause';if(captions)track.src=new URL(captions,root.baseURI).href;video.preload='auto';video.src=new URL(src,root.baseURI).href;updateCC();clearTimeout(timeout);timeout=setTimeout(()=>{if(active&&video.readyState<2)mediaFailure()},12000);void playNow();
 }
 retry.onclick=()=>{if(active&&failed){loadMedia();skip.focus({preventScroll:true})}};proceed.onclick=()=>done('error');
 async function playNow(){
  if(!active||failed)return;let a=++attempt;try{await video.play();if(a!==attempt||!active)return;play.hidden=true;status.hidden=true;pause.textContent='Pause'}catch(err){if(a!==attempt||!active)return;if(video.error||err?.name==='NotSupportedError'){mediaFailure();return}status.textContent='Tap Play to watch with sound.';status.hidden=false;play.hidden=false;pause.textContent='Play';play.focus({preventScroll:true})}
 }
 play.onclick=()=>void playNow();
 pause.onclick=()=>{if(!active)return;if(video.paused)void playNow();else{video.pause();pause.textContent='Play';play.hidden=false}};
 mute.onclick=()=>{if(!active)return;video.muted=!video.muted;mute.textContent=video.muted?'Unmute':'Mute';mute.setAttribute('aria-pressed',String(video.muted));mute.setAttribute('aria-label',video.muted?'Unmute '+kind+' film sound':'Mute '+kind+' film sound')};
 cc.onclick=()=>{if(!active||!video.textTracks[0])return;video.textTracks[0].mode=captionsOn()?'hidden':'showing';updateCC()};
 skip.onclick=()=>done('skip');back.onclick=()=>done('menu');
 video.addEventListener('ended',()=>done('finished'));video.addEventListener('error',mediaFailure);
 video.addEventListener('playing',()=>{if(failed)return;clearTimeout(timeout);status.hidden=true;play.hidden=true;pause.textContent='Pause'});
 video.addEventListener('waiting',()=>{if(active&&!failed){status.textContent='Buffering…';status.hidden=false;clearTimeout(timeout);timeout=setTimeout(()=>{if(active&&!failed&&video.readyState<3)mediaFailure()},15000)}});
 root.addEventListener('visibilitychange',()=>{if(root.hidden&&active&&!video.paused){video.pause();pause.textContent='Play';play.hidden=false;status.textContent='Film paused. Tap Play to continue.';status.hidden=false;}});
 video.addEventListener('loadedmetadata',()=>{if(active){try{video.textTracks[0].mode=defaultCaptions?'showing':'hidden'}catch{}updateCC()}});
 root.addEventListener('keydown',e=>{if(!active)return;if(e.code==='Escape'){e.preventDefault();e.stopPropagation();done('menu')}else if(e.code==='Space'&&!e.target.closest?.('button')){e.preventDefault();e.stopPropagation();pause.click()}else if(e.code==='Tab'){const buttons=(failed?[retry,proceed,back]:[play,pause,mute,cc,skip,back]).filter(x=>!x.hidden);let idx=buttons.indexOf(root.activeElement);if(e.shiftKey&&idx<=0){e.preventDefault();buttons.at(-1)?.focus()}else if(!e.shiftKey&&idx===buttons.length-1){e.preventDefault();buttons[0]?.focus()}}},true);
 return Object.freeze({get active(){return active},snapshot:()=>({active,failed,paused:video.paused,muted:video.muted,volume:video.volume,time:video.currentTime,duration:Number.isFinite(video.duration)?video.duration:null,readyState:video.readyState,source:video.getAttribute('src'),captions:captionsOn()}),show(cb){if(active)return false;active=true;callback=cb;previousFocus=root.activeElement;panel.hidden=false;lockPage();video.muted=false;video.defaultMuted=false;try{video.volume=1}catch{}mute.textContent='Mute';mute.setAttribute('aria-pressed','false');mute.setAttribute('aria-label','Mute '+kind+' film sound');loadMedia();skip.focus({preventScroll:true});return true},close:()=>done('menu')});
}
