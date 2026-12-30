// An isolated, bounded log of committed simulation poses. Never advances flight or campaign.
export const INK_KEY='aster-coast-flight-log-ink-v1';
export const POINT_LIMIT=1500,LOG_LIMIT=8;
const OUTCOMES=new Set(['delivered','failed','interrupted','landed','crashed']);
const finite=(v)=>typeof v==='number'&&Number.isFinite(v);
const sample=s=>[s?.time,s?.x,s?.z,s?.y].every(finite)?[s.time,s.x,s.z,s.y]:null;
const cleanStr=v=>typeof v==='string'?v.slice(0,120):'';
const validId=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
function uuid(){if(globalThis.crypto?.randomUUID)return crypto.randomUUID();if(!globalThis.crypto?.getRandomValues)throw Error('UUID unavailable');const a=crypto.getRandomValues(new Uint8Array(16));a[6]=a[6]&15|64;a[8]=a[8]&63|128;const h=[...a].map(x=>x.toString(16).padStart(2,'0')).join('');return [h.slice(0,8),h.slice(8,12),h.slice(12,16),h.slice(16,20),h.slice(20)].join('-')}
function receipt(value){if(!value||typeof value!=='object'||!cleanStr(value.id)||![value.day,value.leg,value.time,value.distance,value.airborneTime,value.sinkRate,value.mapScale].every(finite))return null;return{ id:cleanStr(value.id),day:value.day,leg:value.leg,time:value.time,distance:value.distance,airborneTime:value.airborneTime,sinkRate:value.sinkRate,mapScale:value.mapScale,from:cleanStr(value.from),to:cleanStr(value.to),aircraft:cleanStr(value.aircraft)}}
const planPoints=value=>Array.isArray(value)?value.slice(0,32).filter(p=>p&&finite(p.x)&&finite(p.z)).map(p=>({x:p.x,z:p.z,name:cleanStr(p.name)})):[];
function sanitize(raw){
 if(!raw||!validId(raw.id)||!OUTCOMES.has(raw.outcome)||!['story','free'].includes(raw.mode)||!finite(raw.created)||!finite(raw.interval)||raw.interval<1||!Array.isArray(raw.points)||!raw.points.length||raw.points.length>POINT_LIMIT)return null;
 const points=[];for(const p of raw.points){if(!Array.isArray(p)||p.length!==4||!p.every(finite)||(points.length&&p[0]<=points.at(-1)[0]))return null;points.push(p.slice())}
 const r=raw.outcome==='delivered'?receipt(raw.receipt):null;if(raw.outcome==='delivered'&&(!r||raw.mode!=='story'||r.id!==raw.mission))return null;
 return{id:raw.id,created:raw.created,interval:raw.interval,mode:raw.mode,mission:cleanStr(raw.mission),aircraft:cleanStr(raw.aircraft),outcome:raw.outcome,reason:cleanStr(raw.reason),points,plan:planPoints(raw.plan),receipt:r};
}
export function parseInk(raw){if(typeof raw==='string'){if(raw.length>2000000)return[];try{raw=JSON.parse(raw)}catch{return[]}}if(!Array.isArray(raw))return[];const ids=new Set();return raw.slice(0,LOG_LIMIT).map(sanitize).filter(r=>r&&!ids.has(r.id)&&ids.add(r.id))}
export function createFlightInk({storage=null,onNotice=()=>{},newId=uuid,now=Date.now}={}){
 let active=null,records=[],volatile=false;
 const load=()=>{try{if(storage&&!volatile)records=parseInk(storage.getItem(INK_KEY))}catch{onNotice('Flight log could not be read.')}return records};
 load();
 function start(state,{mode='free',mission='',aircraft='',plan=[]}={}){
  active=null;const p=sample(state);if(!p)return;try{active={id:newId(),created:now(),interval:1,mode:mode==='story'?'story':'free',mission:cleanStr(mission),aircraft:cleanStr(aircraft),plan:planPoints(plan),points:[p],last:p}}catch{onNotice('Flight log could not be started.')}
 }
 function observe(state){if(!active)return;const p=sample(state);if(!p||p[0]<active.last[0])return;active.last=p;if(p[0]-active.points.at(-1)[0]<active.interval)return;
  if(active.points.length>=POINT_LIMIT-1){active.points=active.points.filter((_,i)=>i%2===0);active.interval*=2}
  active.points.push(p);
 }
 function finalize(state,outcome='interrupted',{accepted=null,reason=''}={}){
  if(!active)return null;observe(state);const a=active;active=null;const last=a.points.at(-1);if(a.last[0]>last[0])a.points.push(a.last);else if(a.last[0]===last[0])a.points[a.points.length-1]=a.last;
  const r=receipt(accepted);if(outcome==='delivered'&&(!r||r.id!==a.mission||a.mode!=='story'))outcome='failed';if(!OUTCOMES.has(outcome))outcome='interrupted';
  const entry=sanitize({...a,outcome,reason,receipt:r});if(!entry)return null;
  const previous=records;try{if(storage){const persisted=parseInk(storage.getItem(INK_KEY));records=[entry,...persisted.filter(v=>v.id!==entry.id)].slice(0,LOG_LIMIT);storage.setItem(INK_KEY,JSON.stringify(records))}else records=[entry,...records.filter(v=>v.id!==entry.id)].slice(0,LOG_LIMIT)}catch{volatile=true;records=[entry,...previous.filter(v=>v.id!==entry.id)].slice(0,LOG_LIMIT);onNotice('Flight log is available until this page closes; storage was unavailable.')}
  return structuredClone(entry);
 }
 return Object.freeze({start,observe,finalize,load,snapshot:()=>structuredClone(records),current:()=>active?{id:active.id,interval:active.interval,samples:active.points.length}:null});
}
