import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../src/story/play-controller.js',import.meta.url),'utf8');
const transformed=source.replace(/^import (\{[^}]+\}) from '[^']+';$/gm,'const $1=globalThis.__playTestMocks;');
globalThis.addEventListener=()=>{};
let failure,disposed,adopted,spawned;
const mission={id:'later-leg',allowedAircraft:['prop'],recommendedAircraft:'prop',departure:'airport'};
function setup(kind){
 failure=kind;disposed=[];adopted=[];spawned=[];
 const state={status:'ready'};
 const store={state,owned:false,acquire(){this.owned=true;return true},check(){return true},save(){return failure!=='save'},relinquish(){this.owned=false}};
 globalThis.__playTestMocks={
  createOfflineStory:()=>({active:false,opening:()=>false,snapshot:()=>({})}),
  createLastLightHistory:()=>({epilogueStatus:()=>null,snapshot:()=>({})}),recoverLegacyEpilogue(){},
  createOpeningFilm(){throw new Error('unexpected film')},openingFilm:null,
  createCampaignEngine:()=>({legs:[mission],currentMission:()=>mission,startSortie:()=>({departure:'airport'}),updateSortie:()=>({failed:failure==='observed',reason:'test failure'})}),
  createCampaignStore:()=>store,createJournal:()=>({start(){},snapshot:()=>({})}),
  createStoryUI:()=>({story:true,notice(){},updateMenu(){},setRunning(){},observe(){}})
 };
 const elements=new Map(),root={getElementById(id){if(!elements.has(id))elements.set(id,{value:id==='aircraft'?'prop':'full',querySelectorAll:()=>[],addEventListener(type,fn){this[type]=fn}});return elements.get(id)}};
 const flight={campaignWorld:()=>({}),points:()=>[],spawnAc07:async()=>{const next={id:spawned.length};spawned.push(next);return next},disposeState(s){disposed.push(s)}};
 const session={prepareAircraft(){},suspendPresentation(value){return value||failure!=='release'},setEnvironment(){if(failure==='env')throw Error('test failure')},reset(s){adopted.push(s)},start(){}};
 return {root,flight,session,store};
}
for(const kind of ['observed','save','release','env','success']){
 const {root,flight,session}=setup(kind);
 // Import anew so the controller captures these mocks for this isolated scenario.
 const url='data:text/javascript;base64,'+Buffer.from(transformed+'\n// '+kind).toString('base64');
 const {createPlayController}=await import(url);
 const ctrl=createPlayController({flight,root,query:new URLSearchParams('play=story')});
 const initial=await ctrl.initialState(); ctrl.attachSession(session);
 root.getElementById('start').click();await new Promise(resolve=>setImmediate(resolve));
 assert.equal(spawned.length,2);const staged=spawned[1];
 if(kind==='success'){assert.deepEqual(disposed,[]);assert.deepEqual(adopted,[staged]);assert.equal(ctrl.snapshot().active,true)}
 else{assert.deepEqual(disposed,[staged]);assert.deepEqual(adopted,[]);assert.equal(ctrl.snapshot().active,false)}
 assert(!disposed.includes(initial));console.log(kind+': staged state ownership PASS');
}
