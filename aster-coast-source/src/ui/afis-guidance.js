import {FRAME} from '../data/world-frame.js';
export const AFIS_VOICE_KEY='aster-coast-afis-voice';
const MODES=new Set(['off','radio','device']);
export function readAFISMode(storage){
 try{const mode=(storage??globalThis.localStorage)?.getItem(AFIS_VOICE_KEY);if(MODES.has(mode))return mode}catch{}
 return 'radio';
}
export function saveAFISMode(mode,storage){
 if(!MODES.has(mode))return false;
 try{(storage??globalThis.localStorage)?.setItem(AFIS_VOICE_KEY,mode)}catch{}
 return true;
}
const wrap=v=>((v%360)+360)%360;
const label=v=>String(wrap(Math.round(v))).padStart(3,'0')+'°T';
export function afisNavigation(state,airport){
 if(!state||!airport||![state.x,state.z,airport.x,airport.z].every(Number.isFinite))return null;
 const correction=Number.isFinite(state.trueHeadingDeg)&&Number.isFinite(state.heading)?state.trueHeadingDeg-state.heading*180/Math.PI:FRAME.headingCorrectionDeg;
 const dx=airport.x-state.x,dz=airport.z-state.z,range=Math.hypot(dx,dz)/1852;
 const bearing=range>=.1&&Number.isFinite(correction)?label(Math.atan2(dx,-dz)*180/Math.PI+correction):null;
 const runway=Number.isFinite(airport.heading)&&Number.isFinite(correction)?[label(airport.heading*180/Math.PI+correction),label(airport.heading*180/Math.PI+correction+180)]:null;
 return {rangeNm:range,bearing,runway,text:[range<.1?'At aerodrome':`${range.toFixed(1)} NM from aerodrome${bearing?' · bearing '+bearing:''}`,runway?'Runway axis '+runway.join(' / '):null,'Bearings approximate; check terrain and chart.'].filter(Boolean).join('\n')};
}
// The flight utility dock owns a single global mute; ATC respects it on every
// transmission. Unmuting does not replay the last report.
export function createFlightSoundToggle(audio,afis,chartPanel,root=document){
 const sound=root.createElement('button');sound.type='button';sound.id='sound-toggle';
 function present(enabled){sound.textContent=enabled?'MUTE':'UNMUTE';sound.title=enabled?'Mute all flight audio and ATC':'Unmute flight audio and ATC';sound.setAttribute('aria-label',enabled?'Mute audio':'Unmute audio');sound.setAttribute('aria-pressed',String(enabled))}
 const enabled=!!audio.info().enabled;present(enabled);afis.setSoundEnabled(enabled);chartPanel.prepend(sound);
 sound.addEventListener('click',event=>{const next=!audio.info().enabled;audio.setEnabled(next);afis.setSoundEnabled(next);present(next);if(next&&event.isTrusted)void audio.unlock()});
 return sound;
}

// Estimate a conservative level for the game's direct route, rather than
// showing an invented airport altitude. A bounded three-lane terrain sample
// is cached by the caller once per mission and destination. This is game-only
// guidance and deliberately does not alter flight commands or navigation.
export function routeTerrainLevel(from,to,terrainHeight){
 if(!from||!to||typeof terrainHeight!=='function'||![from.x,from.z,to.x,to.z].every(Number.isFinite))return null;
 const dx=to.x-from.x,dz=to.z-from.z,d=Math.hypot(dx,dz);
 if(d<1||d>100000)return null;
 const steps=Math.min(500,Math.max(1,Math.ceil(d/200))),nx=-dz/d,nz=dx/d;
 let peak=-Infinity;
 for(let i=0;i<=steps;i++)for(const lateral of [-200,0,200]){
  const q=i/steps,y=terrainHeight(from.x+dx*q+nx*lateral,from.z+dz*q+nz*lateral);
  if(!Number.isFinite(y))return null;peak=Math.max(peak,y);
 }
 return Math.max(1000,Math.ceil((Math.max(0,peak)+200)/30.48)*100);
}
const GROUND=new Set(['parked','taxi','takeoff','landed']);
export function routeGuidance(state,mission,target,{routeLevel=null,runwayAxis=null}={}){
 if(!state||!mission?.id||mission.id==='harbour-2'||!target||target.type==='stop'||![state.x,state.z,target.x,target.z].every(Number.isFinite))return null;
 const nav=afisNavigation(state,target);if(!nav?.bearing)return null;
 const departure=GROUND.has(state.phase),approach=!departure&&target.type==='airport'&&nav.rangeNm<=5;
 const stage=departure?'departure':approach?'approach':'cruise';
 const checkpoint=target.type==='checkpoint'&&!approach;
 const headingDigits=nav.bearing.slice(0,3);const level=checkpoint&&Number.isFinite(target.y)?Math.round(target.y/0.3048/100)*100:null;
 const text=stage==='departure'?'Departure information.':stage==='approach'?'Arrival information.':checkpoint?'Next checkpoint: '+(target.name??'waypoint')+'.':'En route.';
 const altitude=Number.isFinite(level)&&level>0&&level<50000?level:null;
 const suggested=!checkpoint&&stage!=='approach'&&Number.isFinite(routeLevel)&&routeLevel>=1000&&routeLevel<50000?routeLevel:null;
 const runway=stage==='approach'&&(nav.runway??runwayAxis);
 const axes=Array.isArray(runway)&&runway.length===2?runway:null;
 const suffix=altitude!==null?' Target checkpoint altitude '+altitude.toLocaleString('en-US')+' feet.':suggested!==null?' Suggested route level '+suggested.toLocaleString('en-US')+' ft after climb.':' Maintain a safe level once clear of terrain.';
 return {stage,key:mission.id+':'+stage+(stage==='cruise'?':'+(target.id??target.index??target.type):''),headingDigits,altitude,routeLevel:suggested,runwayAxis:axes,text:text+' Route bearing '+nav.bearing+'.'+(stage==='approach'?(axes?' Runway axis '+axes.join(' / ')+'.':''):suffix),voiceKeys:['guide-'+stage,'guide-bearing',...headingDigits.split('').map(d=>'guide-digit-'+d),'guide-degrees',...(stage==='approach'?[]:altitude!==null?['guide-altitude',...String(altitude).split('').map(d=>'guide-digit-'+d),'guide-feet']:['guide-level'])]};
}
