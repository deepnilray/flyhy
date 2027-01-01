import {createOfflineStory} from './offline-story.js';
import {createLastLightHistory} from './last-light.js';
import {createOpeningFilm} from './opening-film.js';
import {openingFilm} from './offline-media.js';
import {createCampaignEngine} from './campaign-engine.js';
import {createCampaignStore} from './campaign-storage.js';
import {createJournal} from './journal.js';
import {createStoryUI} from '../ui/story-ui.js';

export function createPlayController({flight,root=document,query=new URLSearchParams(location.search),onStart=()=>{}}){
 const engine=createCampaignEngine(flight.campaignWorld());
 let scenePlayed=null;
 let ui,session,current=null,active=false,restartArmed=false,busy=false,pageHiding=false,menuOpen=false,pendingNotice='';
 const notice=m=>{pendingNotice=m;ui?.notice(m)};
 const local=(()=>{try{return globalThis.localStorage}catch{return null}})();
 const store=createCampaignStore({engine,storage:local,onNotice:notice});
 const history=createLastLightHistory(local,store.historyTransaction),scenes=createOfflineStory(root,history);
 // Film completion is scoped to this sortie-entry flow, never a saved global preference.
 const film=openingFilm?createOpeningFilm(root,{...openingFilm,recoverable:true}):null;
 let filmOutcome=null;
 const resetDay1Briefing=()=>{if(engine.currentMission(store.state)?.id==='letters-1'){filmOutcome=null;scenePlayed=null}};
 const freeze=()=>session?.suspendPresentation(true),release=()=>session?.suspendPresentation(false);

 const journal=createJournal({placeCount:flight.points().length,storage:local,onNotice:notice});
 const $=id=>root.getElementById(id);
 // Reuse the approved, already loaded boot cinema. No new artwork,
 // fonts, animations or effects; only real sortie preparation status.
 let launchPanel=null,launchStatus=null,launchMenu=null,launchMenuInert=false;
 function launchProgress(message){
  if(!root.createElement||!root.body)return;
  if(!launchPanel){
   launchPanel=$('loading');launchStatus=$('loading-text');
   if(!launchPanel||!launchStatus)return;
   launchMenu=root.querySelector?.('.launch');if(launchMenu){launchMenuInert=!!launchMenu.inert;launchMenu.inert=true}
   launchPanel.dataset.sortieReadiness='true';launchPanel.hidden=false;
  }
  launchStatus.textContent=message;
 }
 function closeLaunchProgress(){
  if(launchPanel){delete launchPanel.dataset.sortieReadiness;if($('retry')?.hidden!==false)launchPanel.hidden=true;launchPanel=null;launchStatus=null}
  if(launchMenu){launchMenu.inert=launchMenuInert;launchMenu=null}
 }
 const paintProgress=()=>!launchPanel?Promise.resolve():new Promise(resolve=>{let done=false;const finish=()=>{if(done)return;done=true;clearTimeout(timer);resolve()};const timer=setTimeout(finish,40);globalThis.requestAnimationFrame?.(()=>setTimeout(finish,0))});

 const mode=()=>$('flight-mode').value;
 const isJsb=()=>!ui.story&&$('aircraft').value==='prop'&&$('fdm-engine').value==='jsbsim';
 function limitFdm(){const ok=!ui.story&&$('aircraft').value==='prop';$('fdm-choice').hidden=!ok;$('fdm-engine').disabled=!ok;const aok=isJsb();for(const o of $('departure').querySelectorAll('[data-ac07-approach]')){o.hidden=!aok;o.disabled=!aok}if(!aok&&$('departure').value.startsWith('approach-'))$('departure').value='airport'}
 let previewSeq=0;
 function freeChoice(){const aircraft=$('aircraft').value;return {departure:$('departure').value,aircraft,mode:aircraft==='concorde'?'accessible':mode(),fdm:isJsb()?'jsbsim':null,freeFieldLanding:isJsb(),weather:$('weather-select')?.value??'clear',light:$('light-select')?.value??'day'}}
 function missionChoice(){const mission=engine.currentMission(store.state);const aircraft=mission.allowedAircraft.includes($('aircraft').value)?$('aircraft').value:mission.recommendedAircraft;return {missionId:mission.id,departure:mission.departure,aircraft,mode:mode(),fdm:aircraft==='prop'?'jsbsim':null,weather:mission.weather,light:mission.light}}
 const choice=()=>ui.story?missionChoice():freeChoice();
 const choiceKey=()=>JSON.stringify([ui.story,choice()]);
 const makeState=async opts=>{await session?.prepareAircraft?.(opts.aircraft);const f=opts.fdm==='jsbsim'?await flight.spawnAc07(opts):flight.spawn(opts);f.cam='cockpit';f.zoom=1;return f};
 const env=opts=>({weather:opts.weather??'clear',light:opts.light??'day',...(opts.missionId?{missionId:opts.missionId}:{})});
 async function preview(){
  limitFdm();if(!session||active||busy||scenes.active||film?.active)return;
  // The renderer already drew a static initial preview; no continuous world on menus.
  ++previewSeq;freeze();ui.updateMenu();$('start').disabled=false;ui.notice(pendingNotice);
 }
 function stop(outcome='ended'){
  if(current&&active)journal.finalize(current,outcome);
  menuOpen=false;ui.setPauseMenu?.(false);session?.closePauseMenu?.();active=false;session?.stop();freeze();ui.setRunning(false);
 }
 function showFlightMenu(confirm=null){
  if(!active||busy||pageHiding)return;
  if(!menuOpen){if(!session.openPauseMenu())return;menuOpen=true}
  ui.setPauseMenu(true,confirm);
 }
 function resumeFlightMenu(){
  if(!active||busy||!menuOpen||pageHiding)return;
  if(ui.story&&(!store.owned||!store.check())){stop();store.relinquish();ui.updateMenu();void preview();return}
  if(!session.resumePauseMenu())return;
  menuOpen=false;ui.setPauseMenu(false);const scene=$('scene');if(scene?.focus){scene.tabIndex=-1;scene.focus({preventScroll:true})}
 }
 function closeFlightMenu(){
  if(!menuOpen)return;menuOpen=false;ui.setPauseMenu(false);session.closePauseMenu();
 }
 function campaignReturn(){
  if(!active)return;
  if(ui.story&&store.owned&&store.state.status==='active'&&store.check()){
   engine.resetSortie(store.state);store.save();
  }
  stop();resetDay1Briefing();if(store.owned)store.relinquish();ui.updateMenu();void preview();
 }
 async function start(){
  if(!session||active||busy||pageHiding||scenes.active||film?.active)return;
  session.setFreeFlightAssistAllowed?.(false);
  // Unlock aircraft audio only on the actual flight-launch gesture, not
  // title/story/film/next-day/epilogue clicks. Keep the gesture synchronous
  // before Web Locks; the approved film has its own native video audio.
  const audioMission=engine.currentMission(store.state),audioStatus=store.state.status;
  const startsFlight=!ui.story||(['ready','failed','active'].includes(audioStatus)&&audioMission&&scenePlayed===audioMission.id&&(audioMission.id!=='letters-1'||!film||filmOutcome));
  if(startsFlight)try{onStart()}catch{}
  busy=true;++previewSeq;$('start').disabled=true;let retryPreview=false;const initialKey=choiceKey();
  try{
   if(!ui.story){
    const opts=freeChoice(),key=choiceKey();let next=null,prepared=false;
    launchProgress('Preparing aircraft');await paintProgress();
    try{
     next=await makeState(opts);
     if(choiceKey()!==key){retryPreview=true;return}
     if(session.prepareSortie){await session.prepareSortie(next,env(opts),launchProgress);prepared=true}
     if(choiceKey()!==key){retryPreview=true;return}
     if(release()===false)throw Error('Unable to resume flight presentation');
     if(!prepared)session.setEnvironment(env(opts));
     if(session.reset(next,{prepared})===false)throw Error('Flight state could not be adopted');current=next;next=null;
     if(session.snapshot?.().failed)throw Error('Flight presentation failed');
     journal.start();active=true;ui.setRunning(true);session.setFreeFlightAssistAllowed?.(true);session.start();return
    }finally{if(next){try{if(prepared)session.cancelPreparedSortie?.()}finally{flight.disposeState(next)}}}
   }
   // Every opening choice, resumed handover and epilogue uses the same
   // exclusive campaign lease as receipt acceptance.
   if(!await store.acquire()){ui.updateMenu();return}
   if(pageHiding||!ui.story||!store.check()){store.relinquish();retryPreview=true;return}
   const handover=store.pendingArrival?.();
   if(handover){
    if(!freeze())throw Error('Unable to suspend live world presentation for the handover');
    const mission=engine.currentMission(store.state);
    const done=handoverDone(handover);
    if(handover.stage==='epilogue'){
     if(history.epilogueStatus()==='complete'){done('continue');return}
     if(scenes.resumeEpilogue(mission,session,done))return;
    }else if(scenes.arrival(mission,session,done))return;
    throw Error('Saved arrival scene could not be resumed');
   }
   if(store.state.status==='finished'&&!restartArmed){restartArmed=true;store.relinquish();notice('Restart clears the saved story. Select RESTART STORY once more to confirm.');return}
   const pending=engine.currentMission(store.state);
   if(pending?.id==='letters-1'&&film&&!filmOutcome&&['ready','failed','active'].includes(store.state.status)&&freeze()){
    let opened=false;
    try{opened=film.show(result=>{if(result==='menu'){if(store.owned)store.relinquish();void preview();return}filmOutcome=result==='finished'||result==='skip'?result:'error';void start()})}
    catch{film.close()}
    if(opened)return;
    filmOutcome='error';notice('Briefing video unavailable. Essential mission instructions follow.');
    if(!store.owned||!store.check()){retryPreview=true;return}
   }
   if(['ready','failed','active'].includes(store.state.status)&&pending&&scenePlayed!==pending.id){
    if(!freeze())throw Error('Unable to suspend live world presentation for story');
    if(scenes.opening(pending,session,result=>{if(result==='menu'){scenePlayed=null;if(store.owned)store.relinquish();void preview();return}scenePlayed=pending.id;void start()},{brief:pending.id==='letters-1'&&(filmOutcome==='finished'||filmOutcome==='skip')}))return;
   }
   if(store.state.status==='finished'){
    if(!store.restart()){store.relinquish();return}
    restartArmed=false;scenePlayed=null;filmOutcome=null;store.relinquish();ui.updateMenu();retryPreview=true;return
   }
   const s=store.state;
   if(s.status==='day-complete'||s.status==='leg-complete'){
    const advanced=store.advance();
    // Chapter advancement commits the new briefing before starting any flight.
    // The pilot can read the dispatch, change simulation mode and review
    // conditions. Only a separate Begin Sortie action starts the clock.
    if(advanced){store.relinquish();ui.updateMenu();retryPreview=true;return}
    store.relinquish();ui.updateMenu();return
   }
   if(s.status==='active')engine.resetSortie(s);
   // The recommendation changes only with mission identity, not a retry.
   ui.updateMenu();
   const opts=missionChoice(),key=choiceKey();launchProgress('Preparing aircraft');await paintProgress();await session.prepareAircraft(opts.aircraft);if(choiceKey()!==key){store.relinquish();retryPreview=true;return}const launch=engine.startSortie(s,{aircraft:opts.aircraft});
   if(!launch){store.relinquish();return}
   // A newly spawned FDM is not session-owned until the launch is committed.
   // Keep it local so a rejected sortie or failed save cannot orphan the native instance.
   launchProgress('Preparing aircraft');
   let next=await makeState({...opts,...launch,mode:opts.mode}),prepared=false;
   try{
    const observed=engine.updateSortie(s,next);
    if(observed.failed){store.save();store.relinquish();ui.updateMenu();notice(observed.reason);return}
    if(session.prepareSortie){await session.prepareSortie(next,env(launch),launchProgress);prepared=true}
    if(choiceKey()!==key||!store.check()){store.relinquish();retryPreview=true;return}
    if(!store.save()){store.relinquish();ui.updateMenu();return}
    if(release()===false)throw Error('Unable to resume flight presentation');
    if(!prepared)session.setEnvironment(env(launch));
    if(session.reset(next,{prepared})===false)throw Error('Flight state could not be adopted');current=next;next=null;
    if(session.snapshot?.().failed)throw Error('Flight presentation failed');
    journal.start();active=true;ui.setRunning(true);ui.observe(current);session.start();
   }finally{if(next){try{if(prepared)session.cancelPreparedSortie?.()}finally{flight.disposeState?.(next)}}}
  }catch(err){console.error('Sortie start failed:',err);ui.notice('Unable to start this flight. Try again from the menu.');if(active)stop();if(store.owned)store.relinquish()}
  finally{closeLaunchProgress();busy=false;$('start').disabled=false;if(!active&&(retryPreview||choiceKey()!==initialKey))void preview()}
 }
 function handoverDone(handover){
  return reason=>{
   if(store.owned){
    if(reason!=='menu'&&!store.finishArrival(handover.receipt,reason))notice('Handover remains pending. Resume it from the saved menu.');
    store.relinquish();
   }
   void preview();
  };
 }
 function observe(state){
  current=state;if(!active)return;
  journal.observe(state);
  if(ui.story){
   const result=engine.updateSortie(store.state,state);
   if(result.legCompleted||result.failed){
    const saved=store.save();
    if(!saved)notice('This sortie could not be saved because the stored story changed.');
    stop(result.legCompleted?'landed':state.phase==='crashed'?'crashed':'ended');if(result.failed)resetDay1Briefing();
    ui.updateMenu();
    if(result.legCompleted&&saved){
     const mission=result.mission||engine.currentMission(store.state),handover=store.pendingArrival?.();
     if(handover){
      const done=handoverDone(handover);
      queueMicrotask(()=>{if(pageHiding||!store.owned||!store.check()){done('menu');return}try{if(freeze()&&scenes.arrival(mission,session,done))return}catch(e){notice('Story scene unavailable; return to the saved menu.')}done('menu')});return;
     }
    }
    if(store.owned)store.relinquish();
    void preview();return
   }
   ui.observe(state);
  }else if(state.phase==='crashed'){journal.finalize(state,'crashed')}
  else if(state.phase==='landed'&&state.speed<.1)journal.finalize(state,'landed');
 }
 async function reset(){
  if(!active||busy)return;
  closeFlightMenu();
  if(ui.story){campaignReturn();void start()}
  else{busy=true;const old=current,wasPaused=session.snapshot().paused;if(!wasPaused)session.togglePause();try{const opts=freeChoice(),next=await makeState(opts);if(!active){flight.disposeState(next);return}journal.finalize(old);current=next;journal.start();session.reset(current);session.setFreeFlightAssistAllowed?.(true);if(session.snapshot().paused)session.togglePause()}catch(e){console.error('Flight reset failed:',e);notice('Unable to restart the flight. Try again from the menu.')}finally{busy=false}}
 }
 const defaultStory=query.get('play')==='story'||(!query.has('play')&&!query.has('departure')&&!query.has('aircraft')&&!query.has('mode'));
 ui=createStoryUI({engine,store,flight,root,defaultStory,onMode:()=>{scenePlayed=null;resetDay1Briefing();restartArmed=false;ui.updateMenu();preview()},onReturn:()=>showFlightMenu(),onResume:resumeFlightMenu,onRestart:reset,onAbandon:campaignReturn});
 if(pendingNotice)ui.notice(pendingNotice);else ui.notice('');
 const changed=()=>{
  // Web Locks covers cooperative clients. A manual or older client can
  // still overwrite localStorage; never leave an owned modal showing
  // stale narrative/film after the canonical ledger has changed.
  if(store.owned&&!store.check()){
   try{if(active&&ui.story)stop();if(scenes.active)scenes.close();if(film?.active)film.close()}
   finally{if(store.owned)store.relinquish();scenePlayed=null;resetDay1Briefing();ui.updateMenu();void preview()}
   return;
  }
  if(!active&&!store.owned){store.reload();ui.updateMenu();void preview()}
 };
 globalThis.addEventListener('storage',e=>{if(e.key===null||e.key==='flyhy-island-link-campaign-v2-scale100'||e.key==='flyhy-island-link-campaign-v2-scale060')changed()});
 globalThis.addEventListener('pagehide',()=>{
  pageHiding=true;
  closeFlightMenu();
  if(active&&current)journal.finalize(current);
  // A cached/restored page must never keep a film open after releasing
  // the exclusive campaign lease. Closing is a resumable menu exit.
  try{if(scenes.active)scenes.close();if(film?.active)film.close()}finally{if(store.owned)store.relinquish()}
 });
 globalThis.addEventListener('pageshow',e=>{
  pageHiding=false;
  if(!e.persisted)return;
  if(active){stop();store.reload();resetDay1Briefing();ui.updateMenu();notice('Previous sortie was paused when this page was closed. Start it again to continue safely.')}
  else{store.reload();resetDay1Briefing();ui.updateMenu();void preview()}
 });
 return Object.freeze({
  async initialState(){limitFdm();current=await makeState(choice());return current},
  initialEnvironment(){return env(choice())},
  attachSession(next){
   session=next;session.setInvoluntaryPauseHandler?.(()=>queueMicrotask(()=>{if(active&&!busy&&!pageHiding&&!menuOpen&&session.snapshot().paused)showFlightMenu()}));freeze(); // No world animation or NPC loading on title/story screens.
   $('start').addEventListener('click',()=>void start());
   $('reset').addEventListener('click',()=>showFlightMenu('restart'));
   $('pause').addEventListener('click',()=>showFlightMenu());
   $('camera').addEventListener('click',()=>{if(!ui.story)session.toggleCamera()});
   for(const id of ['departure','aircraft','flight-mode','fdm-engine','weather-select','light-select'])$(id)?.addEventListener('change',preview);
   ui.updateMenu();
  },
  observe,
  navigation:()=>ui.story&&current?engine.navigationTarget(store.state,current):null,
  informationRoute(){const mission=ui.story&&active?engine.currentMission(store.state):null;return mission?Object.freeze({id:mission.id,departure:mission.departure,destination:mission.destination}):null},
  snapshot:()=>({menuOpen,playMode:ui.story?'story':'free',active,mission:engine.currentMission(store.state),campaign:structuredClone(store.state),journal:journal.snapshot(),storyLock:store.owned,pendingHandover:store.pendingArrival?.()??null,storyScene:scenes.snapshot(),storyHistory:history.snapshot(),openingFilm:film?.snapshot()??null,storyPresentation:'offline'})
 });
}
