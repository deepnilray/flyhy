import assert from 'node:assert/strict';
import {createSession} from '../src/core/session.js';
import {readFileSync} from 'node:fs';
let now=0,id=0,queue=new Map(),disposed=0,released=0,observed=0,focus=true;
Object.defineProperty(globalThis,'performance',{configurable:true,value:{now:()=>now}});
globalThis.document=new EventTarget();document.hidden=false;document.hasFocus=()=>focus;
globalThis.window=new EventTarget();globalThis.requestAnimationFrame=f=>{queue.set(++id,f);return id};globalThis.cancelAnimationFrame=i=>queue.delete(i);
const state={phase:'airborne',time:0,aircraft:'prop',physicsMode:'full',fdmModel:'ac07-jsbsim',x:2,y:200,z:0,near:200,throttle:.54,roll:.2,heading:1.7,landings:0,crashes:0};
const session=createSession({initialState:state,input:{read:()=>({}),releaseAll(){released++},dispose(){}},
 flight:{step(s,_c,dt){assert.equal(s,state);s.time+=dt;s.x+=dt*60},instruments(){return{}},terrainInfo(){},disposeState(s){assert.equal(s,state);disposed++}},
 view:{draw(){},info(){},dispose(){}},hud:{update(){},setRunning(){}},onStep(){observed++}});
const frame=t=>{now=t;const p=[...queue.values()];queue.clear();p.forEach(f=>f(t))};
let involuntaryPauses=0;session.setInvoluntaryPauseHandler(()=>{involuntaryPauses++;assert(session.openPauseMenu())});
session.start();frame(17);frame(100);assert(observed>0);
const seen=session.snapshot().state,tick=session.snapshot().clock.tick,count=observed,releaseStart=released;
assert(session.openPauseMenu());assert(session.snapshot().menuOpen);assert(session.snapshot().paused);assert(released>releaseStart);
frame(300);session.togglePause();frame(500);assert.deepEqual(session.snapshot().state,seen);assert.equal(session.snapshot().clock.tick,tick);assert.equal(observed,count);assert.equal(disposed,0);
document.hidden=true;document.dispatchEvent(new Event('visibilitychange'));assert.equal(session.resumePauseMenu(),false);frame(4000);
document.hidden=false;document.dispatchEvent(new Event('visibilitychange'));assert.equal(session.snapshot().paused,true);assert(session.snapshot().menuOpen);frame(4200);
assert.deepEqual(session.snapshot().state,seen);assert(session.resumePauseMenu());assert.equal(session.snapshot().paused,false);assert.deepEqual(session.snapshot().state,seen);
frame(4217);assert.equal(session.snapshot().clock.tick,tick+1);assert.equal(observed,count+1);assert.equal(disposed,0);
focus=false;const prior=session.snapshot();window.dispatchEvent(new Event('blur'));assert(session.snapshot().paused);assert(session.snapshot().menuOpen);assert.equal(involuntaryPauses,1);assert.deepEqual(session.snapshot().state,prior.state);assert.equal(session.resumePauseMenu(),false);focus=true;window.dispatchEvent(new Event('focus'));assert(session.resumePauseMenu());assert.equal(disposed,0);
session.stop();assert.equal(disposed,1);assert.equal(session.snapshot().menuOpen,false);
console.log('PASS exact state, native object ownership, solver tick continuity, no catch-up, hidden/unfocused resume rejection and explicit return');
const src=readFileSync(new URL('../src/story/play-controller.js',import.meta.url),'utf8').replace(/^import (\{[^}]+\}) from '[^']+';$/gm,'const $1=globalThis.__playTestMocks;');
for(const story of [false,true]){
 let involuntaryHandler;let state={status:'ready',attempts:0},saves=0,resets=0,stops=0,launches=0,finalized=0,assistAllowed=[],menu=false,locked=false,pause=false,ui;
 const mission={id:'other-leg',allowedAircraft:['prop'],recommendedAircraft:'prop',departure:'airport'};
 const store={state,get owned(){return locked},acquire(){locked=true;return true},check(){return true},save(){saves++;return true},relinquish(){locked=false}};
 globalThis.__playTestMocks={createOfflineStory:()=>({active:false,opening:()=>false,snapshot:()=>({})}),createLastLightHistory:()=>({snapshot:()=>({})}),createOpeningFilm(){},openingFilm:null,
 createCampaignEngine:()=>({currentMission:()=>mission,startSortie(){state.status='active';state.attempts++;return {departure:'airport'}},resetSortie(){resets++;state.status='ready'},updateSortie:()=>({failed:false})}),createCampaignStore:()=>store,
 createJournal:()=>({start(){},observe(){},finalize(){finalized++},snapshot:()=>({})}),createStoryUI:args=>{ui=args;return {story,notice(){},updateMenu(){},setRunning(){},observe(){},setPauseMenu(value){menu=value}}}};
 globalThis.addEventListener=()=>{};
 const els=new Map(),root={getElementById(id){if(!els.has(id))els.set(id,{value:id==='aircraft'?'prop':'full',querySelectorAll:()=>[],addEventListener(k,cb){this[k]=cb}});return els.get(id)}};
 const flight={campaignWorld:()=>({}),points:()=>[],spawnAc07:async()=>({phase:'parked'}),spawn:()=>({phase:'parked'}),disposeState(){}};
 const ss={setInvoluntaryPauseHandler(fn){involuntaryHandler=fn},setFreeFlightAssistAllowed(value){assistAllowed.push(value)},prepareAircraft(){},suspendPresentation(){return true},setEnvironment(){},reset(){return true},start(){launches++},stop(){stops++},openPauseMenu(){pause=true;return true},resumePauseMenu(){pause=false;return true},closePauseMenu(){},snapshot(){return {paused:pause}}};
 const {createPlayController}=await import('data:text/javascript;base64,'+Buffer.from(src+'\n//'+story).toString('base64'));
 const c=createPlayController({flight,root,query:new URLSearchParams(story?'play=story':'play=free')});await c.initialState();c.attachSession(ss);root.getElementById('start').click();await new Promise(r=>setImmediate(r));
 assert.equal(c.snapshot().active,true);assert.equal(launches,1);assert.deepEqual(assistAllowed,story?[false]:[false,true]);const saveCount=saves,attempts=state.attempts;
 root.getElementById('pause').click();assert(menu&&pause&&c.snapshot().menuOpen);assert(c.snapshot().active);assert.equal(stops,0);assert.equal(resets,0);assert.equal(finalized,0);assert.equal(saves,saveCount);assert.equal(state.attempts,attempts);if(story)assert(locked);
 ui.onResume();assert(!menu&&!pause&&!c.snapshot().menuOpen);assert(c.snapshot().active);assert.equal(launches,1);assert.equal(stops,0);if(story)assert(locked);
 pause=true;involuntaryHandler();await Promise.resolve();assert(menu&&pause&&c.snapshot().menuOpen);ui.onResume();assert(!menu);assert.equal(saves,saveCount);assert.equal(finalized,0);
 root.getElementById('reset').click();assert(menu&&pause);assert.equal(stops,0);assert.equal(resets,0);ui.onResume();assert(!menu);
 ui.onReturn();ui.onAbandon();assert(!menu);assert.equal(c.snapshot().active,false);assert.equal(stops,1);assert.equal(finalized,1);assert.equal(resets,story?1:0);assert.equal(locked,false);console.log('PASS controller '+(story?'story':'free')+' pause/resume maintains lease, attempt, saves and runtime; reset opens confirmation; explicit title abandons');
}
