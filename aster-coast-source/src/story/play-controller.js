import {createOfflineStory} from './offline-story.js';
import {createLastLightHistory,recoverLegacyEpilogue} from './last-light.js';
import {createOpeningFilm} from './opening-film.js';
import {openingFilm} from './offline-media.js';
import {createCampaignEngine} from './campaign-engine.js';
import {createCampaignStore} from './campaign-storage.js';
import {createFlightInk} from './flight-ink.js';
import {createJournal} from './journal.js';
import {createStoryUI} from '../ui/story-ui.js';

export function createPlayController({flight,root=document,query=new URLSearchParams(location.search),onStart=()=>{}}){
 const engine=createCampaignEngine(flight.campaignWorld());
 let scenePlayed=null;
 let ui,session,current=null,active=false,restartArmed=false,busy=false,pendingNotice='';
 const notice=m=>{pendingNotice=m;ui?.notice(m)};
 const local=(()=>{try{return globalThis.localStorage}catch{return null}})();
 const history=createLastLightHistory(local),scenes=createOfflineStory(root,history);
 const film=openingFilm?createOpeningFilm(root,openingFilm):null,filmKey='aster-coast-opening-film-'+(openingFilm?.sha256||'unregistered');
 let filmPlayed=false,filmWatched=false;try{const f=local?.getItem(filmKey);filmPlayed=f==='watched'||f==='skipped';filmWatched=f==='watched'}catch{}
 const freeze=()=>session?.suspendPresentation(true),release=()=>session?.suspendPresentation(false);
 const store=createCampaignStore({engine,storage:local,onNotice:notice});
 const recoverFinale=()=>recoverLegacyEpilogue(history,store.state,engine.legs.length);recoverFinale();
 const ink=createFlightInk({storage:local,onNotice:notice});
 const startInk=(state,mission=null)=>ink.start(state,{mode:mission?'story':'free',mission:mission?.id??'',aircraft:state.aircraft,plan:mission?[mission.from,...mission.waypoints.filter(w=>w.required),mission.to]:[]});
 const journal=createJournal({placeCount:flight.points().length,storage:local,onNotice:notice});
 const $=id=>root.getElementById(id);
 const mode=()=>$('flight-mode').value;
 const isJsb=()=>!ui.story&&$('aircraft').value==='prop'&&$('fdm-engine').value==='jsbsim';
 function limitFdm(){const ok=!ui.story&&$('aircraft').value==='prop';$('fdm-choice').hidden=!ok;$('fdm-engine').disabled=!ok;const aok=isJsb();for(const o of $('departure').querySelectorAll('[data-ac07-approach]')){o.hidden=!aok;o.disabled=!aok}if(!aok&&$('departure').value.startsWith('approach-'))$('departure').value='airport'}
 let previewSeq=0;
 function freeChoice(){const aircraft=$('aircraft').value;return {departure:$('departure').value,aircraft,mode:aircraft==='concorde'?'accessible':mode(),fdm:isJsb()?'jsbsim':null,weather:$('weather-select')?.value??'clear',light:$('light-select')?.value??'day'}}
 function missionChoice(){const mission=engine.currentMission(store.state);const aircraft=mission.allowedAircraft.includes($('aircraft').value)?$('aircraft').value:mission.recommendedAircraft;return {departure:mission.departure,aircraft,mode:mode(),fdm:aircraft==='prop'?'jsbsim':null,weather:mission.weather,light:mission.light}}
 const choice=()=>ui.story?missionChoice():freeChoice();
 const choiceKey=()=>JSON.stringify([ui.story,choice()]);
 const makeState=async opts=>{await session?.prepareAircraft?.(opts.aircraft);const f=opts.fdm==='jsbsim'?await flight.spawnAc07(opts):flight.spawn(opts);f.cam='cockpit';f.zoom=1;return f};
 const env=opts=>({weather:opts.weather??'clear',light:opts.light??'day'});
 async function preview(){
  limitFdm();if(!session||active||busy||scenes.active||film?.active)return;
  // The renderer already drew a static initial preview; no continuous world on menus.
  ++previewSeq;freeze();recoverFinale();ui.updateMenu();if(ui.story&&store.state.status==='finished'&&history.epilogueStatus()==='pending')$('start').textContent='RESUME EPILOGUE';$('start').disabled=false;ui.notice(pendingNotice);
 }
 function stop(outcome='ended',logOutcome='interrupted',accepted=null,reason=''){
  if(current&&active)ink.finalize(current,logOutcome,{accepted,reason});
  if(current&&active)journal.finalize(current,outcome);
  active=false;session?.stop();freeze();ui.setRunning(false);
 }
 function campaignReturn(){
  if(!active)return;
  if(ui.story&&store.owned&&store.state.status==='active'&&store.check()){
   engine.resetSortie(store.state);store.save();
  }
  stop();if(store.owned)store.relinquish();ui.updateMenu();void preview();
 }
 async function start(){
  if(!session||active||busy||scenes.active||film?.active)return;
  // Unlock aircraft audio only on the actual flight-launch gesture, not
  // title/story/film/next-day/epilogue clicks. Keep the gesture synchronous
  // before Web Locks; the approved film has its own native video audio.
  const audioMission=engine.currentMission(store.state),audioStatus=store.state.status;
  const startsFlight=!ui.story||(['ready','failed','active'].includes(audioStatus)&&audioMission&&scenePlayed===audioMission.id&&(audioMission.id!=='letters-1'||!film||filmPlayed));
  if(startsFlight)try{onStart()}catch{}
  busy=true;++previewSeq;$('start').disabled=true;let retryPreview=false;const initialKey=choiceKey();
  try{
   if(!ui.story){const opts=freeChoice(),key=choiceKey(),next=await makeState(opts);if(choiceKey()!==key){flight.disposeState(next);retryPreview=true;return}current=next;release();session.setEnvironment(env(opts));session.reset(current);journal.start();startInk(current);active=true;ui.setRunning(true);session.start();return}
   recoverFinale();
   if(store.state.status==='finished'&&history.epilogueStatus()==='pending'){
    // Use the existing exclusive campaign lease throughout the final
    // offline scene. A second tab cannot start the same pending film.
    if(!await store.acquire()){retryPreview=true;return}
    if(!ui.story||!store.check()||history.epilogueStatus()!=='pending'){store.relinquish();retryPreview=true;return}
    if(!freeze())throw Error('Unable to suspend live world presentation for the epilogue');
    const finale=engine.currentMission(store.state),done=()=>{if(store.owned)store.relinquish();void preview()};
    if(finale?.id==='harbour-2'&&scenes.resumeEpilogue(finale,session,done))return;
    throw Error('Saved epilogue could not be resumed');
   }
   if(store.state.status==='finished'&&!restartArmed){restartArmed=true;notice('Restart clears the saved story. Select RESTART STORY once more to confirm.');return}
   const pending=engine.currentMission(store.state);
   if(pending?.id==='letters-1'&&film&&!filmPlayed&&['ready','failed','active'].includes(store.state.status)&&freeze()){
    let opened=false;try{opened=film.show(result=>{if(result==='menu')return;filmPlayed=true;filmWatched=result==='finished';if(result!=='error')try{local?.setItem(filmKey,filmWatched?'watched':'skipped')}catch{}if(result==='error')notice('Opening film unavailable; continuing with the story transcript.');void start()})}catch{filmPlayed=true;filmWatched=false;film.close();notice('Opening film unavailable; continuing with the story transcript.')}
    if(opened)return;
   }
   if(['ready','failed','active'].includes(store.state.status)&&pending&&scenePlayed!==pending.id){
    if(!freeze())throw Error('Unable to suspend live world presentation for story');
    if(scenes.opening(pending,session,result=>{if(result==='menu'){scenePlayed=null;return}scenePlayed=pending.id;void start()},{brief:filmWatched}))return;
   }
   if(!await store.acquire()){ui.updateMenu();return}
   if(!ui.story){store.relinquish();retryPreview=true;return}
   if(!store.check()){store.relinquish();ui.updateMenu();return}
   if(store.state.status==='finished'){
    if(!store.restart()){store.relinquish();return}
    restartArmed=false;scenePlayed=null;history.reset();filmPlayed=filmWatched=false;try{local?.removeItem(filmKey)}catch{}store.relinquish();ui.updateMenu();retryPreview=true;return
   }
   const s=store.state;
   if(s.status==='day-complete'||s.status==='leg-complete'){
    const advanced=s.status==='day-complete'?engine.continueDay(s):engine.continueLeg(s);
    // Chapter advancement commits the new briefing before starting any flight.
    // The pilot can read the dispatch, change simulation mode and review
    // conditions. Only a separate Begin Sortie action starts the clock.
    if(advanced&&store.save()){store.relinquish();ui.updateMenu();retryPreview=true;return}
    store.relinquish();ui.updateMenu();return
   }
   if(s.status==='active')engine.resetSortie(s);
   // The recommendation changes only with mission identity, not a retry.
   ui.updateMenu();
   const opts=missionChoice(),key=choiceKey();await session.prepareAircraft(opts.aircraft);if(choiceKey()!==key){store.relinquish();retryPreview=true;return}const launch=engine.startSortie(s,{aircraft:opts.aircraft});
   if(!launch){store.relinquish();return}
   current=await makeState({...opts,...launch,mode:opts.mode});
   const observed=engine.updateSortie(s,current);
   if(observed.failed){store.save();store.relinquish();ui.updateMenu();notice(observed.reason);return}
   if(!store.save()){store.relinquish();ui.updateMenu();return}
   release();session.setEnvironment(env(launch));session.reset(current);journal.start();startInk(current,engine.currentMission(store.state));active=true;ui.setRunning(true);ui.observe(current);session.start();
  }catch(err){ui.notice('Sortie could not start: '+String(err?.message||err));if(active)stop();if(store.owned)store.relinquish()}
  finally{busy=false;$('start').disabled=false;if(!active&&(retryPreview||choiceKey()!==initialKey))void preview()}
 }
 function observe(state){
  current=state;if(!active)return;
  journal.observe(state);ink.observe(state);
  if(ui.story){
   const result=engine.updateSortie(store.state,state);
   if(result.legCompleted||result.failed){
    const saved=store.save(),finale=!!(result.finished&&saved);
    if(finale)history.beginEpilogue();
    if(!saved)notice('This sortie could not be saved because the stored story changed.');
    stop(result.legCompleted?'landed':state.phase==='crashed'?'crashed':'ended',result.legCompleted&&saved?'delivered':'failed',result.legCompleted&&saved?result.record:null,result.reason||(!saved?'Story could not be saved.':''));
    if(!finale)store.relinquish();ui.updateMenu();
    if(result.legCompleted&&saved){
     const mission=result.mission||engine.currentMission(store.state),done=()=>{if(finale&&store.owned)store.relinquish();void preview()};
     queueMicrotask(()=>{try{if(freeze()&&scenes.arrival(mission,session,done))return}catch(e){notice('Story scene unavailable; return to the saved menu.')}done()});return;
    }
    void preview();return
   }
   ui.observe(state);
  }else if(state.phase==='crashed'){journal.finalize(state,'crashed');ink.finalize(state,'crashed')}
  else if(state.phase==='landed'&&state.speed<.1){journal.finalize(state,'landed');ink.finalize(state,'landed')}
  else if(!ink.current()&&(state.phase==='airborne'||state.phase==='takeoff'))startInk(state);
 }
 async function reset(){
  if(!active||busy)return;
  if(ui.story){campaignReturn();void start()}
  else{busy=true;const old=current,wasPaused=session.snapshot().paused;if(!wasPaused)session.togglePause();try{const opts=freeChoice(),next=await makeState(opts);if(!active){flight.disposeState(next);return}journal.finalize(old);ink.finalize(old,'interrupted');current=next;journal.start();startInk(current);session.reset(current);if(!wasPaused)session.togglePause()}catch(e){notice('Reset failed: '+e.message)}finally{busy=false}}
 }
 const defaultStory=query.get('play')==='story'||(!query.has('play')&&!query.has('departure')&&!query.has('aircraft')&&!query.has('mode'));
 ui=createStoryUI({engine,store,flight,root,defaultStory,onMode:()=>{scenePlayed=null;restartArmed=false;ui.updateMenu();preview()},onReturn:campaignReturn});
 if(pendingNotice)ui.notice(pendingNotice);else ui.notice('');
 const changed=()=>{if(!active){store.reload();ui.updateMenu();preview()}else if(ui.story&&!store.check()){stop();store.relinquish();ui.updateMenu()}};
 globalThis.addEventListener('storage',e=>{if(e.key===null||e.key==='flyhy-island-link-campaign-v2-scale100'||e.key==='flyhy-island-link-campaign-v2-scale060')changed()});
 globalThis.addEventListener('pagehide',()=>{
  if(active&&current){journal.finalize(current);ink.finalize(current,'interrupted')}
  // A cached/restored page must never keep a film open after releasing
  // the exclusive campaign lease. Closing is a resumable menu exit.
  try{if(scenes.active)scenes.close();if(film?.active)film.close()}finally{if(store.owned)store.relinquish()}
 });
 globalThis.addEventListener('pageshow',e=>{
  if(!e.persisted)return;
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
   ui.updateMenu();if(ui.story&&store.state.status==='finished'&&history.epilogueStatus()==='pending')$('start').textContent='RESUME EPILOGUE';
  },
  observe,
  fail:()=>{if(active&&current)ink.finalize(current,'failed',{reason:'Simulation stopped unexpectedly.'})},
  flightLogs:()=>{ink.load();return ink.snapshot()},
  navigation:()=>ui.story&&current?engine.navigationTarget(store.state,current):null,
  snapshot:()=>({playMode:ui.story?'story':'free',active,mission:engine.currentMission(store.state),campaign:structuredClone(store.state),journal:journal.snapshot(),flightLog:ink.snapshot(),flightLogActive:ink.current(),storyLock:store.owned,storyScene:scenes.snapshot(),storyHistory:history.snapshot(),openingFilm:film?.snapshot()??null,storyPresentation:'offline'})
 });
}
