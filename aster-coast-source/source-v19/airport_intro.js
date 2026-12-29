// Optional fictional pre-flight intro, grounded in the mapped actual HelIe apron.
// No aviation instructions; this is game UI. Existing approved cast animation unchanged.
import * as T from './vendor/three.module.min.js';
export const STORY=[
 {who:'Mara Chen',line:'Welcome to Svolvær Helle. Your next flight takes you above the Lofoten coast.',secs:4.3,offset:[-95.40,1.61,-267.30],target:[-98.45,.66,-266.60]},
 {who:'Rafi Mensah',line:'Choose your aircraft and check the game controls before departure.',secs:4.6,offset:[-95.30,1.61,-260.20],target:[-98.5,.74,-259.0]},
 {who:'Mara Chen',line:'You can follow the suggested route or explore freely. Enjoy the flight.',secs:5.1,offset:[-95.70,1.59,-264.8],target:[-98.45,.69,-266.60]}
];
export function makeAirportIntro({apron,getCast,valid=()=>true,effectTier=q=>q,beforeFrame=()=>{},onFinish=()=>{}}){
 let index=0,elapsed=0,active=false,done=false,overlay=null,oldFocus=null,skip=null,advance=null,activeCamera=null,oldFov=null,oldZoom=null,cast=null;const pos=new T.Vector3(),target=new T.Vector3();
 const enabled=!!apron&&STORY.every(s=>[s.offset,s.target].every(([x,,z])=>Number.isFinite(apron.at(x,z))&&valid(x,z)));
 const dismiss=()=>{if(!active)return;active=false;done=true;if(cast)cast.root.visible=false;if(activeCamera&&oldFov!==null){activeCamera.fov=oldFov;activeCamera.zoom=oldZoom;activeCamera.updateProjectionMatrix()}activeCamera=null;oldFov=oldZoom=null;overlay?.remove();overlay=null;document.removeEventListener('keydown',key,true);onFinish();oldFocus?.focus?.()};
 function next(){if(++index>=STORY.length){dismiss();return}elapsed=0;refresh()}
 function key(e){if(!active)return;if(e.code==='Escape'){e.preventDefault();e.stopImmediatePropagation();dismiss()}else if(e.code==='Enter'||e.code==='Space'){e.preventDefault();e.stopImmediatePropagation();next()}}
 function refresh(){if(!overlay)return;overlay.querySelector('[data-who]').textContent=STORY[index].who;overlay.querySelector('[data-line]').textContent=STORY[index].line;overlay.querySelector('[data-progress]').textContent=(index+1)+' / '+STORY.length;advance.textContent=index===STORY.length-1?'READY TO FLY':'CONTINUE';}
 function play(){if(active||!enabled)return false;try{cast=cast||getCast();if(!cast)return false;}catch(e){console.warn('Optional briefing unavailable:',e.message);return false}
 cast.root.visible=true;index=0;elapsed=0;active=true;done=false;oldFocus=document.activeElement;overlay=document.createElement('section');overlay.setAttribute('role','dialog');overlay.setAttribute('aria-label','Optional in-game airfield introduction');overlay.style.cssText='position:fixed;z-index:60;left:0;right:0;bottom:0;padding:24px max(20px,env(safe-area-inset-left)) calc(24px + env(safe-area-inset-bottom));background:linear-gradient(transparent,rgba(7,13,21,.95) 45%);color:#f4f2e9;font:16px/1.4 Arial;';
 overlay.innerHTML='<div style="max-width:800px;margin:auto"><div style="font-size:11px;letter-spacing:.14em;color:#e2b96c">SVOLVÆR HELLE / SIMULATOR BRIEFING / <span data-progress></span></div><h2 data-who style="font-size:18px;margin:7px 0 2px"></h2><p data-line aria-live="polite" style="margin:0 0 12px;font-size:clamp(16px,3vw,21px)"></p><div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap"><button data-skip style="min-height:44px;padding:10px 16px;background:#293743;color:#fff;border:1px solid #91a0aa;font-weight:bold">SKIP INTRO</button><button data-next style="min-height:44px;padding:10px 16px;background:#e2b96c;color:#191d22;border:0;font-weight:bold">CONTINUE</button></div></div>';
 document.body.append(overlay);skip=overlay.querySelector('[data-skip]');advance=overlay.querySelector('[data-next]');skip.onclick=dismiss;advance.onclick=next;document.addEventListener('keydown',key,true);refresh();skip.focus();return true;}
 function frame(dt,camera,renderer,scene,quality='high'){
  if(!active)return false;if(activeCamera!==camera){activeCamera=camera;oldFov=camera.fov;oldZoom=camera.zoom;camera.zoom=1;camera.fov=innerWidth/innerHeight<.8?61:49;camera.updateProjectionMatrix()}
  elapsed+=Math.min(dt,.1);let s=STORY[index];if(elapsed>=s.secs){next();if(!active)return false;s=STORY[index];}
  let [x,y,z]=s.offset;z+=Math.sin(elapsed*.15)*.20;pos.set(x,apron.at(x,z)+y,z);
  let [tx,ty,tz]=s.target;target.set(tx,apron.at(tx,tz)+ty,tz);camera.position.copy(pos);camera.up.set(0,1,0);camera.lookAt(target);cast.update(elapsed+index*6,camera.position,effectTier(quality),true);beforeFrame(camera,Math.min(dt,.1),quality);renderer.render(scene,camera);return true;
 }
 function finish(){dismiss();document.removeEventListener('keydown',key,true);}
 return{play,frame,finish,get enabled(){return enabled},get active(){return active},get done(){return done},get index(){return index}};
}
