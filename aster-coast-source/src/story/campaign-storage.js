import {CAMPAIGN_KEY,CAMPAIGN_LEGACY_KEY,readScaleSnapshot} from '../adapters/release-physics/world-units.js';

// Share the old release's lock and canonical record. Initial inspection never
// migrates or writes anything; an exclusive story owner commits transitions.
export function createCampaignStore({engine,storage=globalThis.localStorage,locks=globalThis.navigator?.locks,onNotice=()=>{}}){
 let seen=null, state=engine.newCampaign(),release=null,pending=false,owned=false,conflicted=false,integrity=true,writeFailed=false;
 const notice=onNotice;
 const snapshot=()=>readScaleSnapshot(storage,CAMPAIGN_KEY,CAMPAIGN_LEGACY_KEY);
 function reload(){
  try{seen=snapshot();state=engine.deserializeCampaign(seen.raw,seen.key===CAMPAIGN_LEGACY_KEY);conflicted=false;integrity=true;writeFailed=false;
   // Keep malformed envelopes and rejected receipt tails byte-for-byte intact.
   // Valid older deliveries may still be played from in-memory without silently
   // replacing an unrecognized or corrupted historical save.
   if(seen.raw!==null){let raw;try{raw=JSON.parse(seen.raw)}catch{}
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
  if(!integrity){notice('Saved story contains an invalid record. It remains untouched; new progress stays in this tab.');return true}
  if(!locks?.request||!seen){notice('Safe story saving is unavailable. Keep this tab open to retain progress.');return true}
  try{const raw=engine.serializeCampaign(state);storage.setItem(CAMPAIGN_KEY,raw);writeFailed=false;seen={key:CAMPAIGN_KEY,raw};return true}
  catch{writeFailed=true;notice('Story progress could not be saved. Keep this tab open.');return true}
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
     if(!lock){notice('Story is active in another tab. Close that story or return it to the menu.',true);done(false);return}
     if(!check()||expected?.key!==seen?.key||expected?.raw!==seen?.raw){notice('Story progress changed while opening the sortie. Review the current mission, then start again.');done(false);return}
     owned=true;
     return new Promise(unlock=>{release=unlock;done(true)});
    }).catch(()=>{notice('Story could not acquire its save lock. Try again.');done(false)});
   }catch{notice('Story save lock unavailable. Try again.');done(false)}
  });
 }
 function relinquish(){
  owned=false;
  const unlock=release;release=null;if(unlock)unlock();
  if(conflicted)reload();
 }
 return Object.freeze({get state(){return state},get persistent(){return !!(seen&&integrity&&!writeFailed&&locks?.request)},get owned(){return owned},get pending(){return pending},get conflicted(){return conflicted},check,save,acquire,relinquish,
  reload(){if(!owned) return reload();return false},
  restart(){if(!owned||state.status!=='finished'||state.pendingArrival||!check())return false;state=engine.resetCampaign();return save()}
 });
}
