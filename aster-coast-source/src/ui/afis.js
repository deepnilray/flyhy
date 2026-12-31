import {trafficReport} from '../core/traffic.js';
import {coastalWind} from '../core/coastal-weather.js';
import {FRAME} from '../data/world-frame.js';
import './afis.css';
import {createController,stationClips} from './radio-voice.js';
const GROUND=new Set(['parked','taxi','takeoff','landed']);
const WEATHER={clear:'Clear',overcast:'Overcast',rain:'Rain',snow:'Snow',maritime:'Maritime conditions',storm:'Heavy rain. Gusty wind. Runway lights at high intensity'};
const angular=(v)=>((v%360)+360)%360;
export function selectInformationAirport(state,airfields,missionRoute){
 if(!state||!Array.isArray(airfields))return null;
 const nearest=()=>airfields.reduce((best,a)=>!best||Math.hypot(a.x-state.x,a.z-state.z)<Math.hypot(best.x-state.x,best.z-state.z)?a:best,null);
 return (missionRoute?.direct||!GROUND.has(state.phase))&&missionRoute?.destination?airfields.find(a=>a.id===missionRoute.destination)??nearest():nearest();
}
// Native, Full and Accessible simulations use the same published
// game presets and oscillation frequencies used by the current flight solver.
// Maritime conditions use the exact shared spatial weather function instead.
const PRESET={clear:[0,0,0,0],overcast:[3,0,-1.5,.5],rain:[5,.1,-3,1],storm:[10,0,-6,3.2],snow:[4,-.1,-2,.8]};
export function informationWind(state,airport,weather,maritimeWeather){
 let w=null;
 if(weather==='maritime'&&typeof maritimeWeather==='function')w=maritimeWeather({...state,x:airport.x,z:airport.z})?.wind;
 else if(PRESET[weather]){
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
 const weather=environment?.weather??'clear',wind=environment?.stations?informationWind(state,a,'maritime',s=>({wind:coastalWind(s,environment.stations)})):informationWind(state,a,weather,maritimeWeather);
 // No runway designation, clearance, traffic availability, or instructions are
 // invented when these are not modeled and verified.
 const windText=wind?(wind.speedKnots<1?'Wind calm.':'Wind approximately '+String(wind.fromDeg===0?360:wind.fromDeg).padStart(3,'0')+' degrees, '+wind.speedKnots+' knots.'):null;
 const position=GROUND.has(state.phase)?'on the ground':Math.hypot(state.x-a.x,state.z-a.z)/1852<.1?'overhead':(Math.hypot(state.x-a.x,state.z-a.z)/1852).toFixed(1)+' NM away';
 const pilot=service+', Aster Coast, '+position+', request information.';
 const response=['Aster Coast, '+service+'.',environment?.source,WEATHER[weather]?WEATHER[weather]+'.':null,windText,Number.isFinite(a.runwayLength)?'Runway length '+Math.round(a.runwayLength)+' metres.':null].filter(Boolean).join(' ');
 return {airport:a.id,service,pilot,response,weather,wind};
}
export function createAFIS({flight,missionRoute,cue,chartPanel=document.querySelector('.flight-chart')}){
 const mapToggle=chartPanel?.querySelector('button[aria-label="Open flight chart"]');
 if(!chartPanel||!mapToggle)throw Error('AFIS needs the existing chart controls');
 const toggle=document.createElement('button');toggle.type='button';toggle.textContent='ATC';toggle.setAttribute('aria-label','Contact simulated aerodrome Information');toggle.setAttribute('aria-expanded','false');toggle.title='ATC radio and traffic';
 const panel=document.createElement('aside');panel.className='chart-body afis-panel';panel.hidden=true;panel.setAttribute('aria-label','Simulated aerodrome information');
 const title=document.createElement('strong'),pilot=document.createElement('p'),info=document.createElement('p'),request=document.createElement('button'),notice=document.createElement('small');
 title.textContent='AERODROME INFO';info.textContent='Request current information.';info.setAttribute('aria-live','polite');request.type='button';request.textContent='REQUEST';request.setAttribute('aria-label','Request updated aerodrome information');request.title='Request the current station report';const radio=createController({cue,status:s=>{notice.textContent='SIM · '+s}});
 radio.stop();
 function visibility(){if(document.hidden)radio.stop()}
 document.addEventListener('visibilitychange',visibility);
 const replay=document.createElement('button');replay.type='button';replay.textContent='REPLAY';replay.setAttribute('aria-label','Replay last radio response');
 let clips=[];
 const receive=()=>radio.play(info.textContent,clips);
 replay.addEventListener('click',receive);
 const traffic=document.createElement('button'),reply=document.createElement('button');
 traffic.type=reply.type='button';traffic.textContent='TRAFFIC';reply.textContent='REPORT IN SIGHT';reply.hidden=true;
 let contact=null;
 function acknowledge(){
  if(!contact)return;
  pilot.textContent='PILOT: '+contact.id+' in sight.';
  info.textContent='COAST CONTROL: Aster Coast, roger. Report any change.';
  reply.hidden=true;contact=null;clips=['roger'];receive();
 }
 function advisory(){
  if(!state)return;
  // Use the nearest circuit even when the flight plan targets a distant airport.
  const field=selectInformationAirport(state,flight.airfields,null);
  if(!field)return;
  const report=trafficReport(state,field);
  title.textContent='COAST CONTROL';pilot.textContent='PILOT: Request local traffic.';
  info.textContent=report.distance<11000?'CONTROL: '+report.text:'CONTROL: No simulated traffic within local coverage.';
  contact=report.distance<11000?report.other:null;reply.hidden=!contact;clips=[contact?'traffic':'outside'];receive();
 }
 traffic.addEventListener('click',advisory);reply.addEventListener('click',acknowledge);
 panel.append(title,notice,request,traffic,replay,pilot,info,reply);chartPanel.insertBefore(toggle,mapToggle);chartPanel.append(panel);
 let state=null,environment=null,opened=false,destinationCall=false;
 function close(){destinationCall=false;radio.stop();opened=false;panel.hidden=true;toggle.setAttribute('aria-expanded','false');toggle.textContent='ATC'}
 function transmit(){
  if(!state)return;
  const route=missionRoute?.();
  const r=informationReport(state,flight.airfields,destinationCall&&route?{...route,direct:true}:route,environment,flight.maritimeWeather?.bind(flight));
  if(!r)return;contact=null;reply.hidden=true;title.textContent=r.service;pilot.textContent='PILOT: '+r.pilot;info.textContent=r.response;clips=stationClips(r);receive();
 }
 function clicked(){if(opened){close();return}if(mapToggle.getAttribute('aria-expanded')==='true')mapToggle.click();opened=true;panel.hidden=false;toggle.setAttribute('aria-expanded','true');toggle.textContent='CLOSE';transmit()}
 function mapClicked(){if(mapToggle.getAttribute('aria-expanded')==='true')close()}
 toggle.addEventListener('click',clicked);request.addEventListener('click',transmit);mapToggle.addEventListener('click',mapClicked);
 return{contactDestination(){destinationCall=true;if(opened)transmit();else clicked()},setEnabled:radio.setEnabled,update(next,ms,env){state=next;environment=env},reset(){close();contact=null;reply.hidden=true;state=null;environment=null;title.textContent='AERODROME INFO';pilot.textContent='';info.textContent='Request current information.'},dispose(){radio.dispose();document.removeEventListener('visibilitychange',visibility);traffic.removeEventListener('click',advisory);reply.removeEventListener('click',acknowledge);mapToggle.removeEventListener('click',mapClicked);toggle.remove();panel.remove()}};
}
