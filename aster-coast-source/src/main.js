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
 const map=createFlightChart({view,flight,route:()=>play.navigation()});
 const afis=createAFIS({flight,missionRoute:()=>play.informationRoute()});
 const chart={update(state,ms,environment){map.update(state,ms);afis.update(state,ms,environment)},reset(){afis.reset()},dispose(){afis.dispose();map.dispose()}};
 const initialInputProfile=query.get('flightInput')==='traditional'?'traditional':'instant';
 const input=createInput(document,{profile:initialInputProfile,onAction:action=>audio.cue(action)});
 session=createSession({flight,view,input,hud,initialState:initial,onError:e=>hud.fail(e),onStep:play.observe,audio,chart});
 window.engineRebuildStatus=()=>({...session.snapshot(),...play.snapshot()});
 play.attachSession(session);
 if(query.get('controlSettings')==='1'){
  const panel=document.querySelector('.stick-settings'),open=document.querySelector('#open-control-settings'),close=document.querySelector('#close-control-settings'),response=document.querySelector('#keyboard-steering'),background=document.querySelector('#control-background');
  for(const e of document.querySelectorAll('.control-settings-trial'))e.hidden=false;
  // Keep essentials visible even on a 320px landscape display; the longer
  // control reference is available on demand instead of consuming runway view.
  const help=document.createElement('details'),helpTitle=document.createElement('summary');help.className='control-reference';helpTitle.textContent='Advanced control axes & shortcuts';
  const axes=document.createElement('div');axes.className='axis-controls';
  axes.innerHTML='<label class="axis-device">Controller device<select id="axis-device"><option value="auto">Auto · first standard controller</option></select></label><label>Axis tuning<select id="axis-mode"><option value="linked">Linked stick (default)</option><option value="independent">Independent axes</option></select></label><label>Gamepad rudder<select id="axis-rudder-pad"><option value="bumpers">Bumpers</option><option value="right-stick">Right stick horizontal</option></select></label><div class="axis-grid" id="axis-grid"><span>Axis</span><span>Response</span><span>Dead zone</span></div><div class="axis-monitor"><output id="axis-monitor" aria-live="off">No gamepad detected</output><button type="button" id="axis-calibrate">CENTRE PAD</button><button type="button" id="axis-reset">RESET CENTRE</button><span id="axis-cal-status" role="status"></span></div>';
  const grid=axes.querySelector('#axis-grid'),axisRows={};
  for(const [name,title] of [['pitch','Pitch'],['roll','Bank'],['rudder','Rudder']]){
   const label=document.createElement('span'),response=document.createElement('select'),dead=document.createElement('select');label.textContent=title;
   response.setAttribute('aria-label',title+' response');dead.setAttribute('aria-label',title+' dead zone');
   for(const [v,t] of [['precise','Fine'],['linear','Linear'],['quick','Quick']])response.add(new Option(t,v));
   for(const v of [.03,.05,.06,.10,.15,.20,.25])dead.add(new Option(Math.round(v*100)+'%',String(v)));
   axisRows[name]={response,dead};grid.append(label,response,dead);
  }
  help.append(helpTitle,axes,...panel.querySelectorAll(':scope > p'));panel.insertBefore(help,close);
  const axisDevice=axes.querySelector('#axis-device'),axisMode=axes.querySelector('#axis-mode'),padRudder=axes.querySelector('#axis-rudder-pad'),monitor=axes.querySelector('#axis-monitor'),calStatus=axes.querySelector('#axis-cal-status');
  const readAxisUI=()=>({independent:axisMode.value==='independent',gamepadRudder:padRudder.value,...Object.fromEntries(Object.entries(axisRows).map(([key,row])=>[key,{response:row.response.value,dead:Number(row.dead.value)}]))});
  const refreshAxisUI=()=>{const t=input.getAxisTuning();axisMode.value=t.independent?'independent':'linked';padRudder.value=t.gamepadRudder;for(const [k,row] of Object.entries(axisRows)){row.response.value=t[k].response;row.dead.value=String(t[k].dead);row.response.disabled=row.dead.disabled=!t.independent}};
  const pref='aster-coast-traditional-trial-v1';let saved={};
  try{saved=JSON.parse(localStorage.getItem(pref))||{};if(saved.axes)input.setAxisTuning(saved.axes)}catch{}
  const saveTrial=()=>{try{localStorage.setItem(pref,JSON.stringify({axes:input.getAxisTuning(),background:background.value,keyboard:response.value}))}catch{}};
  refreshAxisUI();
  axes.addEventListener('change',e=>{if(e.target===axisDevice){if(input.selectGamepad(axisDevice.value==='auto'?null:axisDevice.value))calStatus.textContent='Controller selected; centre inputs before flight';return}if(e.target instanceof HTMLSelectElement){input.setAxisTuning(readAxisUI());refreshAxisUI();saveTrial()}});
  let deviceSignature='',calibrating=false;
  const refreshDeviceUI=()=>{const inventory=input.listGamepads(),signature=JSON.stringify(inventory);if(signature===deviceSignature)return;deviceSignature=signature;
   axisDevice.replaceChildren(new Option('Auto · first standard controller','auto'));
   for(const device of inventory.devices)axisDevice.add(new Option(device.name,device.key));
   if(inventory.selected&&!inventory.devices.some(p=>p.key===inventory.selected)){const option=new Option('Selected controller disconnected',inventory.selected);option.disabled=true;axisDevice.add(option)}
   axisDevice.value=inventory.selected??'auto';
  };
  const monitorPad=()=>{refreshDeviceUI();const live=input.monitor(),pct=list=>list.map(v=>Math.round(v*100)).join(' / ');
   monitor.textContent=live.connected?'PITCH / BANK / RUDDER · RAW '+pct(live.raw)+' → OUTPUT '+pct(live.output)+(live.calibrated?' · centred':''):'No standard-mapped controller';
   if(live.connected&&padRudder.value==='right-stick'&&!live.rightStickAvailable)monitor.textContent+=' · right stick unavailable; choose bumpers';
   axes.querySelector('#axis-calibrate').disabled=calibrating||!live.connected;
  };
  axes.querySelector('#axis-calibrate').addEventListener('click',async()=>{if(calibrating)return;calibrating=true;calStatus.textContent='Release sticks and keep them still…';monitorPad();try{calStatus.textContent=(await input.calibrateGamepad()).message}finally{calibrating=false;monitorPad()}});
  axes.querySelector('#axis-reset').addEventListener('click',()=>{input.clearCalibration();calStatus.textContent='Calibration reset';monitorPad()});
  let monitorTimer=null;const syncMonitor=()=>{clearInterval(monitorTimer);monitorTimer=null;if(panel.open&&help.open&&panel.getClientRects().length){monitorPad();monitorTimer=setInterval(()=>{if(!panel.open||!help.open||!panel.getClientRects().length){clearInterval(monitorTimer);monitorTimer=null;return}monitorPad()},250)}};
  panel.addEventListener('toggle',syncMonitor);help.addEventListener('toggle',syncMonitor);
  const backdrop=document.createElement('button');backdrop.id='control-settings-backdrop';backdrop.type='button';backdrop.tabIndex=-1;backdrop.hidden=true;backdrop.setAttribute('aria-hidden','true');document.body.append(backdrop);
  open.hidden=false;close.hidden=true;response.value=!query.has('flightInput')&&['traditional','instant'].includes(saved.keyboard)?saved.keyboard:initialInputProfile;input.setProfile(response.value);
  if(['standard','quiet','strong'].includes(saved.background))background.value=saved.background;
  const updateBackground=()=>{document.body.dataset.controlsOverlay=background.value;};
  response.addEventListener('change',()=>{input.setProfile(response.value);saveTrial()});
  background.addEventListener('change',()=>{updateBackground();saveTrial()});updateBackground();
  let inertNodes=[];
  open.addEventListener('click',()=>{if(!session.snapshot().paused)session.togglePause();input.releaseAll();open.closest('details').open=false;panel.open=true;help.open=false;close.hidden=false;backdrop.hidden=false;document.body.dataset.controlSettingsOpen='true';panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','true');panel.setAttribute('aria-label','Flight controls');inertNodes=[...document.body.children].filter(e=>e!==backdrop&&e!==panel.closest('.launch')&&!e.inert);for(const n of inertNodes)n.inert=true;response.focus()});
  const hidePanel=()=>{delete document.body.dataset.controlSettingsOpen;panel.open=false;close.hidden=true;backdrop.hidden=true;input.releaseAll();panel.removeAttribute('role');panel.removeAttribute('aria-modal');panel.removeAttribute('aria-label');for(const n of inertNodes)n.inert=false;inertNodes=[];open.closest('details').querySelector('summary').focus()};
  close.addEventListener('click',hidePanel);backdrop.addEventListener('click',hidePanel);
  panel.querySelector(':scope > summary').addEventListener('click',e=>{if(document.body.dataset.controlSettingsOpen)e.preventDefault()});
  panel.addEventListener('keydown',e=>{
   if(!document.body.dataset.controlSettingsOpen)return;
   if(e.key==='Escape'){e.preventDefault();e.stopPropagation();hidePanel();return}
   if(e.key==='Tab'){const items=[...panel.querySelectorAll('select,button,.control-reference summary')].filter(n=>!n.hidden&&!n.disabled&&n.getClientRects().length),first=items[0],last=items.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}}
  });
 }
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
