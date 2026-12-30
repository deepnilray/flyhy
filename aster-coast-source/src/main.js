import './style.css';
import {makeFlightRelease} from './adapters/flight-release.js';
import {createRenderer} from './adapters/renderer-v19.js';
import {createHUD} from './ui/hud.js';
import {createInput} from './core/input.js';
import {createTraditionalInput} from './core/manual-flight-input.js';
import {createSession} from './core/session.js';
import {createPlayController} from './story/play-controller.js';
import {createFlightAudio} from '../source-v19/flight-audio.js';
import {createFlightChart} from './ui/flight-chart.js';
const hud=createHUD();
const flight=makeFlightRelease();
const query=new URLSearchParams(location.search);
const manualTrial=query.get('controller')==='manual-fg';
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
if(manualTrial){
 document.querySelector('#aircraft').value='prop';
 document.querySelector('#flight-mode').value='full';
 document.querySelector('#fdm-engine').value='jsbsim';
 document.querySelector('#flight-mode option[value="full"]').textContent='Full manual · trial';
 document.querySelector('.eyebrow').textContent='ASTER COAST · MANUAL FLIGHT TRIAL';
 document.querySelector('#flight-mode option[value="accessible"]').disabled=true;
 for(const o of document.querySelector('#aircraft').options)if(o.value!=='prop')o.disabled=true;
 document.querySelector('#fdm-engine option[value="standard"]').disabled=true;
 const option=document.createElement('label'),caption=document.createElement('span'),box=document.createElement('input');
 caption.textContent='OPTIONAL RUNWAY STEERING AID';box.type='checkbox';box.id='manual-runway-aid';box.checked=query.get('departureAssist')==='on';
 option.append(caption,box);document.querySelector('.setup').append(option);
 const note=document.createElement('p');note.textContent='Trial: analog control is direct. WASD/QE gradually deflect; release to center. Numpad 5 centers, comma/period brake left/right independently. Wind and propeller effects remain. Optional runway steering aid applies only before airborne; pedal input overrides it.';
 document.querySelector('.stick-settings').append(note);
}
document.querySelector('#retry').addEventListener('click',()=>location.reload());
let session=null;
async function boot(){
 hud.status('Verifying measured terrain…');
 await flight.prepare({onProgress:p=>hud.status('Verifying terrain '+p.done+' / '+p.total)});
 const audio=createFlightAudio({onError:()=>{}});
 const play=createPlayController({flight,query,onStart:()=>{void audio.unlock()}});
 const initial=await play.initialState();
 hud.status('Initializing editable Three.js scene and licensed assets…');
 const view=await createRenderer({canvas:document.querySelector('#scene'),state:initial,terrain:flight,onLost:e=>{if(session)session.abort(e);else hud.fail(e)},settings:{quality:allowed(query.get('quality'),['auto','low','medium','high'],'auto'),...play.initialEnvironment()}});
 flight.setCampaignSurface(view.surfaceHeight);
 const chart=createFlightChart({view,flight,route:()=>play.navigation()});
 const input=(manualTrial?createTraditionalInput:createInput)(document,{onAction:action=>audio.cue(action)});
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
 sound.addEventListener('click',()=>{const enabled=!audio.info().enabled;audio.setEnabled(enabled);sound.setAttribute('aria-pressed',String(enabled));sound.textContent=enabled?'SOUND':'MUTED';sound.setAttribute('aria-label',enabled?'Mute game audio':'Unmute game audio');if(enabled)void audio.unlock()});
 document.querySelector('.flight-actions').addEventListener('click',e=>{if(e.isTrusted&&e.target.closest('button')?.id)audio.cue(e.target.closest('button').id.replace('story-return','reset'))},{capture:true});

 hud.setRunning(false);hud.ready();
}
boot().catch(e=>{console.error(e);hud.fail(e)});
