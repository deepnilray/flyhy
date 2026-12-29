// Independent save and negative-path checks. Synthetic records here never
// supply or alter the browser playthrough, which starts with an empty origin.
import assert from 'node:assert/strict';
import {makeFlightRelease} from '../src/adapters/flight-release.js';
import {createCampaignEngine} from '../src/story/campaign-engine.js';
import {createCampaignStore} from '../src/story/campaign-storage.js';
import {HISTORY_KEY,createLastLightHistory,recoverLegacyEpilogue} from '../src/story/last-light.js';
import {CAMPAIGN_KEY,CAMPAIGN_LEGACY_KEY} from '../src/adapters/release-physics/world-units.js';
import {createAccessibleController} from '../src/core/accessible-command.js';

const world=makeFlightRelease().campaignWorld(),engine=createCampaignEngine(world);
const memory=new Map(),storage={getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)};
const history=createLastLightHistory(storage),records=[];
assert.equal(engine.legs.length,8);
for(const [index,leg] of engine.legs.entries()){
 const next=engine.deserializeCampaign({version:1,completed:records}),m=engine.currentMission(next);
 assert.equal(m.id,leg.id);assert.equal(m.departure,index%2?'leknes':'airport');
 assert.equal(m.destination,index%2?'airport':'leknes');
 assert.equal(m.weather,['maritime','overcast','maritime','snow','rain','overcast','maritime','clear'][index]);
 const launch=engine.startSortie(next,{aircraft:m.recommendedAircraft});
 assert.equal(launch.missionId,m.id);assert.equal(launch.aircraft,m.recommendedAircraft);
 const target=engine.navigationTarget(next,m.from);
 assert.equal(target.type,'airport');assert.equal(target.destination,m.destination);
 assert.equal(target.optionalWaypoint.index,[2,4,3,2,4,2,3,1][index]);
 next.attempt.visited.push(target.optionalWaypoint.index);
 assert.equal(engine.navigationTarget(next,m.from).optionalWaypoint,null);
 next.attempt.touchdown={};assert.equal(engine.navigationTarget(next,m.to).type,'stop');
 const reload=engine.deserializeCampaign(engine.serializeCampaign(next));
 assert.equal(reload.status,'ready');assert.equal(reload.completed.length,index);assert(reload.resumeNotice);
 const parked={...m.from,phase:'parked',time:0,speed:0,dist:0,crashes:0,landings:0,aircraft:m.recommendedAircraft,y:world.surfaceElevation(m.from.x,m.from.z)};
 for(const bad of [{...m.to},{phase:'airborne'},{speed:10},{collided:true}]){
  const state=structuredClone(reload);engine.startSortie(state);
  assert(engine.updateSortie(state,{...parked,...bad}).failed);
  const saved=engine.deserializeCampaign(engine.serializeCampaign(state));assert.equal(saved.status,'failed');
  assert.equal(saved.completed.length,index);assert(saved.reason);engine.startSortie(saved);assert.equal(saved.retries,1);
 }
 for(const bad of [{x:parked.x+7000,time:1},{phase:'landed',landings:1},{phase:'crashed',crashes:1},{time:-1},{phase:'boundary'}]){
  const state=structuredClone(reload);engine.startSortie(state);
  assert(!engine.updateSortie(state,parked).failed);
  assert(engine.updateSortie(state,{...parked,...bad}).failed);assert.equal(state.completed.length,index);
 }
 const receipt=engine.validateCompletedRecord({id:m.id,day:m.day,leg:m.leg,aircraft:m.recommendedAircraft,from:m.departure,to:m.destination,time:1600,distance:70000,airborneTime:1500,sinkRate:1,mapScale:1,optionalWaypoints:[target.optionalWaypoint.index]},leg);
 assert(receipt);records.push(receipt);
 for(const bad of [{distance:10},{sinkRate:10},{time:30},{airborneTime:30},{to:m.departure},{aircraft:'concorde'}])
  assert.equal(engine.validateCompletedRecord({...receipt,...bad},leg),null);
 const status=index===7?'finished':index===6?'leg-complete':'day-complete';
 const input={version:1,completed:records,day:m.day,leg:m.leg,status,pendingArrival:m.id};
 const handover=engine.deserializeCampaign(engine.serializeCampaign(input));
 assert.equal(handover.pendingArrival,m.id);assert.equal(handover.status,status);
 assert(!engine.continueDay(handover));assert(!engine.continueLeg(handover));
 assert(!recoverLegacyEpilogue(history,handover,8));assert.equal(history.epilogueStatus(),'unseen');
 assert.equal(engine.deserializeCampaign({...input,pendingArrival:'other'}).pendingArrival,null);
 assert.equal(engine.deserializeCampaign({...input,completed:[...records.slice(0,-1),{...receipt,sinkRate:99}]}).pendingArrival,null);
 handover.pendingArrival=null;
 if(index<7){
  assert(index===6?engine.continueLeg(handover):engine.continueDay(handover));
  assert.equal(engine.currentMission(engine.deserializeCampaign(engine.serializeCampaign(handover))).id,engine.legs[index+1].id);
 }else assert(recoverLegacyEpilogue(history,handover,8));
}
console.log('PASS 8 routes, optional beacons, interrupted flights, bad spawns, flight jumps, false landings, receipt validation, pending handovers and day/leg transitions');

const held=new Set();
const locks={async request(key,opts,callback){
 assert.equal(key,CAMPAIGN_LEGACY_KEY);assert(opts.ifAvailable);
 if(held.has(key))return callback(null);
 held.add(key);try{return await callback({name:key})}finally{held.delete(key)}
}};
const store=()=>createCampaignStore({engine,storage,locks});
let a=store(),b=store();assert(await a.acquire());assert(!await b.acquire());
engine.startSortie(a.state);assert(a.save());
a.relinquish();await Promise.resolve();
assert(!await b.acquire());assert.equal(b.state.completed.length,0);assert(await b.acquire());
const other=JSON.stringify({version:1,completed:records,day:7,leg:1,status:'finished'});
memory.set(CAMPAIGN_KEY,other);assert(!b.save());b.relinquish();await Promise.resolve();assert.equal(b.state.status,'finished');
assert.equal(memory.get(CAMPAIGN_KEY),other);
for(const bad of ['{',JSON.stringify({version:1,completed:[records[0],records[0]]})]){
 memory.set(CAMPAIGN_KEY,bad);a=store();assert(!a.persistent);assert(await a.acquire());
 engine.startSortie(a.state);assert(a.save());a.relinquish();await Promise.resolve();assert.equal(memory.get(CAMPAIGN_KEY),bad);
}
memory.delete(CAMPAIGN_KEY);memory.set(CAMPAIGN_LEGACY_KEY,other);
a=store();assert.equal(a.state.completed.length,8);assert(!memory.has(CAMPAIGN_KEY));
assert(await a.acquire());assert(a.restart());a.relinquish();await Promise.resolve();assert.equal(store().state.completed.length,0);
assert.equal(memory.get(CAMPAIGN_LEGACY_KEY),other);
history.choose('d1-father','ask');memory.delete(HISTORY_KEY);assert.equal(history.get('d1-father'),undefined);
assert.equal(history.epilogueStatus(),'unseen');assert(!history.choose('constructor','x'));
memory.set(CAMPAIGN_KEY,JSON.stringify({...JSON.parse(other),pendingArrival:'harbour-2'}));
a=store();assert(await a.acquire());assert(!a.restart());a.relinquish();await Promise.resolve();
a=createCampaignStore({engine,storage,locks:null});assert(!a.persistent);
const full=createCampaignStore({engine,locks,storage:{getItem:storage.getItem,setItem:()=>{throw Error('quota')}}});
assert(await full.acquire());assert(full.save());assert(!full.persistent);full.relinquish();
console.log('PASS lock contention, conflicting writes, corrupt records, legacy migration, cleared history');
const map=createAccessibleController(()=>null);
const state={fdmModel:'ac07-jsbsim',physicsMode:'accessible',departed:true,wow:true,groundSpeed:35};
assert.equal(map(state,{brake:1}).brake,.42);
for(const patch of [{departed:false},{wow:false},{physicsMode:'full'},{groundSpeed:3},{fdmModel:null,aircraft:'jet'}])
 assert.equal(map({...state,...patch},{brake:1}).brake,1);
assert.equal(map(state,{brake:0}).brake,0);assert.equal(map(state,{brake:.2}).brake,.2);
console.log('PASS Accessible AC-07 held brake mapping isolated to high-speed wheel contact after flight');
