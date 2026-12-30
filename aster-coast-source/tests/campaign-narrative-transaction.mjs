import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCampaignEngine} from '../src/story/campaign-engine.js';
import {createCampaignStore,arrivalReceiptKey} from '../src/story/campaign-storage.js';
import {createLastLightHistory,HISTORY_KEY,opening,arrival} from '../src/story/last-light.js';
import {makeFlightRelease} from '../src/adapters/flight-release.js';
import {CAMPAIGN_KEY,CAMPAIGN_LEGACY_KEY} from '../src/adapters/release-physics/world-units.js';
// Real campaign engine and previously accepted solver receipts. This tests
// persistence/control flow, not a new simulated or manual flight.
const engine=createCampaignEngine(makeFlightRelease().campaignWorld());
const receipts=JSON.parse(readFileSync(new URL('../verification/campaign-actual-solver-results.json',import.meta.url),'utf8')).story.completed;
assert.equal(receipts.length,8);for(let i=0;i<8;i++)assert(engine.validateCompletedRecord(receipts[i],engine.legs[i]));
function fixture(seed={}){
 const data=new Map(Object.entries(seed));let holder=null,writes=0;
 const storage={getItem:k=>data.get(k)??null,setItem(k,v){writes++;data.set(k,v)}};
 const locks={request(name,opts,cb){assert.equal(name,CAMPAIGN_LEGACY_KEY);assert(opts.ifAvailable);if(holder)return Promise.resolve(cb(null));const token={};holder=token;return Promise.resolve(cb(token)).finally(()=>{if(holder===token)holder=null})}};
 const create=()=>createCampaignStore({engine,storage,locks});
 const history=s=>createLastLightHistory(storage,s.historyTransaction);
 return {data,storage,locks,create,history,writes:()=>writes};
}
const flush=()=>new Promise(r=>setImmediate(r));
const f=fixture(),first=f.create(),h=f.history(first);
assert.equal(f.writes(),0);assert.equal(h.choose('d1-father','ask'),false);assert.equal(f.writes(),0);
assert(await first.acquire());assert(h.choose('d1-father','ask'));assert.equal(JSON.parse(f.data.get(CAMPAIGN_KEY)).narrative.history.choices['d1-father'],'ask');assert(!f.data.has(HISTORY_KEY));
const second=f.create();assert.equal(await second.acquire(),false);assert.equal(f.history(second).choose('d1-father','carry'),false);
first.relinquish();await flush();assert(await second.acquire());assert.equal(f.history(second).get('d1-father'),'ask');assert(!f.history(second).choose('d1-father','carry'));second.relinquish();await flush();
let store=f.create(),priorKey=null;const observed=[];
for(const [i,r]of receipts.entries()){
 assert(await store.acquire());const m=engine.currentMission(store.state);assert.equal(m.id,r.id);assert.equal(store.state.status,'ready');
 const hh=f.history(store);
 for(const e of opening(m,hh))if(e.options&&!hh.get(e.id))assert(hh.choose(e.id,e.options[0].id));
 // Reuse the exact previous actual solver receipt at its real completion
 // point. No production state teleport, no proof of new physical flight.
 store.state.completed.push(r);store.state.attempts=i+1;store.state.attemptsThisLeg=1;store.state.status=i===7?'finished':i===6?'leg-complete':'day-complete';
 const before=f.writes();assert(store.save());assert.equal(f.writes(),before+1);
 const saved=JSON.parse(f.data.get(CAMPAIGN_KEY)),key=arrivalReceiptKey(r),pending=store.pendingArrival();
 assert.equal(saved.completed.length,i+1);assert.equal(saved.narrative.handover.receipt,key);assert.equal(saved.narrative.handover.status,'pending');assert.equal(pending.missionId,r.id);assert.equal(pending.stage,'arrival');
 assert.equal(store.advance(),false);assert.equal(store.finishArrival(key,'menu'),false);if(priorKey)assert.equal(store.finishArrival(priorKey,'continue'),false);
 const blocked=f.create();assert.equal(await blocked.acquire(),false);
 for(const e of arrival(m,hh))if(e.options&&!hh.get(e.id))assert(hh.choose(e.id,e.options[0].id));
 store.relinquish();await flush();store=f.create();assert.equal(store.pendingArrival().receipt,key);
 assert(await store.acquire());const resumed=f.history(store);assert.deepEqual(resumed.snapshot(),hh.snapshot());
 if(i===7){
  assert.equal(store.restart(),false);assert.equal(store.finishArrival(key,'continue'),false);
  assert(resumed.enterEpilogue());assert.equal(store.pendingArrival().stage,'epilogue');assert(resumed.choose('epilogue-seat','sit'));assert(resumed.recordFilm('epilogue','finished'));
  store.relinquish();await flush();store=f.create();assert.equal(store.pendingArrival().stage,'epilogue');assert(await store.acquire());
  const ep=f.history(store);assert.equal(ep.film('epilogue'),'finished');assert(!ep.recordFilm('epilogue','skip'));assert(ep.completeEpilogue());
 }
 assert(store.finishArrival(key,i===2?'skip':'continue'));assert.equal(store.pendingArrival(),null);assert(store.finishArrival(key,'continue'));
 observed.push({id:r.id,receipt:key,status:JSON.parse(f.data.get(CAMPAIGN_KEY)).narrative.handover.status});
 if(i!==7)assert(store.advance());store.relinquish();await flush();store=f.create();assert.equal(store.pendingArrival(),null);priorKey=key;
}
assert.equal(store.state.completed.length,8);assert.equal(f.history(store).epilogueStatus(),'complete');assert.equal(f.history(store).get('d5-account'),'signed');assert.equal(f.history(store).get('d6-hall'),'come');
assert(await store.acquire());assert(store.restart());assert.equal(store.state.completed.length,0);assert.deepEqual(f.history(store).snapshot().choices,{});assert.equal(f.history(store).epilogueStatus(),'unseen');store.relinquish();await flush();
// Legacy saved current Day 5 may have lost the scene; recover precisely this
// receipt without changing validated earlier records or older history.
const legacy=(count,status,day,leg=0)=>JSON.stringify({version:1,day,leg,status,attempts:count,completed:receipts.slice(0,count)});
const oldHistory=JSON.stringify({version:1,choices:{'d1-father':'carry','d4-home':'struggle'},films:{},epilogue:'unseen'});
let old=fixture({[CAMPAIGN_KEY]:legacy(5,'day-complete',5),[HISTORY_KEY]:oldHistory}),m=old.create();
assert.equal(old.writes(),0);assert.equal(m.pendingArrival().missionId,'ferry-1');assert.equal(old.history(m).get('d4-home'),'struggle');assert(await m.acquire());assert(old.history(m).choose('d5-account','protected'));assert.equal(old.data.get(HISTORY_KEY),oldHistory);m.relinquish();await flush();assert.equal(old.create().pendingArrival().missionId,'ferry-1');
old=fixture({[CAMPAIGN_KEY]:legacy(5,'ready',6),[HISTORY_KEY]:oldHistory});assert.equal(old.create().pendingArrival(),null);
old=fixture({[CAMPAIGN_KEY]:legacy(8,'finished',7,1),[HISTORY_KEY]:oldHistory});m=old.create();assert.equal(old.writes(),0);assert.equal(m.pendingArrival().stage,'epilogue');assert.equal(old.history(m).epilogueStatus(),'pending');
old=fixture({[CAMPAIGN_KEY]:legacy(8,'finished',7,1),[HISTORY_KEY]:JSON.stringify({version:1,choices:{},films:{epilogue:'finished'},epilogue:'complete'})});m=old.create();assert.equal(m.pendingArrival(),null);assert.equal(old.history(m).film('epilogue'),'finished');
// Simulate a stale external/legacy writer while a scene holds the lease.
const conflict=fixture(),c=conflict.create();assert(await c.acquire());assert(conflict.history(c).choose('d1-father','ask'));const external=legacy(1,'day-complete',1);conflict.data.set(CAMPAIGN_KEY,external);assert.equal(conflict.history(c).choose('d4-home','work'),false);assert.equal(conflict.data.get(CAMPAIGN_KEY),external);c.relinquish();await flush();assert.equal(c.pendingArrival().missionId,'letters-1');
console.log(JSON.stringify({pass:true,actualPriorReceipts:observed,openingChoiceLease:true,atomicReceiptAndPending:true,allEightArrivalReloads:true,legacyMigration:true,legacySeparateKeyUnchanged:true,staleWriterHeld:true,finalFilmIdempotent:true,restartAtomic:true},null,2));
