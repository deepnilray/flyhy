import './story-ui.css';
import {playerNotice} from './player-copy.js';

function el(tag, attrs={}, text=''){
 const n=document.createElement(tag);for(const [k,v] of Object.entries(attrs)){if(k==='class')n.className=v;else n.setAttribute(k,v)}
 if(text)n.textContent=text;return n
}
const put=(node,value)=>{const next=String(value??'');if(node.textContent!==next)node.textContent=next};
export function createStoryUI({engine,store,flight,root=document,defaultStory=true,onMode=()=>{},onReturn=()=>{},onResume=()=>{},onRestart=()=>{},onAbandon=()=>{}}){
 const launch=root.querySelector('.launch'), start=root.querySelector('#start'), setup=root.querySelector('.setup');
 const aircraft=root.querySelector('#aircraft'),departure=root.querySelector('#departure');
 const view=root.querySelector('#camera');
 const mode=el('fieldset',{class:'story-mode-selector'});mode.append(el('legend',{class:'visually-hidden'},'Play mode'));
 const storyButton=el('button',{type:'button',id:'story-mode',class:'story-mode-btn'},'STORY'),freeButton=el('button',{type:'button',id:'free-mode',class:'story-mode-btn'},'FREE FLIGHT');
 mode.append(storyButton,freeButton);
 const briefing=el('section',{class:'story-briefing',id:'story-briefing','aria-label':'Current story mission'});
 const day=el('div',{class:'story-day',id:'story-day'}),title=el('h1',{id:'story-title'}),route=el('p',{class:'story-route',id:'story-route'}),cargo=el('p',{class:'story-cargo',id:'story-cargo'});
 const teaser=el('p',{class:'story-teaser',id:'story-teaser'}),detail=el('details',{class:'story-detail'}),detailSummary=el('summary',{},'Full briefing'),scene=el('p',{id:'story-scene'}),dispatch=el('p',{id:'story-dispatch'}),decision=el('p',{id:'story-decision'}),memory=el('p',{class:'story-memory',id:'story-memory'});
 detail.append(detailSummary,scene,dispatch,decision,memory);
 const handover=el('p',{class:'story-handover',id:'story-handover'}),reason=el('p',{class:'story-reason',id:'story-reason','role':'status'});
 briefing.append(day,title,route,cargo,teaser,detail,handover,reason);
 const saveStatus=el('p',{class:'story-save-notice',id:'story-save-notice','role':'status'});
 launch.insertBefore(mode,setup);launch.insertBefore(briefing,setup);launch.insertBefore(saveStatus,setup);
 const returnButton=el('button',{type:'button',id:'story-return'},'MENU');
 root.querySelector('.flight-actions').append(returnButton);
 const pauseMenu=el('dialog',{class:'flight-pause-menu',id:'flight-pause-menu','aria-labelledby':'flight-pause-title','aria-describedby':'flight-pause-info'});
 const pauseTitle=el('h2',{id:'flight-pause-title'},'FLIGHT PAUSED'),pauseInfo=el('p',{id:'flight-pause-info'},'Flight progress is retained.');
 const resume=el('button',{type:'button',id:'resume-flight'},'RESUME FLIGHT'),restart=el('button',{type:'button',id:'restart-flight'},'RESTART FLIGHT'),abandon=el('button',{type:'button',id:'abandon-flight'},'RETURN TO TITLE');
 const cancelAction=el('button',{type:'button',id:'cancel-flight-action'},'CANCEL');
 pauseMenu.append(pauseTitle,pauseInfo,resume,restart,abandon,cancelAction);root.body.append(pauseMenu);
 let confirmAction=null;
 function setPauseMenu(on,action=null){
  confirmAction=action;
  if(action)pauseMenu.dataset.confirm=action;
  else delete pauseMenu.dataset.confirm;
  restart.hidden=action==='abandon';
  abandon.hidden=action==='restart';
  cancelAction.hidden=!action;
  put(pauseTitle,action==='restart'?'Restart flight?':action==='abandon'?'Return to title?':'Flight paused');
  put(pauseInfo,action==='restart'?'You’ll lose this flight’s progress and start again at departure.':action==='abandon'?'You’ll lose this flight’s progress and return to the title screen.':'Your flight will resume from this exact point.');
  put(restart,action==='restart'?'CONFIRM RESTART':'RESTART FLIGHT');
  put(abandon,action==='abandon'?'CONFIRM RETURN':'RETURN TO TITLE');
  if(on){
   if(!pauseMenu.open)pauseMenu.showModal();
   (action?cancelAction:resume).focus();
  }else if(pauseMenu.open)pauseMenu.close();
 }
 function cancelConfirmation(){
  const previous=confirmAction==='restart'?restart:abandon;
  setPauseMenu(true);
  previous.focus();
 }
 cancelAction.addEventListener('click',cancelConfirmation);
 resume.addEventListener('click',()=>onResume());
 restart.addEventListener('click',()=>{if(confirmAction==='restart')onRestart();else setPauseMenu(true,'restart')});
 abandon.addEventListener('click',()=>{if(confirmAction==='abandon')onAbandon();else setPauseMenu(true,'abandon')});
 pauseMenu.addEventListener('cancel',e=>{e.preventDefault();if(confirmAction)cancelConfirmation();else onResume()});

 const cue=el('aside',{class:'story-cue',id:'story-cue','aria-label':'Mission navigation'});
 const cueLine=el('strong',{id:'story-cue-route'}),cueInfo=el('span',{id:'story-cue-info'});
 cue.append(cueLine,cueInfo);root.body.append(cue);cue.hidden=true;
 let story=defaultStory,running=false,lastMission='';
 // Concorde is an airborne-only arcade profile. Keep the preflight controls
 // truthful before preview/spawn instead of silently overriding the selection.
 const simulation=root.getElementById('flight-mode');
 const accessibleOption=simulation.querySelector('[value=accessible]');
 const accessibleLabel=accessibleOption.textContent;
 // Each tab owns its choices for the current menu session. When Concorde
 // forces Arcade and a coastal start, retain the underlying prop/jet setup.
 const choices=()=>({aircraft:aircraft.value,departure:departure.value,mode:simulation.value});
 let preferredFree=choices(),preferredStory=null,concordeConfigured=false,conventionalChoice=null;
 function syncAircraftChoices(){
  const concorde=!story&&aircraft.value==='concorde';
  if(concorde&&!concordeConfigured){
   conventionalChoice={departure:departure.value,mode:simulation.value};
   departure.value='coast';simulation.value='accessible';
  }else if(!concorde&&concordeConfigured&&conventionalChoice){
   departure.value=conventionalChoice.departure;simulation.value=conventionalChoice.mode;
  }
  concordeConfigured=concorde;
  departure.disabled=concorde;simulation.disabled=concorde;
  departure.title=concorde?'Concorde departs from an airborne start':'';
  simulation.title=concorde?'Concorde is available in Arcade mode only':'';
  accessibleOption.textContent=concorde?'Arcade':accessibleLabel;
 }

 function notice(message){put(saveStatus,playerNotice(message));saveStatus.hidden=!message}
 function setMode(next,notify=true){
  if(running)return;
  if(next!==story){
   if(story)preferredStory=choices();
   else preferredFree=concordeConfigured?{...conventionalChoice,aircraft:'concorde'}:choices();
   const selected=next?preferredStory:preferredFree;
   concordeConfigured=false;
   conventionalChoice=null;
   if(selected){
    aircraft.value=selected.aircraft;
    departure.value=selected.departure;
    simulation.value=selected.mode;
   }else if(next)simulation.value=preferredFree.mode;
   aircraft.disabled=false;
  }
  story=next;
  root.body.dataset.playMode=story?'story':'free';
  storyButton.setAttribute('aria-pressed',String(story));freeButton.setAttribute('aria-pressed',String(!story));
  briefing.hidden=!story;departure.closest('label').hidden=story;for(const id of ['weather-choice','light-choice']){const option=root.getElementById(id);if(option)option.hidden=story;}
  aircraft.querySelector('[value=concorde]').disabled=story;
  if(story&&aircraft.value==='concorde')aircraft.value='prop';
  updateMenu();
  if(notify)onMode(story);
 }
 function updateMenu(){
  syncAircraftChoices();
  if(!story){if(!running)start.textContent='TAKE FLIGHT';return}
  const s=store.state,m=engine.currentMission(s);
  if(!m)return;
  const complete=['day-complete','leg-complete','finished'].includes(s.status);
  put(day,'DAY '+m.day+' / '+m.totalDays+'  ·  LEG '+m.legNumber+' / '+m.legCount+'  ·  '+s.completed.length+' / '+engine.legs.length+' deliveries');
  put(title,m.title);put(route,m.from.icao+'  →  '+m.to.icao+'  ·  '+Math.round(m.distance/1000)+' KM');
  put(cargo,m.cargo+' · '+({maritime:'COASTAL WEATHER',overcast:'OVERCAST',clear:'CLEAR',rain:'RAIN',snow:'SNOW',storm:'STORM'}[m.weather]??m.weather.toUpperCase()));
  teaser.hidden=complete;put(teaser,complete?'':m.dispatcher+' · '+m.dispatch);
  put(scene,complete?m.arrival:m.story);
  put(dispatch,complete?m.handoverWho+': '+m.handoverLine:m.dispatcher+': '+m.dispatch);
  put(decision,complete?m.routeOutcome:m.decision);put(memory,m.memory);
  memory.hidden=!m.memory;decision.hidden=!decision.textContent;
  handover.hidden=!complete;put(handover,complete?m.handoverWho+' · '+m.handoverLine:'');
  const msg=s.status==='failed'?s.reason:s.resumeNotice;
  reason.hidden=!msg;put(reason,playerNotice(msg));
  detailSummary.textContent=complete?'Handover':'Full briefing';
  if(m.id!==lastMission){detail.open=false;aircraft.value=m.recommendedAircraft;lastMission=m.id}
  aircraft.disabled=complete;
  if(!running){
   const pending=store.pendingArrival?.();
   start.textContent=pending?(s.status==='finished'?'RESUME EPILOGUE':'RESUME HANDOVER'):({ready:'BEGIN SORTIE',active:'RESUME STORY',failed:'RETRY SORTIE','day-complete':'NEXT DAY','leg-complete':'NEXT LEG',finished:'RESTART STORY'})[s.status];
  }
 }
 function setRunning(value){
  running=value;cue.hidden=!running||!story;
  view.disabled=story&&running;view.hidden=story&&running;
  if(!running){aircraft.disabled=false;updateMenu()}
 }
 function observe(state){
  if(!running||!story)return;
  const m=engine.currentMission(store.state),target=engine.navigationTarget(store.state,state);
  if(!m||!target)return;
  const a=flight.worldToProjected(state.x,state.z),b=flight.worldToProjected(target.x,target.z);
  const east=(b.east??b.e)-(a.east??a.e),north=(b.north??b.n)-(a.north??a.n);
  const bearing=Math.round((Math.atan2(east,north)*180/Math.PI+360)%360)%360;
  put(cueLine,m.to.icao+' · '+(target.d/1000).toFixed(1)+' km');
  put(cueInfo,target.type==='stop'?'BRAKE UNTIL STOPPED':String(Number.isFinite(bearing)?bearing:0).padStart(3,'0')+'° · DAY '+m.day);
 }
 aircraft.addEventListener('change',syncAircraftChoices);
 storyButton.addEventListener('click',()=>setMode(true));freeButton.addEventListener('click',()=>setMode(false));
 returnButton.addEventListener('click',()=>onReturn());
 setMode(defaultStory,false);
 return Object.freeze({get story(){return story},setMode,notice,updateMenu,setRunning,observe,setPauseMenu});
}
