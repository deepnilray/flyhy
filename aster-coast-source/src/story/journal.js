import {JOURNAL_KEY,JOURNAL_LEGACY_KEY,MAP_SCALE,LEGACY_MAP_SCALE,recordedScale} from '../adapters/release-physics/world-units.js';
import {newJournalEvent,foldPilotRecord,readPilotJournal,persistPilotJournal} from './pilot-journal-events.js';

const ROUTES=new Set(['first','coast','highland','west']);
const metric=n=>Number.isFinite(n)?Math.max(0,n):0;
export function journalOptions(placeCount){
 const validPlace=i=>Number.isInteger(i)&&i>=0&&i<placeCount;
 const record=i=>({route:ROUTES.has(i.route)?i.route:'free',outcome:['complete','ended','landed','crashed'].includes(i.outcome)?i.outcome:'ended',time:metric(i.time),distance:metric(i.distance),altitude:metric(i.altitude),mapScale:recordedScale(i.mapScale)??LEGACY_MAP_SCALE,landings:Math.floor(metric(i.landings)),discovered:Math.floor(metric(i.discovered)),...(i.route==='west'?{score:Math.min(100,metric(i.score))}:{})});
 function parseSnapshot(raw){
  let t;try{t=typeof raw==='string'?JSON.parse(raw):raw}catch{}
  if(!t||typeof t!=='object')t={};
  const seen=[...new Set(Array.isArray(t.seen)?t.seen.filter(validPlace):[])].sort((a,b)=>a-b),completed={};
  for(const route of ROUTES){const s=t.completed?.[route];if(s&&metric(s.count)>0)completed[route]={count:Math.min(9999,Math.floor(metric(s.count))),best:metric(s.best),distance:metric(s.distance),mapScale:recordedScale(s.mapScale)??LEGACY_MAP_SCALE,legacyBest:metric(s.legacyBest),legacyDistance:metric(s.legacyDistance),legacyBestScore:Math.min(100,metric(s.legacyBestScore)),...(route==='west'?{bestScore:Math.min(100,metric(s.bestScore))}:{})}}
  const history=Array.isArray(t.history)?t.history.filter(i=>i&&typeof i==='object').slice(0,10).map(record):[];
  return {seen,completed,history};
 }
 return {canonicalKey:JOURNAL_KEY,legacyKey:JOURNAL_LEGACY_KEY,parseSnapshot,validPlace,parseRecord:r=>r&&r.mapScale===MAP_SCALE?record(r):null,applyRecord:(journal,r)=>foldPilotRecord(journal,r,{mapScale:MAP_SCALE,legacyScale:LEGACY_MAP_SCALE,validRoute:r=>ROUTES.has(r)})};
}
export function createJournal({placeCount,storage=globalThis.localStorage,onNotice=()=>{}}){
 const options=journalOptions(placeCount);
 let entry=null,maxAlt=0,value=options.parseSnapshot(null);
 function load(){try{value=readPilotJournal(storage,options,entry)}catch{onNotice('Pilot journal could not be read. Saved records remain untouched.')};return value}
 load();
 function save(){
  if(!entry||(!entry.seen.length&&!entry.record))return;
  try{value=persistPilotJournal(storage,options,entry).value}catch{onNotice('Pilot journal could not be saved. Earlier records remain untouched.')}
 }
 function observe(state){
  if(!entry)return;
  maxAlt=Math.max(maxAlt,metric(state.y));
  const seen=[...new Set([...entry.seen,...(state.discovered||[]).filter(options.validPlace)])];
  if(seen.length!==entry.seen.length){entry.seen=seen;save()}
 }
 function finalize(state,outcome='ended'){
  if(!entry||!state||entry.record)return;
  observe(state);
  if(state.time<8&&outcome!=='complete'&&outcome!=='crashed')return;
  entry.record={route:'free',outcome,time:Math.round(metric(state.time)),distance:Math.round(metric(state.dist)),altitude:Math.round(maxAlt),mapScale:MAP_SCALE,landings:Math.floor(metric(state.landings)),discovered:(state.discovered||[]).filter(options.validPlace).length};
  entry.recordedAt=Date.now();save();
 }
 return Object.freeze({start(){entry=newJournalEvent();maxAlt=0},observe,finalize,load,snapshot:()=>structuredClone(value)});
}
