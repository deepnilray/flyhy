import './style.css';
import './ui/landing-tutorial.css';
import {makeFlightRelease} from './adapters/flight-release.js';
import {createRenderer} from './adapters/renderer-v19.js';
import {createHUD} from './ui/hud.js';
import {createInput} from './core/input.js';
import {createSession} from './core/session.js';
import {createLandingPracticeAssist} from './core/landing-practice-assist.js';
import {createFlightAudio} from '../source-v19/flight-audio.js';
import {createFlightChart} from './ui/flight-chart.js';
import {createLandscapePresentation} from './ui/landscape-presentation.js';
const hud=createHUD(),flight=makeFlightRelease(),query=new URLSearchParams(location.search),$=id=>document.getElementById(id);
// Both exits lead to the same local menu. The main page validates the
// option values, and the lesson itself always uses the Leknes preset.
const returnOptions=new URLSearchParams({play:'free'});
for(const key of ['aircraft','departure','mode','fdm','weather','light','quality']){
 if(query.has(key))returnOptions.set(key,query.get(key));
}
const returnToFree='./index.html?'+returnOptions;
document.querySelector('.tutorial-return').href=returnToFree;
const opts=Object.freeze({departure:'approach-leknes',aircraft:'prop',mode:'full',fdm:'jsbsim',weather:'clear',light:'day'}),env=Object.freeze({weather:'clear',light:'day'});
document.body.dataset.playMode='free';
const lessonState={mode:null,result:null,busy:false};
let session=null,finishing=false,confirmation=null;
const label=(el,text)=>{if(el.textContent!==text)el.textContent=text};
function closeMenu(){const d=$('tutorial-pause-menu');if(d?.open)d.close();confirmation=null;session?.closePauseMenu?.()}
function setMenu(action=null){
 const dialog=$('tutorial-pause-menu'),cancel=$('tutorial-cancel');
 confirmation=action;
 if(action)dialog.dataset.confirm=action==='exit'?'abandon':'restart';
 else delete dialog.dataset.confirm;
 $('tutorial-restart').hidden=action==='exit';
 $('tutorial-exit').hidden=action==='restart';
 cancel.hidden=!action;
 label($('tutorial-pause-title'),action==='restart'?'Restart approach?':action==='exit'?'Exit practice?':'Practice paused');
 label($('tutorial-pause-info'),action==='restart'?'You’ll lose this attempt and start the approach again.':action==='exit'?'You’ll leave this approach and return to Free Flight.':lessonState.mode==='demo'?'The demonstration has stopped. You’ll fly the approach when you resume.':'You’ll resume this approach at the same point.');
 label($('tutorial-restart'),action==='restart'?'CONFIRM RESTART':'RESTART PRACTICE');
 label($('tutorial-exit'),action==='exit'?'CONFIRM EXIT':'BACK TO FREE FLIGHT');
 if(!dialog.open)dialog.showModal();
 (action?cancel:$('tutorial-resume')).focus();
}
function cancelConfirmation(){
 const previous=confirmation==='restart'?$('tutorial-restart'):$('tutorial-exit');
 setMenu();
 previous.focus();
}
function finish(message){
 if(finishing)return;finishing=true;lessonState.result=message;closeMenu();
 queueMicrotask(()=>{session.stop();session.suspendPresentation(true);$('tutorial-live').hidden=true;label($('tutorial-result'),message);$('tutorial-result').hidden=false;$('tutorial-manual').hidden=false;$('start').disabled=false;finishing=false});
}
function updateLesson(state,tick,cmd,ap){
 if(tick%6!==0&&state.phase!=='crashed'&&state.phase!=='landed')return;
 const demo=ap.enabled;$('tutorial-takeover').disabled=!demo;label($('tutorial-phase'),demo?ap.phase==='rollout'?'DEMO · RUNWAY ROLLOUT':'DEMO · FINAL APPROACH':lessonState.mode==='demo'?'MANUAL CONTROL':'MANUAL PRACTICE');
 const signed=(v,left,right)=>Math.abs(v??0)<.05?'CENTRE':(v<0?left:right)+' '+Math.round(Math.abs(v)*100)+'%';
 label($('tutorial-pitch'),signed(cmd.pitch,'W / ↑','S / ↓'));label($('tutorial-bank'),signed(-(cmd.roll??0),'A / ←','D / →'));label($('tutorial-rudder'),signed(cmd.rudder,'Q','E'));
 label($('tutorial-power'),Math.round((Number.isFinite(cmd.throttleSet)?cmd.throttleSet:state.throttle)*100)+'%');label($('tutorial-flap'),Math.round((state.flaps??0)*100)+'%');label($('tutorial-brake'),cmd.brake?'BRK '+Math.round(cmd.brake*100)+'%':'OFF');
 if(state.phase==='crashed')finish('Landing unsuccessful. Select Watch Demonstration or Practice Landing.');
 else if(state.phase==='landed'&&state.groundSpeed<.2)finish(demo?'Demonstration complete. Select Practice Landing to fly the approach.':'Landing complete. Select Practice Landing to repeat the approach.');
}
async function boot(){
 hud.status('Preparing landing practice…');await flight.prepare({onProgress:p=>hud.status('Loading Lofoten…',p)});
 const audio=createFlightAudio({onError:()=>{}}),ap=createLandingPracticeAssist(flight),spawn=()=>flight.spawnAc07(opts),initial=await spawn();
 hud.status('Preparing the flight deck…');
 let view;try{view=await createRenderer({canvas:$('scene'),state:initial,terrain:flight,onLost:e=>{if(session)session.abort(e);else hud.fail(e)},settings:{quality:['auto','low','medium','high'].includes(query.get('quality'))?query.get('quality'):'auto',...env}})}finally{flight.disposeState(initial)}
 flight.setCampaignSurface(view.surfaceHeight);
 const map=createFlightChart({view,flight,route:()=>null}),chart={update(s,ms,env,activity){map.update(s,ms,activity)},reset(){map.reset()},dispose(){map.dispose()}},input=createInput(document,{onAction:action=>{session?.cancelFlightAssist();audio.cue(action)}});
 session=createSession({flight,view,input,hud,initialState:initial,onError:e=>hud.fail(e),onStep:(s,t,c)=>updateLesson(s,t,c,ap),audio,chart,flightAssist:ap,
  onFlightAssistChange({used,enabled}){
   // Paused simulation ticks cannot refresh the lesson overlay.
   if(used&&!enabled&&lessonState.mode==='demo'){
    label($('tutorial-phase'),'MANUAL CONTROL');
    $('tutorial-takeover').disabled=true;
   }
  }
 });session.suspendPresentation(true);
 window.engineRebuildStatus=()=>({...session.snapshot(),tutorial:{...lessonState,autopilot:ap.enabled,phase:ap.phase,used:ap.used},runtime:flight.runtimeInfo(),presentation:presentation.info()});
 async function begin(mode){
  if(lessonState.busy||session.snapshot().running)return;
  lessonState.busy=true;lessonState.mode=mode;lessonState.result=null;$('start').disabled=$('tutorial-manual').disabled=true;$('tutorial-result').hidden=true;void audio.unlock();
  let next=null,prepared=false;
  try{await session.prepareAircraft(opts.aircraft);next=await spawn();next.cam='cockpit';next.zoom=1;await session.prepareSortie(next,env);prepared=true;
   if(session.suspendPresentation(false)===false)throw Error('Cannot display practice');
   if(session.reset(next,{prepared})===false)throw Error('Practice reset failed');next=null;ap.reset();
   session.setFreeFlightAssistAllowed(true);$('tutorial-live').hidden=false;$('tutorial-manual').hidden=true;session.start();
   if(mode==='demo'&&!session.toggleFlightAssist()){session.stop();session.suspendPresentation(true);throw Error('Demo cannot start while game is unfocused')}
  }catch(e){console.error(e);if(prepared)session.cancelPreparedSortie();hud.fail(e)}
  finally{if(next)flight.disposeState(next);lessonState.busy=false;$('start').disabled=$('tutorial-manual').disabled=false}
 }
 $('start').addEventListener('click',()=>void begin('demo'));$('tutorial-manual').addEventListener('click',()=>void begin('manual'));$('pause').addEventListener('click',()=>session.togglePause());
 function openMenu(action=null){if(lessonState.busy||!session.snapshot().running)return;if(!session.snapshot().menuOpen&&!session.openPauseMenu())return;session.cancelFlightAssist();setMenu(action)}
 function resumeMenu(){if(session.resumePauseMenu())closeMenu()}
 function restart(){const m=lessonState.mode;closeMenu();session.cancelFlightAssist();session.stop();session.suspendPresentation(true);$('tutorial-live').hidden=true;$('tutorial-manual').hidden=false;void begin(m)}
 $('tutorial-menu').addEventListener('click',()=>openMenu());$('reset').addEventListener('click',()=>openMenu('restart'));
 $('tutorial-resume').addEventListener('click',resumeMenu);$('tutorial-cancel').addEventListener('click',cancelConfirmation);
 $('tutorial-pause-menu').addEventListener('cancel',e=>{e.preventDefault();if(confirmation)cancelConfirmation();else resumeMenu()});
 $('tutorial-restart').addEventListener('click',()=>{if(confirmation==='restart')restart();else setMenu('restart')});
 $('tutorial-exit').addEventListener('click',()=>{if(confirmation!=='exit'){setMenu('exit');return}closeMenu();session.cancelFlightAssist();session.stop();location.assign(returnToFree)});
 $('tutorial-takeover').addEventListener('click',()=>{session.cancelFlightAssist();if(lessonState.mode==='demo')label($('tutorial-phase'),'MANUAL CONTROL')});
 $('look-view').addEventListener('click',()=>label($('look-view'),session.cycleCockpitView().toUpperCase()));$('camera').addEventListener('click',()=>session.toggleCamera());
 const presentation=createLandscapePresentation({launchButtons:[$('start'),$('tutorial-manual')]});
 $('retry').addEventListener('click',()=>location.reload());hud.setRunning(false);hud.ready();$('tutorial-manual').disabled=false;
}
boot().catch(e=>hud.fail(e));
