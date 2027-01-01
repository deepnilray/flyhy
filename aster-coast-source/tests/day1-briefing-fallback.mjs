import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCampaignEngine} from '../src/story/campaign-engine.js';
import {createCampaignStore} from '../src/story/campaign-storage.js';
import {createLastLightHistory,opening} from '../src/story/last-light.js';
import {makeFlightRelease} from '../src/adapters/flight-release.js';
import {openingFilm} from '../src/story/offline-media.js';

const source=readFileSync(new URL('../src/story/play-controller.js',import.meta.url),'utf8');
const transformed=source.replace(/^import (\{[^}]+\}) from '[^']+';$/gm,'const $1=globalThis.__playTestMocks;');
const engine=createCampaignEngine(makeFlightRelease().campaignWorld());
const flush=()=>new Promise(r=>setImmediate(r));
let generation=0;
async function setup(showFailure=null){
 let store,history,scene=null,callback=null,filmActive=false;
 let attempts=0;
 const data=new Map();
 const storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
 let held=false;const locks={request(_n,_o,cb){if(held)return Promise.resolve(cb(null));held=true;return Promise.resolve(cb({})).finally(()=>{held=false})}};
 const film={get active(){return filmActive},show(cb){attempts++;if(showFailure==='throw')throw Error('unavailable');if(showFailure==='false')return false;assert(store.owned);filmActive=true;callback=cb;return true},close(){if(filmActive)finishFilm('menu')},snapshot:()=>({active:filmActive})};
 const finishFilm=reason=>{assert(filmActive);filmActive=false;const cb=callback;callback=null;cb(reason)};
 const endScene=reason=>{const old=scene;scene=null;old?.done(reason)};
 globalThis.addEventListener=()=>{};
 globalThis.__playTestMocks={
  createOfflineStory:(_root,h)=>{history=h;return {get active(){return !!scene},opening(m,_s,done,opts){assert(store.owned);scene={mission:m.id,entries:opening(m,h,opts),brief:opts.brief,done};return true},close:()=>endScene('menu'),snapshot:()=>scene?{phase:'opening'}:{phase:'idle'}}},
  createLastLightHistory,createOpeningFilm:()=>film,openingFilm,
  createCampaignEngine:()=>engine,createCampaignStore:()=>store=createCampaignStore({engine,storage,locks}),
  createJournal:()=>({start(){},observe(){},finalize(){},snapshot:()=>({})}),
  createStoryUI:()=>({story:true,notice(){},updateMenu(){},setRunning(){},observe(){}})
 };
 const elements=new Map(),root={getElementById(id){if(!elements.has(id))elements.set(id,{value:id==='aircraft'?'prop':'full',querySelectorAll:()=>[],addEventListener(type,fn){this[type]=fn}});return elements.get(id)}};
 const flight={campaignWorld:()=>({}),points:()=>[],spawnAc07:async()=>({phase:'parked'}),disposeState(){}};
 const session={prepareAircraft(){},suspendPresentation(){return true},setEnvironment(){},reset(){return true},start(){},stop(){}};
 const url='data:text/javascript;base64,'+Buffer.from(transformed+'\n// '+(++generation)).toString('base64');
 const {createPlayController}=await import(url),controller=createPlayController({flight,root,query:new URLSearchParams('play=story')});
 await controller.initialState();controller.attachSession(session);
 const start=async()=>{root.getElementById('start').click();await flush()};
 return {start,finishFilm,endScene,film,get attempts(){return attempts},get scene(){return scene},get store(){return store},get history(){return history}};
}
const verify=async(reason,showFailure=null)=>{
 const s=await setup(showFailure);await s.start();
 if(!showFailure){assert(s.film.active);s.finishFilm(reason);await flush()}
 const wantedFull=reason==='error'||!!showFailure;
 assert(s.scene,'Day 1 written scene must open');
 assert.equal(s.scene.mission,'letters-1');
 assert.equal(s.scene.brief,!wantedFull,'compact dialogue should follow successful video or voluntary skip only');
 assert.equal(s.scene.entries[0].id,wantedFull?undefined:'d1-father');
 assert.equal(s.scene.entries.length,wantedFull?6:2);
 assert(s.scene.entries.some(e=>e.id==='d1-father'));assert(s.scene.entries.some(e=>e.speaker==='Manifest'));
 if(wantedFull){assert(s.scene.entries[0].text.includes('temporary position'));assert(s.scene.entries.some(e=>e.text.includes('Operations released the flight')));}
 assert.equal(s.attempts,1);
 // Leave and re-enter dialogue without replaying video; preserve fallback and immutable choice.
 assert(s.history.choose('d1-father','ask'));s.endScene('menu');await flush();assert(!s.store.owned);
 await s.start();assert(s.scene);assert.equal(s.scene.entries.length,wantedFull?6:2);assert.equal(s.history.get('d1-father'),'ask');assert.equal(s.attempts,1);
 s.endScene('menu');await flush();assert(!s.store.owned);assert.equal(s.store.state.completed.length,0);
};
await verify('finished');await verify('skip');await verify('error');await verify('error','throw');await verify('error','false');
console.log('PASS Day 1 actual play-controller: watched and intentional skip retain compact dialogue, unavailable or failed movie restores existing complete written briefing; Back retains selected choice and fallback without replay, no flight receipts');
