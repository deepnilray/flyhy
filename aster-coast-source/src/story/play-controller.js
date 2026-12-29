import {createOfflineStory} from './offline-story.js';
import {createLastLightHistory,recoverLegacyEpilogue} from './last-light.js';
import {createOpeningFilm} from './opening-film.js';
import {openingFilm} from './offline-media.js';
import {createCampaignEngine} from './campaign-engine.js';
import {createCampaignStore} from './campaign-storage.js';
import {createJournal} from './journal.js';
import {createStoryUI} from '../ui/story-ui.js';

export function createPlayController({flight,root=document,query=new URLSearchParams(location.search),onStart=()=>{}}){
 const engine=createCampaignEngine(flight.campaignWorld());
 let scenePlayed=null;
 let ui,session,current=null,active=false,restartArmed=false,busy=false,pendingNotice='',transientNotice=false;
 const notice=(m,temporary=false)=>{pendingNotice=m;transientNotice=temporary;ui?.notice(m)};
 const local=(()=>{try{return globalThis.localStorage}catch{return null}})();
 const store=createCampaignStore({engine,storage:local,onNotice:notice});
 // A temporary run must not replace the choices of an unreadable save.
 const storyStorage=local&&{
  getItem:key=>local.getItem(key),
  setItem(key,value){
   if(!store.persistent)throw Error('This story is stored only in memory');
   local.setItem(key,value);
  }
 };
 const history=createLastLightHistory(storyStorage),scenes=createOfflineStory(root,history,completeHandover);
 const film=openingFilm?createOpeningFilm(root,openingFilm):null,filmKey='aster-coast-opening-film-recovered-v1';
 let filmPlayed=false,filmWatched=false;try{const f=local?.getItem(filmKey);filmPlayed=f==='watched'||f==='skipped';filmWatched=f==='watched'}catch{}
 const freeze=()=>session?.suspendPresentation(true),release=()=>session?.suspendPresentation(false);
 const recoverFinale=()=>recoverLegacyEpilogue(history,store.state,engine.legs.length);recoverFinale();
 const journal=createJournal({placeCount:flight.points().length,storage:local,onNotice:notice});
 const $=id=>root.getElementById(id);
 const mode=()=>$('flight-mode').value;
 const isJsb=()=>!ui.story&&$('aircraft').value==='prop'&&$('fdm-engine').value==='jsbsim';
 function limitFdm(){const ok=!ui.story&&$('aircraft').value==='prop';$('fdm-choice').hidden=!ok;$('fdm-engine').disabled=!ok;const aok=isJsb();for(const o of $('departure').querySelectorAll('[data-ac07-approach]')){o.hidden=!aok;o.disabled=!aok}if(!aok&&$('departure').value.startsWith('approach-'))$('departure').value='airport'}
 let generation=0,away=false;
 // A receipt and its outstanding handover share one campaign write. Only
 // leaving the transcript deliberately may advance the saved story.
 function completeHandover(mission){
  const s=store.state;
  if(!store.owned||!store.check()||s.pendingArrival!==mission.id)return false;
  s.pendingArrival=null;
  return store.save();
 }
 function showHandover(){
  const mission=engine.currentMission(store.state);
  if(away||!store.owned||!store.check()||mission?.id!==store.state.pendingArrival||!freeze())return false;
  return scenes.arrival(mission,session,reason=>{
   if(reason!=='menu'&&store.state.pendingArrival)completeHandover(mission);
   store.relinquish();void preview();
  });
 }
 function menu(){
  recoverFinale();ui.updateMenu();
  if(ui.story&&store.state.status==='finished'&&!store.state.pendingArrival&&history.epilogueStatus()==='pending')$('start').textContent='RESUME EPILOGUE';
 }
 function freeChoice(){const aircraft=$('aircraft').value;return {departure:$('departure').value,aircraft,mode:aircraft==='concorde'?'accessible':mode(),fdm:isJsb()?'jsbsim':null,weather:$('weather-select')?.value??'clear',light:$('light-select')?.value??'day'}}
 function missionChoice(){const mission=engine.currentMission(store.state);const aircraft=mission.allowedAircraft.includes($('aircraft').value)?$('aircraft').value:mission.recommendedAircraft;return {departure:mission.departure,aircraft,mode:mode(),fdm:aircraft==='prop'?'jsbsim':null,weather:mission.weather,light:mission.light}}
 const choice=()=>ui.story?missionChoice():freeChoice();
 const choiceKey=()=>JSON.stringify([ui.story,choice()]);
 const makeState=async opts=>{await session?.prepareAircraft?.(opts.aircraft);const f=opts.fdm==='jsbsim'?await flight.spawnAc07(opts):flight.spawn(opts);f.cam='cockpit';f.zoom=1;return f};
 const env=opts=>({weather:opts.weather??'clear',light:opts.light??'day'});
 async function preview(){
  limitFdm();if(away||!session||active||busy||scenes.active||film?.active)return;
  // The renderer already drew a static initial preview; no continuous world on menus.
  freeze();menu();$('start').disabled=false;ui.notice(pendingNotice);
 }
 function stop(outcome='ended'){
  if(current&&active)journal.finalize(current,outcome);
  active=false;session?.stop();freeze();ui.setRunning(false);
 }
 function campaignReturn(retry=false){
  if(!active)return;
  if(ui.story&&store.owned&&store.state.status==='active'&&store.check()){
   engine.resetSortie(store.state);store.save();
  }
  stop();
  // Releasing and requesting the same ifAvailable lock in a single click
  // can reject our own reset. Keep ownership across the parked respawn.
  if(retry&&store.owned&&store.check()&&store.state.status==='ready'){
   void start();return;
  }
  if(store.owned)store.relinquish();void preview();
 }
 async function start(){
  if(away||!session||active||busy||scenes.active||film?.active)return;
  if(transientNotice)notice('');
  // Unlock aircraft audio only on the actual flight-launch gesture, not
  // title/story/film/next-day/epilogue clicks. Keep the gesture synchronous
  // before Web Locks; the approved film has its own native video audio.
  const audioMission=engine.currentMission(store.state),audioStatus=store.state.status;
  const startsFlight=!ui.story||(['ready','failed','active'].includes(audioStatus)&&audioMission&&scenePlayed===audioMission.id&&(!film||filmPlayed));
  if(startsFlight)try{onStart()}catch{}
  const token=++generation,initialKey=choiceKey(),initialStory=store.state;
  const stale=()=>away||token!==generation||choiceKey()!==initialKey||store.state!==initialStory;
  busy=true;$('start').disabled=true;
  try{
   if(!ui.story){
    const opts=freeChoice(),next=await makeState(opts);
    if(stale()){flight.disposeState(next);return}
    launch(next,opts);return;
   }
   recoverFinale();
   const s=store.state,pending=engine.currentMission(s);
   if(s.status==='finished'&&!s.pendingArrival&&history.epilogueStatus()!=='pending'&&!restartArmed){
    restartArmed=true;notice('Restart clears the saved story. Select RESTART STORY once more to confirm.',true);return;
   }
   // Hold the same lease through dialogue, aircraft loading and flight.
   if(!await store.acquire()||stale()||!store.check())return;
   if(s.pendingArrival){
    if(!showHandover())throw Error('Saved handover could not be resumed');
    return;
   }
   if(s.status==='finished'){
    if(history.epilogueStatus()==='pending'){
     if(pending?.id!=='harbour-2'||!freeze()||!scenes.resumeEpilogue(pending,session,()=>{store.relinquish();void preview()}))
      throw Error('Saved epilogue could not be resumed');
     return;
    }
    if(!restartArmed||!store.restart())return;
    restartArmed=false;scenePlayed=null;history.reset();filmPlayed=filmWatched=false;
    if(store.persistent)try{local?.removeItem(filmKey)}catch{}
    notice('');return;
   }
   if(s.status==='day-complete'||s.status==='leg-complete'){
    if(s.status==='day-complete'?engine.continueDay(s):engine.continueLeg(s)){
     scenePlayed=null;store.save();
    }
    return;
   }
   const resume=result=>{
    if(result==='menu'||stale()||!store.owned||!store.check()){
     scenePlayed=null;store.relinquish();void preview();return;
    }
    void start();
   };
   if(pending?.id==='letters-1'&&film&&!filmPlayed&&freeze()){
    const opened=film.show(result=>{
     if(result!=='menu'){
      filmPlayed=true;filmWatched=result==='finished';
      if(result!=='error')try{if(store.persistent)local?.setItem(filmKey,filmWatched?'watched':'skipped')}catch{}
      else notice('Opening film unavailable. Continuing with the story transcript.');
     }
     resume(result);
    });
    if(opened)return;
   }
   if(scenePlayed!==pending.id){
    if(!freeze()||!scenes.opening(pending,session,result=>{scenePlayed=pending.id;resume(result)},{brief:filmWatched}))
     throw Error('Story briefing could not be shown');
    return;
   }
   // A failed download or a stale choice must never count as an attempt.
   const opts=missionChoice(),next=await makeState(opts);
   if(stale()||!store.owned||!store.check()){flight.disposeState(next);return}
   if(s.status==='active')engine.resetSortie(s);
   if(!engine.startSortie(s,{aircraft:opts.aircraft})){flight.disposeState(next);return}
   const observed=engine.updateSortie(s,next);
   if(!store.save()||observed.failed){flight.disposeState(next);return}
   launch(next,opts);
  }catch(err){notice('Sortie could not start: '+String(err?.message||err),true);if(active)stop()}
  finally{
   busy=false;$('start').disabled=false;
   if(!active&&!scenes.active&&!film?.active){store.relinquish();void preview()}
  }
 }
 function launch(next,opts){
  current=next;release();session.setEnvironment(env(opts));session.reset(current);
  journal.start();active=true;ui.setRunning(true);ui.observe(current);session.start();
 }
 function observe(state){
  current=state;if(!active)return;
  journal.observe(state);
  if(ui.story){
   const result=engine.updateSortie(store.state,state);
   if(result.legCompleted||result.failed){
    if(result.legCompleted)store.state.pendingArrival=result.record.id;
    const saved=store.save();
    if(!saved)notice('This sortie could not be saved because the stored story changed.');
    stop(result.legCompleted?'landed':state.phase==='crashed'?'crashed':'ended');
    if(result.legCompleted&&saved){
     queueMicrotask(()=>{
      try{if(showHandover())return}catch{notice('Resume the saved handover from the menu.')}
      store.relinquish();void preview();
     });
    }else{store.relinquish();void preview()}
    return;
   }
   ui.observe(state,result.checkpoint);
  }else if(state.phase==='crashed'){journal.finalize(state,'crashed')}
  else if(state.phase==='landed'&&state.speed<.1)journal.finalize(state,'landed');
 }
 async function reset(){
  if(!active||busy)return;
  if(ui.story)campaignReturn(true);
  else{busy=true;const old=current,wasPaused=session.snapshot().paused;if(!wasPaused)session.togglePause();try{const opts=freeChoice(),next=await makeState(opts);if(!active){flight.disposeState(next);return}journal.finalize(old);current=next;journal.start();session.reset(current);if(!wasPaused)session.togglePause()}catch(e){notice('Reset failed: '+e.message)}finally{busy=false}}
 }
 const defaultStory=query.get('play')==='story'||(!query.has('play')&&!query.has('departure')&&!query.has('aircraft')&&!query.has('mode'));
 ui=createStoryUI({engine,store,flight,root,defaultStory,onMode:()=>{if(transientNotice)notice('');++generation;scenePlayed=null;restartArmed=false;ui.updateMenu();preview()},onReturn:campaignReturn});
 if(pendingNotice)ui.notice(pendingNotice);else ui.notice('');
 const changed=()=>{
  if(store.owned&&store.check())return;
  ++generation;scenePlayed=null;restartArmed=false;
  if(scenes.active)scenes.close();if(film?.active)film.close();
  if(active&&ui.story)stop();
  store.relinquish();store.reload();if(!active)void preview();
 };
 globalThis.addEventListener('storage',e=>{if(e.key===null||e.key==='flyhy-island-link-campaign-v2-scale100'||e.key==='flyhy-island-link-campaign-v2-scale060')changed()});
 globalThis.addEventListener('pagehide',()=>{
  away=true;++generation;scenePlayed=null;restartArmed=false;
  if(active&&current)journal.finalize(current);
  // A cached/restored page must never keep a film open after releasing
  // the exclusive campaign lease. Closing is a resumable menu exit.
  try{if(scenes.active)scenes.close();if(film?.active)film.close()}finally{if(store.owned)store.relinquish()}
 });
 globalThis.addEventListener('pageshow',e=>{
  away=false;if(!e.persisted)return;
  if(active){stop();store.reload();ui.updateMenu();notice('Previous sortie was paused when this page was closed. Start it again to continue safely.')}
  else{store.reload();recoverFinale();ui.updateMenu();void preview()}
 });
 return Object.freeze({
  async initialState(){limitFdm();current=await makeState(choice());return current},
  initialEnvironment(){return env(choice())},
  attachSession(next){
   session=next;freeze(); // No world animation or NPC loading on title/story screens.
   $('start').addEventListener('click',()=>void start());
   $('reset').addEventListener('click',reset);
   $('pause').addEventListener('click',()=>session.togglePause());
   $('camera').addEventListener('click',()=>{if(!ui.story)session.toggleCamera()});
   for(const id of ['departure','aircraft','flight-mode','fdm-engine','weather-select','light-select'])$(id)?.addEventListener('change',preview);
   menu();
  },
  observe,
  navigation:()=>ui.story&&current?engine.navigationTarget(store.state,current):null,
  snapshot:()=>({playMode:ui.story?'story':'free',active,mission:engine.currentMission(store.state),campaign:structuredClone(store.state),journal:journal.snapshot(),storyLock:store.owned,storyScene:scenes.snapshot(),storyHistory:history.snapshot(),openingFilm:film?.snapshot()??null,storyPresentation:'offline'})
 });
}
