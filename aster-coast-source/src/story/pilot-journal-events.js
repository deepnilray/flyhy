// One independent, synchronous key per flight. Unlike a shared snapshot,
// concurrent pagehide writes cannot erase each other, and re-saving the
// same flight updates its one key rather than incrementing its count.
// Existing canonical/legacy data becomes an immutable base on first save.
// The old canonical key remains a best-effort compatibility mirror only.
export const JOURNAL_BASE_KEY = 'lofoten-pilot-journal-v3-base-scale100';
export const JOURNAL_EVENT_PREFIX = 'lofoten-pilot-journal-v3-event-scale100:';
const eventKey = id => JOURNAL_EVENT_PREFIX+id;
const validId = id => typeof id==='string' && /^[0-9a-f]{32}$/.test(id);
export function newJournalEvent() {
 const bytes=new Uint8Array(16);
 globalThis.crypto.getRandomValues(bytes);
 return {id:[...bytes].map(n=>n.toString(16).padStart(2,'0')).join(''),seen:[],record:null,recordedAt:0};
}
function keys(storage) {
 // Snapshot names first; per-flight keys are append-only and never removed by us.
 return Array.from({length:storage.length},(_,i)=>storage.key(i))
  .filter(k=>typeof k==='string'&&k.startsWith(JOURNAL_EVENT_PREFIX));
}
function parseEvent(text,key,{validPlace,parseRecord}) {
 let e;try{e=JSON.parse(text)}catch{return null}
 if(!e||e.version!==1||!validId(e.id)||eventKey(e.id)!==key)return null;
 const seen=Array.isArray(e.seen)?[...new Set(e.seen.filter(validPlace))]:[];
 const rec=e.record===null?null:parseRecord(e.record);
 if(e.record!==null&&!rec)return null;
 if(rec&&(!Number.isSafeInteger(e.recordedAt)||e.recordedAt<=0))return null;
 return {...e,seen,record:rec,recordedAt:rec?e.recordedAt:0};
}
function readBase(storage,options) {
 const {canonicalKey,legacyKey,parseSnapshot}=options;
 const raw=storage.getItem(JOURNAL_BASE_KEY);
 if(raw!==null){
  const base=JSON.parse(raw);
  if(base?.version!==1||!(base.raw===null||typeof base.raw==='string'))
    throw Error('Invalid pilot journal base; not overwriting it');
  return parseSnapshot(base.raw);
 }
 // No base but events implies externally altered storage; reconstructing
 // from the materialized mirror could double-count. Fail conservatively.
 if(keys(storage).length)throw Error('Pilot journal base missing; saved events retained');
 return parseSnapshot(storage.getItem(canonicalKey)??storage.getItem(legacyKey));
}
export function readPilotJournal(storage,options,pending=null) {
 const result=readBase(storage,options);
 const table=new Map();
 for(const key of keys(storage)){
  const e=parseEvent(storage.getItem(key),key,options);
  // Do not silently omit corrupt flight entries, then materialize a lossy mirror.
  if(!e)throw Error('Invalid pilot journal event; saved records retained');
  table.set(e.id,e);
 }
 if(pending&&(pending.seen.length||pending.record)) {
  const e=parseEvent(JSON.stringify({version:1,...pending}),eventKey(pending.id),options);
  if(!e)throw Error('Invalid pending pilot journal event');
  table.set(e.id,e);
 }
 const ordered=[...table.values()].sort((a,b)=>a.recordedAt-b.recordedAt||a.id.localeCompare(b.id));
 const seen=new Set(result.seen);
 for(const e of ordered){
  for(const i of e.seen)seen.add(i);
  if(e.record)options.applyRecord(result,e.record);
 }
 result.seen=[...seen].sort((a,b)=>a-b);
 return result;
}
export function persistPilotJournal(storage,options,event) {
 const {canonicalKey,legacyKey}=options;
 // Read old snapshot before checking for the base. If another tab creates
 // the base and mirror between these operations, its base takes precedence.
 const prior=storage.getItem(canonicalKey)??storage.getItem(legacyKey);
 if(storage.getItem(JOURNAL_BASE_KEY)===null){
  if(keys(storage).length)throw Error('Pilot journal base missing; no overwrite');
  if(storage.getItem(JOURNAL_BASE_KEY)===null)
   storage.setItem(JOURNAL_BASE_KEY,JSON.stringify({version:1,raw:prior}));
 }
 // Validate base and existing events before accepting a new write.
 readPilotJournal(storage,options);
 const raw=JSON.stringify({version:1,...event});
 const checked=parseEvent(raw,eventKey(event.id),options);
 if(!checked)throw Error('Invalid pilot journal event');
 const oldRaw=storage.getItem(eventKey(event.id));
 if(oldRaw!==null) {
  const old=parseEvent(oldRaw,eventKey(event.id),options);
  if(!old)throw Error('Invalid stored event; not overwriting it');
  if(old.record&&JSON.stringify(old.record)!==JSON.stringify(checked.record))
   throw Error('Flight journal record already finalized');
  checked.seen=[...new Set([...old.seen,...checked.seen])];
  if(old.record)checked.recordedAt=old.recordedAt;
 }
 storage.setItem(eventKey(event.id),JSON.stringify(checked));
 const value=readPilotJournal(storage,options);
 // A mirror race cannot corrupt the base or unique event keys; future
 // reads always derive the complete state. A quota failure on the optional
 // mirror does not mean the already persisted event was lost.
 let mirrored=true;
 try{storage.setItem(canonicalKey,JSON.stringify(value))}catch{mirrored=false}
 return {value,mirrored};
}
export function foldPilotRecord(journal,record,{mapScale,legacyScale,validRoute}) {
 journal.history.unshift(record);
 journal.history.splice(10);
 if(record.outcome!=='complete'||!validRoute(record.route))return;
 const previous=journal.completed[record.route],same=previous?.mapScale===mapScale,legacy=previous?.mapScale===legacyScale;
 journal.completed[record.route]={
  count:Math.min(9999,(previous?.count||0)+1),
  best:same?Math.min(previous.best,record.time):record.time,
  distance:record.distance,mapScale,
  legacyBest:legacy?previous.best:previous?.legacyBest||0,
  legacyDistance:legacy?previous.distance:previous?.legacyDistance||0,
  legacyBestScore:legacy?previous.bestScore||0:previous?.legacyBestScore||0,
  ...(record.route==='west'?{bestScore:Math.max(same?previous.bestScore||0:0,record.score||0)}:{})
 };
}
