import {createCampaignEngine} from './campaign-engine.js';
import {createCampaignStore} from './campaign-storage.js';
import {createJournal} from './journal.js';
import {createStoryUI} from '../ui/story-ui.js';

export function createPlayController({flight,root=document,query=new URLSearchParams(location.search),onStart=()=>{}}){
 const engine=createCampaignEngine(flight.campaignWorld());
 let ui,session,current=null,active=false,restartArmed=false,busy=false,pendingNotice='';
 const notice=m=>{pendingNotice=m;ui?.notice(m)};
 const local=(()=>{try{return globalThis.localStorage}catch{return null}})();
 const store=createCampaignStore({engine,storage:local,onNotice:notice});
 const journal=createJournal({placeCount:flight.points().length,storage:local,onNotice:notice});
 const $=id=>root.getElementById(id);
 const mode=()=>$('flight-mode').value;
 function freeChoice(){const aircraft=$('aircraft').value;return {departure:$('departure').value,aircraft,mode:aircraft==='concorde'?'accessible':mode(),weather:$('weather-select')?.value??'clear',light:$('light-select')?.value??'day'}}
 function missionChoice(){const mission=engine.currentMission(store.state);const aircraft=mission.allowedAircraft.includes($('aircraft').value)?$('aircraft').value:mission.recommendedAircraft;return {departure:mission.departure,aircraft,mode:mode(),weather:mission.weather,light:mission.light}}
 const choice=()=>ui.story?missionChoice():freeChoice();
 const makeState=opts=>{const f=flight.spawn(opts);f.cam='cockpit';f.zoom=1;return f};
 const env=opts=>({weather:opts.weather??'clear',light:opts.light??'day'});
 function preview(){
  if(!session||active)return;
  const opts=choice();current=makeState(opts);session.setEnvironment(env(opts));session.reset(current);
 }
 function stop(outcome='ended'){
  if(current&&active)journal.finalize(current,outcome);
  active=false;session?.stop();ui.setRunning(false);
 }
 function campaignReturn(){
  if(!active)return;
  if(ui.story&&store.owned&&store.state.status==='active'&&store.check()){
   engine.resetSortie(store.state);store.save();
  }
  stop();if(store.owned)store.relinquish();ui.updateMenu();
 }
 async function start(){
  if(!session||active||busy)return;
  // AudioContext unlock must be invoked on the click stack, before Web Locks.
  try{onStart()}catch{}
  busy=true;$('start').disabled=true;
  try{
   if(!ui.story){const opts=freeChoice();current=makeState(opts);session.setEnvironment(env(opts));session.reset(current);journal.start();active=true;ui.setRunning(true);session.start();return}
   if(store.state.status==='finished'&&!restartArmed){restartArmed=true;notice('Restart clears the saved story. Select RESTART STORY once more to confirm.');return}
   if(!await store.acquire()){ui.updateMenu();return}
   if(!store.check()){store.relinquish();ui.updateMenu();return}
   if(store.state.status==='finished'){
    if(!store.restart()){store.relinquish();return}
    restartArmed=false;store.relinquish();ui.updateMenu();preview();return
   }
   const s=store.state;
   if(s.status==='day-complete'||s.status==='leg-complete'){
    const advanced=s.status==='day-complete'?engine.continueDay(s):engine.continueLeg(s);
    // Chapter advancement commits the new briefing before starting any flight.
    // The pilot can read the dispatch, change simulation mode and review
    // conditions. Only a separate Begin Sortie action starts the clock.
    if(advanced&&store.save()){store.relinquish();ui.updateMenu();preview();return}
    store.relinquish();ui.updateMenu();return
   }
   if(s.status==='active')engine.resetSortie(s);
   // The recommendation changes only with mission identity, not a retry.
   ui.updateMenu();
   const opts=missionChoice(),launch=engine.startSortie(s,{aircraft:opts.aircraft});
   if(!launch){store.relinquish();return}
   current=makeState({...opts,...launch,mode:opts.mode});
   const observed=engine.updateSortie(s,current);
   if(observed.failed){store.save();store.relinquish();ui.updateMenu();notice(observed.reason);return}
   if(!store.save()){store.relinquish();ui.updateMenu();return}
   session.setEnvironment(env(launch));session.reset(current);journal.start();active=true;ui.setRunning(true);ui.observe(current);session.start();
  }catch(err){notice('Sortie could not start: '+String(err?.message||err));if(active)stop();if(store.owned)store.relinquish()}
  finally{busy=false;$('start').disabled=false}
 }
 function observe(state){
  current=state;if(!active)return;
  journal.observe(state);
  if(ui.story){
   const result=engine.updateSortie(store.state,state);
   if(result.legCompleted||result.failed){
    const saved=store.save();
    if(!saved)notice('This sortie could not be saved because the stored story changed.');
    stop(result.legCompleted?'landed':state.phase==='crashed'?'crashed':'ended');
    store.relinquish();ui.updateMenu();return
   }
   ui.observe(state);
  }else if(state.phase==='crashed'){journal.finalize(state,'crashed')}
  else if(state.phase==='landed'&&state.speed<.1)journal.finalize(state,'landed');
 }
 function reset(){
  if(!active)return;
  if(ui.story){campaignReturn();void start()}
  else {journal.finalize(current);const opts=freeChoice();current=makeState(opts);journal.start();session.reset(current)}
 }
 const defaultStory=query.get('play')==='story'||(!query.has('play')&&!query.has('departure')&&!query.has('aircraft')&&!query.has('mode'));
 ui=createStoryUI({engine,store,flight,root,defaultStory,onMode:()=>{restartArmed=false;ui.updateMenu();preview()},onReturn:campaignReturn});
 if(pendingNotice)ui.notice(pendingNotice);else ui.notice('');
 const changed=()=>{if(!active){store.reload();ui.updateMenu();preview()}else if(ui.story&&!store.check()){stop();store.relinquish();ui.updateMenu()}};
 globalThis.addEventListener('storage',e=>{if(e.key===null||e.key==='flyhy-island-link-campaign-v2-scale100'||e.key==='flyhy-island-link-campaign-v2-scale060')changed()});
 globalThis.addEventListener('pagehide',()=>{if(active&&current)journal.finalize(current);if(store.owned)store.relinquish()});
 globalThis.addEventListener('pageshow',e=>{if(e.persisted&&active){stop();store.reload();ui.updateMenu();notice('Previous sortie was paused when this page was closed. Start it again to continue safely.')}});
 return Object.freeze({
  initialState(){current=makeState(choice());return current},
  initialEnvironment(){return env(choice())},
  attachSession(next){
   session=next;
   $('start').addEventListener('click',()=>void start());
   $('reset').addEventListener('click',reset);
   $('pause').addEventListener('click',()=>session.togglePause());
   $('camera').addEventListener('click',()=>{if(!ui.story)session.toggleCamera()});
   for(const id of ['departure','aircraft','flight-mode','weather-select','light-select'])$(id)?.addEventListener('change',preview);
   ui.updateMenu()
  },
  observe,
  navigation:()=>ui.story&&current?engine.navigationTarget(store.state,current):null,
  snapshot:()=>({playMode:ui.story?'story':'free',active,mission:engine.currentMission(store.state),campaign:structuredClone(store.state),journal:journal.snapshot(),storyLock:store.owned})
 });
}
