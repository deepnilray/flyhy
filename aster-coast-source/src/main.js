import './style.css';
import {makeFlightRelease} from './adapters/flight-release.js';
import {createRenderer} from './adapters/renderer-v19.js';
import {createHUD} from './ui/hud.js';
import {createInput} from './core/input.js';
import {createSession} from './core/session.js';
import {createPlayController} from './story/play-controller.js';
import {createFlightAudio} from '../source-v19/flight-audio.js';
import {createFlightChart} from './ui/flight-chart.js';
import {createAFIS} from './ui/afis.js';
import {createFlightPlan} from './core/flight-plan.js';
import {createFlightBook} from './ui/flight-book.js';
const hud=createHUD();
const flight=makeFlightRelease();
const query=new URLSearchParams(location.search);
const allowed=(value,items,defaultValue)=>items.includes(value)?value:defaultValue;
function selected(){
 const departure=document.querySelector('#departure').value,aircraft=document.querySelector('#aircraft').value;
 return{departure,aircraft,mode:aircraft==='concorde'?'accessible':document.querySelector('#flight-mode').value};
}
document.querySelector('#departure').value=allowed(query.get('departure'),['airport','leknes','coast','approach-helle','approach-leknes'],'coast');
document.querySelector('#aircraft').value=allowed(query.get('aircraft'),['jet','prop','concorde'],'jet');
document.querySelector('#flight-mode').value=allowed(query.get('mode'),['accessible','full'],'accessible');
document.querySelector('#fdm-engine').value=query.get('fdm')==='jsbsim'?'jsbsim':'standard';
document.querySelector('#weather-select').value=allowed(query.get('weather'),['clear','maritime','overcast','rain','storm','live'],'clear');
document.querySelector('#light-select').value=allowed(query.get('light'),['day','dusk','night'],'day');
document.querySelector('#retry').addEventListener('click',()=>location.reload());
const wx=document.querySelector('#weather-select');
const showSource=()=>{document.querySelector('#wx-source').hidden=wx.value!=='live'};
wx.addEventListener('change',showSource);showSource();
let session=null;
async function boot(){
 hud.status('Verifying measured terrain…');
 await flight.prepare({onProgress:p=>hud.status('Verifying terrain '+p.done+' / '+p.total)});
 const audio=createFlightAudio({onError:()=>{}});
 const play=createPlayController({flight,query,onStart:()=>{void audio.unlock()}});
 const initial=await play.initialState();
 hud.status('Initializing editable Three.js scene and licensed assets…');
 // Keep the exact native preview pose, but never retain its FGFDMExec behind
 // the title or a film. The actual launch initializes a fresh native runtime
 // after binding the authoritative coastal surface. Even a renderer failure
 // must release the preview's native owner.
 let view;try{view=await createRenderer({canvas:document.querySelector('#scene'),state:initial,terrain:flight,onLost:e=>{if(session)session.abort(e);else hud.fail(e)},settings:{quality:allowed(query.get('quality'),['auto','low','medium','high'],'auto'),...play.initialEnvironment()}})}finally{flight.disposeState(initial)}
 flight.setCampaignSurface(view.surfaceHeight);
 const plan=createFlightPlan(flight.airfields,play);
 let book;
 const map=createFlightChart({view,flight,route:plan.route});
 const afis=createAFIS({flight,cue:action=>audio.cue(action),missionRoute:plan.information});
 const chart={update(state,ms,environment){map.update(state,ms);afis.update(state,ms,environment);book?.update(state,environment)},reset(){book?.reset();afis.reset();map.reset()},dispose(){book?.dispose();afis.dispose();map.dispose()}};
 const input=createInput(document,{onAction:action=>audio.cue(action)});
 session=createSession({flight,view,input,hud,initialState:initial,onError:e=>hud.fail(e),onStep:play.observe,audio,chart});
 window.engineRebuildStatus=()=>({...session.snapshot(),...play.snapshot()});
 play.attachSession(session);
 const look=document.querySelector('#look-view');
 const setLook=current=>{look.textContent=({wide:'WIDE',clear:'CLEAR',panel:'PANEL'})[current];look.setAttribute('aria-label',({wide:'Wide cockpit. Switch to clear forward view',clear:'Clear forward view. Switch to instrument panel',panel:'Instrument panel. Switch to wide cockpit'})[current]);};
 setLook(session.snapshot().state.cockpitView);look.addEventListener('click',()=>setLook(session.cycleCockpitView()));
 const full=document.querySelector('#fullscreen');
 const updateFull=()=>{full.hidden=!document.fullscreenEnabled;full.textContent=document.fullscreenElement?'EXIT FULLSCREEN':'FULLSCREEN';};
 full.addEventListener('click',async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{}updateFull()});
 document.addEventListener('fullscreenchange',updateFull);updateFull();

 const sound=document.createElement('button');sound.type='button';sound.id='sound-toggle';sound.textContent='SOUND';sound.setAttribute('aria-label','Mute game audio');sound.setAttribute('aria-pressed','true');
 document.querySelector('.flight-chart').prepend(sound);
 sound.addEventListener('click',()=>{const enabled=!audio.info().enabled;audio.setEnabled(enabled);afis.setEnabled(enabled);sound.setAttribute('aria-pressed',String(enabled));sound.textContent=enabled?'SOUND':'MUTED';sound.setAttribute('aria-label',enabled?'Mute game audio':'Unmute game audio');if(enabled)void audio.unlock()});
 document.querySelector('.flight-actions').addEventListener('click',e=>{if(e.isTrusted&&e.target.closest('button')?.id)audio.cue(e.target.closest('button').id.replace('story-return','reset'))},{capture:true});

 book=createFlightBook({flight,session,plan,afis,map});
 hud.setRunning(false);hud.ready();
}
boot().catch(e=>{console.error(e);hud.fail(e)});
