import './style.css';
import {makeFlightRelease} from './adapters/flight-release.js';
import {createRenderer} from './adapters/renderer-v19.js';
import {createHUD} from './ui/hud.js';
import {createInput} from './core/input.js';
import {createSession} from './core/session.js';
import {createFreeFlightAssist} from './core/free-flight-assist.js';
import {createPlayController} from './story/play-controller.js';
import {createFlightAudio} from '../source-v19/flight-audio.js';
import {createFlightChart} from './ui/flight-chart.js';
import {createAFIS} from './ui/afis.js';
import {createRadioDucker} from './ui/afis-voice.js';
import {createFlightSoundToggle} from './ui/afis-guidance.js';
import {createLandscapePresentation} from './ui/landscape-presentation.js';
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
document.querySelector('#weather-select').value=allowed(query.get('weather'),['clear','maritime','overcast','rain'],'clear');
document.querySelector('#light-select').value=allowed(query.get('light'),['day','dusk','night'],'day');
document.querySelector('#retry').addEventListener('click',()=>location.reload());
let session=null;
async function boot(){
 hud.status('Preparing Lofoten…');
 await flight.prepare({onProgress:p=>hud.status('Loading Lofoten…',p)});
 const audio=createFlightAudio({onError:()=>{}});
 const play=createPlayController({flight,query,onStart:()=>{void audio.unlock()}});
 const initial=await play.initialState();
 hud.status('Preparing the flight deck…');
 // Keep the exact native preview pose, but never retain its FGFDMExec behind
 // the title or a film. The actual launch initializes a fresh native runtime
 // after binding the authoritative coastal surface. Even a renderer failure
 // must release the preview's native owner.
 let view;try{view=await createRenderer({canvas:document.querySelector('#scene'),state:initial,terrain:flight,onLost:e=>{if(session)session.abort(e);else hud.fail(e)},settings:{quality:allowed(query.get('quality'),['auto','low','medium','high'],'auto'),...play.initialEnvironment()}})}finally{flight.disposeState(initial)}
 flight.setCampaignSurface(view.surfaceHeight);
 const map=createFlightChart({view,flight,route:()=>play.navigation()});
 const afis=createAFIS({flight,missionRoute:()=>play.informationRoute(),navigationTarget:()=>play.navigation(),onVoiceStatus:createRadioDucker(audio)});
 document.querySelector('#start').addEventListener('click',event=>{if(event.isTrusted)afis.armAutomatic()},{capture:true});
 const chart={update(state,ms,environment,activity){map.update(state,ms);afis.update(state,ms,environment,activity)},pause(){afis.pause()},reset(){afis.reset();map.reset()},dispose(){afis.dispose();map.dispose()}};
 const assistButton=document.createElement('button');assistButton.type='button';assistButton.id='free-flight-assist';assistButton.hidden=true;assistButton.disabled=true;assistButton.textContent='AP';assistButton.setAttribute('aria-label','AC-07 demonstration autopilot');
 document.querySelector('.flight-actions').append(assistButton);
 const showAssist=info=>{assistButton.hidden=!info.allowed||!info.available&&!info.enabled&&info.phase!=='complete';assistButton.disabled=!info.enabled&&!info.available;assistButton.textContent=info.enabled?'AP ON':info.phase==='complete'?'AP DONE':'AP DEMO';assistButton.setAttribute('aria-pressed',String(info.enabled));assistButton.title=info.enabled?'Disengage autopilot. Manual flight input also disengages it.':'Demonstration available in Free Flight only: AC-07, Full physics, clear weather, before departure at Helle. Restart the flight if unavailable.';assistButton.setAttribute('aria-label',assistButton.title)};
 const input=createInput(document,{onAction:action=>{session?.cancelFlightAssist();audio.cue(action)}});
 session=createSession({flight,view,input,hud,initialState:initial,onError:e=>hud.fail(e),onStep:play.observe,audio,chart,flightAssist:createFreeFlightAssist(flight),onFlightAssistChange:showAssist});
 assistButton.addEventListener('click',()=>session.toggleFlightAssist());
 window.engineRebuildStatus=()=>({...session.snapshot(),...play.snapshot(),afisVoice:afis.voiceInfo(),presentation:presentation.info()});
 play.attachSession(session);
 const look=document.querySelector('#look-view');
 const setLook=current=>{look.textContent=({wide:'WIDE',clear:'CLEAR',panel:'PANEL'})[current];look.setAttribute('aria-label',({wide:'Wide cockpit view. Switch to clear view.',clear:'Clear forward view. Switch to instrument panel.',panel:'Instrument panel. Switch to wide cockpit.'})[current]);};
 setLook(session.snapshot().state.cockpitView);look.addEventListener('click',()=>setLook(session.cycleCockpitView()));
 const presentation=createLandscapePresentation({launchButtons:[document.querySelector('#start')]});

 createFlightSoundToggle(audio,afis,document.querySelector('.flight-chart'));
 document.querySelector('.flight-actions').addEventListener('click',e=>{if(e.isTrusted&&e.target.closest('button')?.id)audio.cue(e.target.closest('button').id.replace('story-return','reset'))},{capture:true});

 hud.setRunning(false);hud.ready();
}
boot().catch(e=>{console.error(e);hud.fail(e)});
