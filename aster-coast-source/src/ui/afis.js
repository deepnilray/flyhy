import {FRAME} from '../data/world-frame.js';
import './afis.css';
import {createAFISVoice} from './afis-voice.js';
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
 return {airport:a.id,service,pilot,response,weather,wind,runwayLength:Number.isFinite(a.runwayLength)?Math.round(a.runwayLength):null};
}
export function createAFIS({flight,missionRoute,onVoiceStatus=()=>{},chartPanel=document.querySelector('.flight-chart')}){
 const mapToggle=chartPanel?.querySelector('button[aria-label="Open flight chart"]');
 if(!chartPanel||!mapToggle)throw Error('AFIS needs the existing chart controls');
 const toggle=document.createElement('button');toggle.type='button';toggle.textContent='INFO';toggle.setAttribute('aria-label','Contact simulated aerodrome information');toggle.setAttribute('aria-expanded','false');
 const panel=document.createElement('aside');panel.className='chart-body afis-panel';panel.hidden=true;panel.setAttribute('aria-label','Simulated aerodrome information');
 const title=document.createElement('strong'),pilot=document.createElement('p'),info=document.createElement('p'),request=document.createElement('button'),notice=document.createElement('small'),voiceSelect=document.createElement('select'),voiceStatus=document.createElement('small'),actions=document.createElement('div');
 title.textContent='AERODROME INFO';info.textContent='Request aerodrome conditions.';info.setAttribute('aria-live','polite');request.type='button';request.textContent='REQUEST';request.setAttribute('aria-label','Request updated aerodrome information');request.title='Update interval: five seconds';notice.textContent='SIMULATED INFORMATION · TRAFFIC UNAVAILABLE';
 voiceSelect.setAttribute('aria-label','Simulated radio voice');voiceSelect.title='RADIO: Scottish radio voice. DEVICE: installed local voice without radio effects.';for(const [key,label]of [['off','VOICE OFF'],['radio','RADIO'],['device','DEVICE']]){const option=document.createElement('option');option.value=key;option.textContent=label;voiceSelect.append(option)}voiceStatus.hidden=true;voiceStatus.setAttribute('role','status');
 actions.className='afis-actions';actions.append(request,voiceSelect);panel.append(title,notice,actions,voiceStatus,pilot,info);chartPanel.insertBefore(toggle,mapToggle);chartPanel.append(panel);
 let state=null,environment=null,opened=false,last=-Infinity,currentReport=null;
 const voice=createAFISVoice({onStatus:status=>{onVoiceStatus(status==='speaking');voiceStatus.hidden=status!=='unavailable';voiceStatus.textContent=status==='unavailable'?'VOICE UNAVAILABLE · TEXT AVAILABLE':''}});
 function toggleVoice(){const mode=voiceSelect.value;if(mode==='off'){voice.setEnabled(false);return}voice.setMode(mode);voice.setEnabled(true);if(opened&&currentReport)voice.speak(currentReport)}
 function close(){opened=false;voice.cancel();panel.hidden=true;toggle.setAttribute('aria-expanded','false');toggle.textContent='INFO'}
 function transmit(){
  if(!state||performance.now()-last<5000)return;
  const r=informationReport(state,flight.airfields,missionRoute?.(),environment,flight.maritimeWeather?sample=>flight.maritimeWeather(sample,environment):undefined);
  if(!r)return;last=performance.now();currentReport=r;title.textContent=r.service;pilot.textContent='PILOT: '+r.pilot;info.textContent=r.response;voice.speak(r);
 }
 function clicked(){if(opened){close();return}if(mapToggle.getAttribute('aria-expanded')==='true')mapToggle.click();opened=true;panel.hidden=false;toggle.setAttribute('aria-expanded','true');toggle.textContent='CLOSE';transmit()}
 function mapClicked(){if(mapToggle.getAttribute('aria-expanded')==='true')close()}
 toggle.addEventListener('click',clicked);request.addEventListener('click',transmit);voiceSelect.addEventListener('change',toggleVoice);mapToggle.addEventListener('click',mapClicked);
 return{update(next,ms,env,{active=true}={}){state=next;environment=env;voice.setActive(active)},pause(){voice.setActive(false)},setSoundEnabled(enabled){voice.setAudible(enabled)},voiceInfo(){return voice.info()},reset(){close();voice.setActive(false);state=null;environment=null;currentReport=null;last=-Infinity;title.textContent='AERODROME INFO';pilot.textContent='';info.textContent='Request aerodrome conditions.'},dispose(){voice.dispose();mapToggle.removeEventListener('click',mapClicked);toggle.remove();panel.remove()}};
}
