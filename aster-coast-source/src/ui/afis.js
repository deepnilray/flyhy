import {FRAME} from '../data/world-frame.js';
import './afis.css';
import {createAFISVoice} from './afis-voice.js';
import {afisNavigation,readAFISMode,saveAFISMode,routeGuidance,routeTerrainLevel} from './afis-guidance.js';
const GROUND=new Set(['parked','taxi','takeoff','landed']);
const WEATHER={clear:'Clear',overcast:'Overcast',rain:'Rain',snow:'Snow',maritime:'Maritime conditions',storm:'Storm conditions'};
const angular=(v)=>((v%360)+360)%360;
export function selectInformationAirport(state,airfields,missionRoute){
 if(!state||!Array.isArray(airfields))return null;
 const nearest=()=>airfields.reduce((best,a)=>!best||Math.hypot(a.x-state.x,a.z-state.z)<Math.hypot(best.x-state.x,best.z-state.z)?a:best,null);
 return !GROUND.has(state.phase)&&missionRoute?.destination?airfields.find(a=>a.id===missionRoute.destination)??nearest():nearest();
}
// For the native and Full simulations only, these are the same published
// game presets and oscillation frequencies used by the current flight solver.
// Maritime conditions use the exact shared spatial weather function instead.
const PRESET={clear:[0,0,0,0],overcast:[3,0,-1.5,.5],rain:[5,.1,-3,1],snow:[4,-.1,-2,.8]};
export function informationWind(state,airport,weather,maritimeWeather){
 let w=null;
 if(weather==='maritime'&&typeof maritimeWeather==='function')w=maritimeWeather({...state,x:airport.x,z:airport.z,y:airport.height})?.wind;
 else if((state.fdmModel==='ac07-jsbsim'||state.physicsMode==='full')&&PRESET[weather]){
  const [wx,,wz,amp]=PRESET[weather],t=Number(state.time)||0;
  w={x:wx+amp*Math.sin(.37*t+airport.x*.0009),z:wz+.7*amp*Math.sin(.53*t+airport.z*.0006)};
 }
 if(!w||![w.x,w.z].every(Number.isFinite))return null;
 const speed=Math.hypot(w.x,w.z)*1.943844;
 const offset=Number.isFinite(state.trueHeadingDeg)&&Number.isFinite(state.heading)?state.trueHeadingDeg-state.heading*180/Math.PI:FRAME.headingCorrectionDeg;
 const from=angular(Math.atan2(-w.x,w.z)*180/Math.PI+offset);
 return {speedKnots:Math.round(speed),fromDeg:angular(Math.round(from/10)*10)};
}
export function informationReport(state,airfields,missionRoute,environment,maritimeWeather){
 const a=selectInformationAirport(state,airfields,missionRoute);
 if(!a)return null;
 const service=a.id==='airport'?'Helle Information':a.id==='leknes'?'Leknes Information':a.name+' Information';
 const weather=environment?.weather??'clear',wind=informationWind(state,a,weather,maritimeWeather);
 // No runway designation, clearance, traffic availability, or instructions are
 // invented when these are not modeled and verified.
 const windText=wind?(wind.speedKnots<1?'Wind calm.':'Wind approximately '+String(wind.fromDeg===0?360:wind.fromDeg).padStart(3,'0')+' degrees, '+wind.speedKnots+' knots.'):null;
 const position=GROUND.has(state.phase)?'on the ground':Math.hypot(state.x-a.x,state.z-a.z)/1852<.1?'overhead':(Math.hypot(state.x-a.x,state.z-a.z)/1852).toFixed(1)+' NM away';
 const pilot=service+', Aster Coast, '+position+', request information.';
 const response=['Aster Coast, '+service+'.',WEATHER[weather]?WEATHER[weather]+'.':null,windText,Number.isFinite(a.runwayLength)?'Runway length '+Math.round(a.runwayLength)+' metres.':null].filter(Boolean).join(' ');
 return {airport:a.id,service,pilot,response,weather,wind,navigation:afisNavigation(state,a),runwayLength:Number.isFinite(a.runwayLength)?Math.round(a.runwayLength):null};
}
export function createAFIS({flight,missionRoute,navigationTarget,onVoiceStatus=()=>{},chartPanel=document.querySelector('.flight-chart')}){
 const mapToggle=chartPanel?.querySelector('button[aria-label="Open flight chart"]');
 if(!chartPanel||!mapToggle)throw Error('AFIS needs the existing chart controls');
 const toggle=document.createElement('button');toggle.type='button';toggle.id='atc-info';toggle.textContent='ATC';toggle.title='Aerodrome information radio';toggle.setAttribute('aria-label','Open ATC aerodrome information');toggle.setAttribute('aria-expanded','false');
 const panel=document.createElement('aside');panel.className='chart-body afis-panel';panel.hidden=true;panel.setAttribute('aria-label','Aerodrome information');
 const title=document.createElement('strong'),pilot=document.createElement('p'),info=document.createElement('p'),request=document.createElement('button'),notice=document.createElement('small'),voiceSelect=document.createElement('select'),voiceStatus=document.createElement('small'),navigation=document.createElement('p'),actions=document.createElement('div');
 title.textContent='ATC · INFORMATION';info.textContent='Request aerodrome conditions.';info.setAttribute('aria-live','polite');request.type='button';request.textContent='REQUEST';request.setAttribute('aria-label','Request updated aerodrome information');request.title='Update interval: five seconds';notice.textContent='Air Traffic';notice.hidden=true;navigation.className='afis-navigation';navigation.hidden=true;
 voiceSelect.setAttribute('aria-label','ATC radio voice');voiceSelect.title='SCOTTISH: local recorded radio. DEVICE: installed local voice. OFF: text only.';for(const [key,label]of [['radio','SCOTTISH'],['device','DEVICE'],['off','VOICE OFF']]){const option=document.createElement('option');option.value=key;option.textContent=label;voiceSelect.append(option)}voiceStatus.hidden=true;voiceStatus.setAttribute('role','status');
 actions.className='afis-actions';actions.append(request,voiceSelect);panel.append(title,actions,voiceStatus,info,navigation);chartPanel.insertBefore(toggle,mapToggle);chartPanel.append(panel);const cue=document.createElement('p');cue.className='afis-auto-cue';cue.hidden=true;cue.setAttribute('role','status');chartPanel.append(cue);let cueUntil=0;
 let state=null,environment=null,opened=false,last=-Infinity,currentReport=null,automaticArmed=false,autoLast=-Infinity,autoCheck=-Infinity,lastActivityMs=null;const heard=new Set(),routeLevels=new Map();
 const voice=createAFISVoice({onStatus:status=>{lastActivityMs=performance.now();onVoiceStatus(status==='speaking');voiceStatus.hidden=status!=='unavailable';voiceStatus.textContent=status==='unavailable'?'Voice unavailable. Read the report below.':''}});
 function applyVoiceMode(mode){voiceSelect.value=mode;if(mode==='off')voice.setEnabled(false);else{voice.setMode(mode);voice.setEnabled(true)}}
 applyVoiceMode(readAFISMode());
 function toggleVoice(event){const mode=voiceSelect.value;if(!saveAFISMode(mode))return;applyVoiceMode(mode);if(mode!=='off'&&opened&&currentReport&&event?.isTrusted)voice.speak(currentReport)}
 function close(){opened=false;voice.cancel();panel.hidden=true;toggle.setAttribute('aria-expanded','false');toggle.textContent='ATC';toggle.setAttribute('aria-label','Open ATC aerodrome information')}
 function report(){
 const mission=missionRoute?.();const r=informationReport(state,flight.airfields,mission,environment,flight.maritimeWeather?sample=>flight.maritimeWeather(sample,environment):undefined);
 if(r&&mission?.id!=='harbour-2'){
  const target=navigationTarget?.();let routeLevel=null;
  if(mission?.id&&target?.type==='airport'){
   const key=mission.id+':'+mission.departure+':'+target.x+':'+target.z;
   if(!routeLevels.has(key)){
    const origin=flight.airfields.find(a=>a.id===mission.departure),sample=flight.campaignWorld?.()?.terrainHeight;
    routeLevels.set(key,routeTerrainLevel(origin,target,sample));
   }
   routeLevel=routeLevels.get(key);
  }
  r.guidance=routeGuidance(state,mission,target,{routeLevel,runwayAxis:r.navigation?.runway});
 }return r;
 }
 function present(r){title.textContent=r.service;pilot.textContent='PILOT: '+r.pilot;info.textContent=r.response.replace('Aster Coast, '+r.service+'. ','');navigation.hidden=!r.navigation&&!r.guidance;navigation.textContent=[r.navigation?.text,r.guidance?.text].filter(Boolean).join('\n');currentReport=r;}
 function automatic(ms){
 if(!automaticArmed||!voice.info().active||voice.info().speaking||!state||!Number.isFinite(ms)||ms-autoLast<24000||ms-autoCheck<1000)return;autoCheck=ms;
 const r=report();if(!r)return;const mission=missionRoute?.();const key=r.guidance?.key??(mission?.id??'free')+':info:'+(GROUND.has(state.phase)?'ground':'airborne');
 if(heard.has(key))return;heard.add(key);autoLast=ms;last=performance.now();lastActivityMs=last;present(r);
 // Text and automatic radio remain available without opening the chart panel.
 // A single quiet status cue is shown only on a new call; no repeating chatter.
 cue.textContent=r.guidance?.text??r.response;cue.hidden=false;cueUntil=ms+12000;voice.speak(r);
 }
 function transmit(event){
  if(!state||performance.now()-last<5000)return;
  const r=report();if(!r)return;last=performance.now();lastActivityMs=last;present(r);if(event?.isTrusted)voice.speak(r);
 }
 function clicked(event){if(opened){close();return}if(mapToggle.getAttribute('aria-expanded')==='true')mapToggle.click();opened=true;panel.hidden=false;toggle.setAttribute('aria-expanded','true');toggle.textContent='CLOSE';toggle.setAttribute('aria-label','Close ATC aerodrome information');transmit(event)}
 function mapClicked(){if(mapToggle.getAttribute('aria-expanded')==='true')close()}
 toggle.addEventListener('click',clicked);request.addEventListener('click',transmit);voiceSelect.addEventListener('change',toggleVoice);mapToggle.addEventListener('click',mapClicked);
 return{armAutomatic(){automaticArmed=true},update(next,ms,env,{active=true}={}){state=next;environment=env;voice.setActive(active);if(!active||ms>=cueUntil)cue.hidden=true;if(active)automatic(ms)},pause(){voice.setActive(false);cue.hidden=true},setSoundEnabled(enabled){voice.setAudible(enabled)},voiceInfo(){const current=voice.info();return {...current,preference:voiceSelect.value,radioBusy:current.speaking,lastActivityMs}},reset(){close();voice.setActive(false);heard.clear();routeLevels.clear();autoLast=-Infinity;autoCheck=-Infinity;cue.hidden=true;cueUntil=0;state=null;environment=null;currentReport=null;last=-Infinity;title.textContent='ATC · INFORMATION';pilot.textContent='';info.textContent='Request aerodrome conditions.';navigation.hidden=true;navigation.textContent=''},dispose(){voice.dispose();mapToggle.removeEventListener('click',mapClicked);toggle.remove();panel.remove();cue.remove()}};
}
