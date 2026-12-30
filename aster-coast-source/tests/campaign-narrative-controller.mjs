import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCampaignEngine} from '../src/story/campaign-engine.js';
import {createCampaignStore} from '../src/story/campaign-storage.js';
import {createLastLightHistory} from '../src/story/last-light.js';
import {makeFlightRelease} from '../src/adapters/flight-release.js';
import {CAMPAIGN_KEY} from '../src/adapters/release-physics/world-units.js';
const source=readFileSync(new URL('../src/story/play-controller.js',import.meta.url),'utf8');
const transformed=source.replace(/^import (\{[^}]+\}) from '[^']+';$/gm,'const $1=globalThis.__playTestMocks;');
const engine=createCampaignEngine(makeFlightRelease().campaignWorld());
const receipts=JSON.parse(readFileSync(new URL('../verification/campaign-actual-solver-results.json',import.meta.url),'utf8')).story.completed;
const memory=new Map([[CAMPAIGN_KEY,JSON.stringify({version:1,day:5,leg:0,status:'day-complete',attempts:5,completed:receipts.slice(0,5)})]]);
const storage={getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)};
let held=false;const locks={request(_name,_opts,cb){if(held)return Promise.resolve(cb(null));held=true;return Promise.resolve(cb({})).finally(()=>{held=false})}};
const flush=()=>new Promise(r=>setImmediate(r));
let generation=0;
async function setup(acceptReceipt=null){
 let store,history,scene=null,running=false,events=new Map(),notices=[],active=false;
 globalThis.addEventListener=(type,fn)=>events.set(type,fn);
 const show=(kind,m,_session,done)=>{assert(store.owned,'scene exposed before lease');scene={kind,mission:m.id,done};return true};
 const end=reason=>{const old=scene;scene=null;old?.done(reason)};
 // Actual play controller with ordinary UI/session test doubles; actual
 // validated campaign engine/store and prior real solver receipts.
 const controllerEngine=acceptReceipt?Object.freeze({...engine,updateSortie(state,flight){
  // Test-only replay of an already accepted real solver receipt at the
  // observer boundary. This tests UI/lock plumbing, not flight acceptance.
  if(flight.testReceipt!==acceptReceipt.id)return {failed:false};
  assert.equal(engine.currentMission(state).id,acceptReceipt.id);state.completed.push(acceptReceipt);state.status='day-complete';state.attempt=null;
  return {legCompleted:true,record:acceptReceipt,mission:engine.currentMission(state),finished:false};
 }}):engine;
 globalThis.__playTestMocks={
  createOfflineStory:(_root,h)=>{history=h;return {get active(){return !!scene},opening:(...args)=>show('opening',...args),arrival:(...args)=>show('arrival',...args),resumeEpilogue:(...args)=>show('epilogue',...args),close:()=>end('menu'),snapshot:()=>scene?{phase:scene.kind,mission:scene.mission}:{phase:'idle'}}},
  createLastLightHistory,createOpeningFilm(){throw Error('unexpected film')},openingFilm:null,
  createCampaignEngine:()=>controllerEngine,createCampaignStore:()=>store=createCampaignStore({engine:controllerEngine,storage,locks,onNotice:m=>notices.push(m)}),
  createJournal:()=>({start(){},observe(){},finalize(){},snapshot:()=>({})}),
  createStoryUI:()=>({story:true,notice:m=>notices.push(m),updateMenu(){},setRunning(v){running=v},observe(){}})
 };
 const elements=new Map(),root={getElementById(id){if(!elements.has(id))elements.set(id,{value:id==='aircraft'?'prop':'full',querySelectorAll:()=>[],addEventListener(type,fn){this[type]=fn}});return elements.get(id)}};
 const flight={campaignWorld:()=>({}),points:()=>[],spawnAc07:async()=>({phase:'parked'}),disposeState(){}};
 const session={prepareAircraft(){},suspendPresentation(){return true},setEnvironment(){},reset(){return true},start(){active=true},stop(){active=false}};
 const url='data:text/javascript;base64,'+Buffer.from(transformed+'\n// '+(++generation)).toString('base64');
 const {createPlayController}=await import(url),controller=createPlayController({flight,root,query:new URLSearchParams('play=story')});
 await controller.initialState();controller.attachSession(session);
 return {root,controller,events,notices,end,get scene(){return scene},get store(){return store},get history(){return history},get running(){return running},get active(){return active},click:async()=>{root.getElementById('start').click();await flush()}};
}
let a=await setup();assert.equal(a.controller.snapshot().pendingHandover.missionId,'ferry-1');await a.click();assert.equal(a.scene.kind,'arrival');assert(a.store.owned);
assert(a.history.choose('d5-account','protected'));a.end('menu');await flush();assert(!a.store.owned);assert.equal(a.controller.snapshot().pendingHandover.missionId,'ferry-1');
a=await setup();await a.click();assert.equal(a.scene.mission,'ferry-1');assert.equal(a.history.get('d5-account'),'protected');
// pagehide closes while preserving the pending handover and releases lease;
// pageshow then reopens this same receipt rather than jumping to Day 6.
a.events.get('pagehide')();await flush();assert.equal(a.scene,null);assert(!a.store.owned);assert.equal(a.controller.snapshot().pendingHandover.missionId,'ferry-1');
a.events.get('pageshow')({persisted:true});await a.click();assert.equal(a.scene.mission,'ferry-1');a.end('continue');await flush();assert(!a.store.owned);assert.equal(a.controller.snapshot().pendingHandover,null);
await a.click();assert.equal(a.store.state.day,6);assert.equal(a.store.state.status,'ready');assert.equal(a.scene,null);assert(!a.running);assert(!a.store.owned);
await a.click();assert.equal(a.scene.kind,'opening');assert.equal(a.scene.mission,'repair-1');assert(a.store.owned);a.end('menu');await flush();assert(!a.store.owned);
assert.equal(JSON.parse(memory.get(CAMPAIGN_KEY)).completed.length,5);
// Exercise the *live observer* boundary as well: the old code released the
// lease here before queueMicrotask opened the nonfinal handover.
a=await setup(receipts[5]);await a.click();assert.equal(a.scene.kind,'opening');a.end('continue');await flush();assert(a.running&&a.active&&a.store.owned);
a.controller.observe({phase:'landed',testReceipt:'repair-1'});assert(a.store.owned,'lease released at receipt before arrival');assert.equal(a.controller.snapshot().pendingHandover.missionId,'repair-1');
await flush();assert.equal(a.scene.kind,'arrival');assert(a.store.owned);assert(a.history.choose('d6-hall','come'));a.end('menu');await flush();assert(!a.store.owned);a=await setup();await a.click();assert.equal(a.scene.mission,'repair-1');assert.equal(a.history.get('d6-hall'),'come');a.end('continue');await flush();assert.equal(JSON.parse(memory.get(CAMPAIGN_KEY)).completed.length,6);assert.equal(a.controller.snapshot().pendingHandover,null);
// A manual/old-client canonical overwrite can bypass Web Locks. The actual
// storage event must close the stale choice-free modal immediately, release
// its lease and reload exactly the external ledger without rewriting it.
const seeded=JSON.parse(memory.get(CAMPAIGN_KEY));seeded.narrative.handover.status='pending';memory.set(CAMPAIGN_KEY,JSON.stringify(seeded));
a=await setup();await a.click();assert.equal(a.scene.kind,'arrival');assert(a.store.owned);
const external=JSON.parse(memory.get(CAMPAIGN_KEY));external.attempts+=1;const externalRaw=JSON.stringify(external);memory.set(CAMPAIGN_KEY,externalRaw);
a.events.get('storage')({key:CAMPAIGN_KEY});await flush();assert.equal(a.scene,null,'stale modal remained after external overwrite');assert(!a.store.owned);assert.equal(memory.get(CAMPAIGN_KEY),externalRaw);assert.equal(a.store.state.attempts,external.attempts);assert.equal(a.controller.snapshot().pendingHandover.missionId,'repair-1');
console.log('PASS actual controller handover Back/reload/pagehide/pageshow, lease, immutable Day 5 choice, distinct Next Day and opening scene, no duplicate receipt or flight launch; immediate external-write conflict closes owned modal');
