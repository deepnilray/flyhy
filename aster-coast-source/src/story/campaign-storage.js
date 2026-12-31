import {CAMPAIGN_KEY,CAMPAIGN_LEGACY_KEY,readScaleSnapshot} from '../adapters/release-physics/world-units.js';
import {HISTORY_KEY,normalizeLastLightHistory} from './last-light.js';

const completion=new Set(['leg-complete','day-complete','finished']);
// Identity of the validated receipt, not a loose day/scene flag. A restart
// clears narrative in the same canonical write as the flight ledger.
export const arrivalReceiptKey=r=>r?JSON.stringify([r.id,r.day,r.leg,r.from,r.to,r.aircraft,r.time,r.distance,r.airborneTime,r.sinkRate,r.mapScale,r.optionalWaypoints||[]]):null;
function narrativeFor(state,raw,legacyHistory){
 const last=state.completed?.at(-1),receipt=arrivalReceiptKey(last),history=normalizeLastLightHistory(raw?.version===1?raw.history:legacyHistory);
 const expected=raw?.handover?.receipt===receipt&&last&&raw.handover.missionId===last.id;
 let handover=null;
 if(last){
  const recorded=expected&&['pending','complete','skip'].includes(raw.handover.status)?raw.handover.status:null;
  // Old saves cannot distinguish a closed handover from one interrupted by
  // reload. Resume only the current completed receipt; never replay already
  // advanced legs or remove credit. A finished legacy epilogue stays finished.
  const status=recorded??(completion.has(state.status)&&!(state.status==='finished'&&history.epilogue==='complete')?'pending':'complete');
  const stage=state.status==='finished'?(expected&&['arrival','epilogue'].includes(raw.handover.stage)?raw.handover.stage:raw?.version===1?'arrival':'epilogue'):'arrival';
  handover={receipt,missionId:last.id,status,stage};
 }
 if(state.status==='finished'&&history.epilogue==='unseen')history.epilogue='pending';
 return {version:1,history,handover};
}

// Share the old release's lock and canonical record. Initial inspection never
// migrates or writes anything; an exclusive story owner commits transitions.
export function createCampaignStore({engine,storage=globalThis.localStorage,locks=globalThis.navigator?.locks,onNotice=()=>{}}){
 let seen=null, state=engine.newCampaign(),release=null,pending=false,owned=false,conflicted=false,integrity=true,narrative=narrativeFor(state,null,null);
 const notice=m=>onNotice(m);
 const snapshot=()=>readScaleSnapshot(storage,CAMPAIGN_KEY,CAMPAIGN_LEGACY_KEY);
 function reload(){
  try{seen=snapshot();state=engine.deserializeCampaign(seen.raw,seen.key===CAMPAIGN_LEGACY_KEY);conflicted=false;integrity=true;
   // Keep malformed envelopes and rejected receipt tails byte-for-byte intact.
   // Valid older deliveries may still be played from in-memory without silently
   // replacing an unrecognized or corrupted historical save.
   let saved;try{saved=JSON.parse(seen.raw||'null')}catch{}
   let legacyHistory;try{legacyHistory=JSON.parse(storage?.getItem(HISTORY_KEY)||'null')}catch{}
   narrative=narrativeFor(state,saved?.narrative,legacyHistory);
   if(seen.raw!==null){const raw=saved;
    integrity=raw?.version===1&&Array.isArray(raw.completed)&&raw.completed.length===state.completed.length;
    if(!integrity)notice('Saved story contains an invalid record. It remains untouched; this tab can play without saving.');
   }
   return true}
  catch{seen=null;notice('Story storage is unavailable. Progress will stay in this tab.');return false}
 }
 reload();
 function check(){
  if(conflicted)return false;
  if(!seen)return true;
  try{const latest=snapshot();if(latest.key===seen.key&&latest.raw===seen.raw)return true}
  catch{notice('Story storage could not be checked. Earlier saved progress is unchanged.');return false}
  if(owned){conflicted=true;notice('Story changed in another tab. Return to the menu to load saved progress.');return false}
  reload();notice('Story progress updated. Review the current sortie before starting.');return false;
 }
 function save(){
  if(!owned||!check())return false;
  const last=state.completed?.at(-1),receipt=arrivalReceiptKey(last);
  // A new receipt and its pending handover commit atomically. No crash or
  // reload can persist one without the other.
  if(receipt!==narrative.handover?.receipt){narrative.handover=last?{receipt,missionId:last.id,status:'pending',stage:'arrival'}:null;}
  if(state.status==='finished'&&narrative.history.epilogue==='unseen')narrative.history.epilogue='pending';
  if(!integrity){notice('Saved story contains an invalid record. It remains untouched; new progress stays in this tab.');return true}
  if(!locks?.request||!seen){notice('Safe story saving is unavailable. Keep this tab open to retain progress.');return true}
  try{const raw=JSON.stringify({...JSON.parse(engine.serializeCampaign(state)),narrative});storage.setItem(CAMPAIGN_KEY,raw);seen={key:CAMPAIGN_KEY,raw};return true}
  catch{notice('Story progress could not be saved. Keep this tab open.');return true}
 }
 async function acquire(){
  if(owned)return check();
  if(pending||!check())return false;
  if(!locks?.request){owned=true;notice('Safe story saving requires browser Web Locks. This tab can play without saving.');return true}
  const expected=seen;
  pending=true;
  return await new Promise(resolve=>{
   let replied=false;
   const done=value=>{if(replied)return;replied=true;pending=false;resolve(value)};
   try{
    locks.request(CAMPAIGN_LEGACY_KEY,{ifAvailable:true},lock=>{
     if(!lock){notice('Story is active in another tab. Close that story or return it to the menu.');done(false);return}
     if(!check()||expected?.key!==seen?.key||expected?.raw!==seen?.raw){notice('Story progress changed while opening the sortie. Review the current mission, then start again.');done(false);return}
     owned=true;
     return new Promise(unlock=>{release=unlock;done(true)});
    }).catch(()=>{notice('Story could not acquire its save lock. Try again.');done(false)});
   }catch{notice('Unable to access your saved story. Try again.');done(false)}
  });
 }
 function relinquish(){
  owned=false;
  const unlock=release;release=null;if(unlock)unlock();
  if(conflicted)reload();
 }
 function writeHistory(value){
  if(!owned||!check())return false;
  const old=narrative.history;narrative.history=normalizeLastLightHistory(value);
  if(save())return true;narrative.history=old;return false;
 }
 function enterEpilogue(){
  if(!owned||!check()||state.status!=='finished'||narrative.handover?.status!=='pending')return false;
  const h=narrative.handover,old=h.stage;h.stage='epilogue';
  if(save())return true;h.stage=old;return false;
 }
 const historyTransaction=Object.freeze({read:()=>structuredClone(narrative.history),write:writeHistory,enterEpilogue});
 function pendingArrival(){
  const h=narrative.handover,current=engine.currentMission(state);
  return h?.status==='pending'&&completion.has(state.status)&&current?.id===h.missionId?Object.freeze({...h}):null;
 }
 function finishArrival(receipt,reason){
  if(!owned||!check()||!['continue','skip'].includes(reason))return false;
  const h=narrative.handover;if(!h||h.receipt!==receipt)return false;
  if(h.status!=='pending')return true;
  if(state.status==='finished'&&narrative.history.epilogue!=='complete')return false;
  const old=h.status;h.status=reason==='skip'?'skip':'complete';
  if(save())return true;h.status=old;return false;
 }
 function advance(){
  if(!owned||!check()||pendingArrival())return false;
  const changed=state.status==='day-complete'?engine.continueDay(state):state.status==='leg-complete'?engine.continueLeg(state):false;
  return changed&&save();
 }
 return Object.freeze({historyTransaction,pendingArrival,finishArrival,advance,get state(){return state},get owned(){return owned},get pending(){return pending},get conflicted(){return conflicted},check,save,acquire,relinquish,
  reload(){if(!owned) return reload();return false},
  restart(){if(!owned||state.status!=='finished'||!check()||pendingArrival())return false;state=engine.resetCampaign();narrative=narrativeFor(state,null,null);return save()}
 });
}
