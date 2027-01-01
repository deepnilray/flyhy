import {SimulationClock,departurePoseInterpolation} from './clock.js';
import {pilotCommand} from './pilot-command.js';
import {createAccessibleController} from './accessible-command.js';
import {departureAdvisory} from './departure-advisory.js';
// A session owns authoritative motion; view renders a sampled read-only pose.
export function createSession({flight,view,input,hud,initialState,onError=()=>{},onStep=()=>{},audio=null,chart=null,flightAssist=null,onFlightAssistChange=()=>{},manualCommand=(_state,cmd)=>cmd}){
 let focusLost=!!document.hidden||document.hasFocus?.()===false;
 let groundScene=null,groundUpdate=null,groundChanged=false,presentationSuspended=false,presentationFrames=0,frameCallbacks=0;
 const reduceGroundMotion=view.groundAnimated===false||(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches??false);
 let menuOpen=false,pauseHandler=null;
 let state=initialState,running=false,paused=true,raf=0,lastFrame=0,lastDraw=-Infinity,nextDraw=-Infinity,lastCadence=30,dirty=true,failed=false,hudDirty=true;
 const views=['wide','clear','panel'];let cockpitView='wide';
 try{const saved=globalThis.localStorage?.getItem('aster-coast-cockpit-view');if(views.includes(saved))cockpitView=saved}catch{}
 let environment={weather:'clear',light:'day'},preparedSortie=null;state.cockpitView=cockpitView;
 const campaignWorld=flight.campaignWorld?.(),profiles=campaignWorld?.aircraftProfiles??{};
 const accessibleCommand=createAccessibleController(name=>profiles[name]);
 let priorPhase=state.phase,departedAt=null;
 // An optional game assist must be explicitly authorized for the current
 // non-story session. Nothing is engaged by a launch, reset or resume.
 let flightAssistAllowed=false,lastAssistStatus='';
 const assistStatus=()=>{const allowed=!!flightAssist&&flightAssistAllowed,kind=flightAssist?.kind?.(state)??null;return {allowed,kind:allowed?kind:null,target:allowed&&flightAssist.enabled?flightAssist.target??null:null,available:allowed&&running&&!paused&&!failed&&!menuOpen&&!presentationSuspended&&!groundScene&&!flightAssist.used&&(flightAssist.available?.(state,environment)??true),enabled:allowed&&!!flightAssist.enabled,used:allowed&&!!flightAssist.used,phase:allowed?flightAssist.phase:null}};
 const reportAssist=()=>{if(!flightAssist)return;const info=assistStatus(),key=JSON.stringify(info);if(key!==lastAssistStatus){lastAssistStatus=key;onFlightAssistChange(info)}};
 const cancelAssist=()=>{flightAssist?.cancel();reportAssist()};
 const allowAssist=value=>{flightAssistAllowed=!!flightAssist&&value===true;if(!flightAssistAllowed)cancelAssist();else reportAssist()};
 const resetAssist=()=>{flightAssistAllowed=false;flightAssist?.cancel();flightAssist?.reset();reportAssist()};
 const readFlightCommand=()=>{const cmd=pilotCommand(input.read());if(!flightAssistAllowed||!flightAssist?.enabled)return manualCommand(state,cmd);const next=flightAssist.command(state,cmd);reportAssist();return flightAssist.enabled?next:manualCommand(state,next)};
 const clock=new SimulationClock({
  state,
  canInterpolate:(p,c)=>departurePoseInterpolation(p,c,campaignWorld?.onRunway,departedAt!==null&&c.phase==='airborne'&&c.time-departedAt<=40),
  readCommand:readFlightCommand,
  step:(current,command,dt)=>flight.step(current,{...flight.environmentCommand?.(current,environment),...accessibleCommand(current,command),
    ...(Number.isFinite(command.throttleSet)?{}:Number.isFinite(command.powerNudge)?{throttleSet:Math.max(0,Math.min(1,current.throttle+command.powerNudge))}:{}),
    ...(command.gearToggle&&current.physicsMode==="full"&&current.aircraft==="jet"?{gear:current.gearTarget===0?1:0}:{}),
    ...(command.flapsToggle&&(current.physicsMode==="full"||current.fdmModel==="ac07-jsbsim")&&current.aircraft!=="concorde"?{flaps:((Math.round((current.flapTarget??0)*2)+1)%3)/2}:{}),
    surfaceHeight:view.surfaceHeight,obstacleTop:view.obstacleTop
  },dt),
  onStep:(committed,tick,command)=>{if(priorPhase!=='airborne'&&committed.phase==='airborne')departedAt=committed.time;if(committed.phase!=='airborne')departedAt=null;priorPhase=committed.phase;onStep(committed,tick,command);if(flightAssistAllowed)reportAssist()}
 });
 function fail(e,ms=performance.now()){
  if(failed)return;allowAssist(false);failed=true;running=false;paused=true;clock.setPaused(true,ms);if(state.fdmModel==='ac07-jsbsim')flight.disposeState?.(state);input.releaseAll();cancelAnimationFrame(raf);audio?.pause(true);chart?.pause?.();hud.setRunning(false);onError(e);
 }
 function frame(ms){
  if(failed||presentationSuspended)return;frameCallbacks++;
  try{
   const elapsed=Math.max(0,(ms-lastFrame)/1000),frameDt=Math.min(.05,elapsed);lastFrame=ms;
   if(!paused)view.prepareSafety?.(state,frameDt);
   clock.advance(ms);
   if(!document.hidden)groundUpdate?.(Math.min(.25,elapsed));
   const groundDraw=groundScene&&!document.hidden&&(groundChanged||!reduceGroundMotion),groundCadence=groundScene&&!groundScene.walking?18:30;
   // Keep the cadence anchored to deadlines instead of the preceding RAF. Reset
   // after a stall or forced draw; never render missed frames to catch up.
   const period=1000/groundCadence,epsilon=1e-6;
   if(lastCadence!==groundCadence){nextDraw=lastDraw+period;lastCadence=groundCadence}
   const draw=dirty||(!paused||groundDraw)&&ms+epsilon>=nextDraw,updateHud=!paused||dirty||hudDirty;
   if(draw||updateHud){
    const metrics=flight.instruments(state);
    if(draw){presentationFrames++;view.draw({...clock.renderPose(),groundScene},paused&&!groundScene?0:frameDt,dirty,metrics);lastDraw=ms;nextDraw=dirty||!Number.isFinite(nextDraw)||ms-nextDraw>=period?ms+period:nextDraw+period;dirty=false;groundChanged=false}
    if(updateHud){hud.update(state,metrics,clock.telemetry(),{departureAdvisory:departureAdvisory(state,view,departedAt)});hudDirty=false}
   }
   audio?.update(state,{dt:frameDt,active:running&&!paused||!!groundScene,storyGround:groundScene,hidden:document.hidden,weather:environment.weather,rainStrength:environment.weather==='maritime'?flight.maritimeWeather?.(state)?.rain:undefined,gear:state.physicsMode==="full"?state.gear:null});
   if(running)chart?.update(state,ms,environment,{active:!paused&&!groundScene&&!document.hidden});
   if(!presentationSuspended)raf=requestAnimationFrame(frame);
  }catch(e){fail(e,ms);}
 }
 // A staged aircraft can be drawn only while the title/briefing renderer is
 // suspended and no simulation owns it. The caller keeps native-state ownership
 // until reset() adopts it after a successful campaign save.
 function cancelPreparedSortie(){
  if(!preparedSortie)return;
  preparedSortie=null;
  if(failed)return;
  view.setEnvironment?.(environment);
  if(document.hidden){dirty=true;hudDirty=true;return}
  view.prepareSafety?.(state,0,true);
  presentationFrames++;view.draw(state,0,true,flight.instruments(state));
  dirty=false;hudDirty=true;
 }
 async function prepareSortie(next,nextEnvironment,onProgress=()=>{}){
  if(!next||failed||running||!paused||!presentationSuspended||groundScene)throw Error('Cannot prepare a running or visible flight');
  if(preparedSortie)throw Error('Another sortie is already being prepared');
  const stage={state:next,environment:{...nextEnvironment}};
  preparedSortie=stage;
  const canContinue=()=>!failed&&!running&&paused&&presentationSuspended&&!document.hidden&&preparedSortie===stage;
  try{
   if(!canContinue())throw Error('Flight preparation interrupted');
   next.cam='cockpit';next.cockpitView=cockpitView;input.releaseAll();
   onProgress('Preparing flight instruments');
   view.setEnvironment?.(stage.environment);view.prepareSafety?.(next,0,true);
   presentationFrames++;view.draw(next,0,true,flight.instruments(next));
   const warm=await view.warmDeparture?.({onProgress,canContinue,maxMs:5500});
   if(!canContinue())throw Error('Flight preparation interrupted');
   if(warm?.changed){onProgress('Preparing departure area');presentationFrames++;view.draw(next,0,true,flight.instruments(next))}
   stage.ready=true;return warm??{steps:0,changed:false,pending:0};
  }catch(e){try{cancelPreparedSortie()}catch{}throw e;}
 }
 function setPaused(value,now=performance.now()){
  value=Boolean(value);if(value)cancelAssist();if(!value&&(document.hidden||focusLost||menuOpen))return false;if(value===paused)return true;paused=value;dirty=true;clock.setPaused(value,now);input.releaseAll();if(value){audio?.pause();chart?.pause?.()}reportAssist();
 }
 // Visibility pauses simulation without catching up elapsed hidden wall time.
 const notifyInvoluntaryPause=()=>{if(running&&paused&&!menuOpen&&!failed&&!presentationSuspended)pauseHandler?.()};
 const blur=()=>{cancelAssist();focusLost=true;input.releaseAll();if(running){setPaused(true);notifyInvoluntaryPause()}};
 const focus=()=>{if(!document.hidden){const wasLost=focusLost;focusLost=false;if(wasLost)notifyInvoluntaryPause()}};
 const hidden=()=>{if(document.hidden)blur();else if(document.hasFocus?.()!==false)focus()};
 document.addEventListener('visibilitychange',hidden);window.addEventListener('blur',blur);window.addEventListener('focus',focus);
 const resize=()=>{dirty=true};window.addEventListener('resize',resize);
 clock.setPaused(true,performance.now());raf=requestAnimationFrame(frame);
 return Object.freeze({
  setInvoluntaryPauseHandler(fn){pauseHandler=typeof fn==='function'?fn:null},
  setFreeFlightAssistAllowed:allowAssist,
  flightAssistStatus:assistStatus,
  cancelFlightAssist:cancelAssist,
  toggleFlightAssist(){if(!flightAssistAllowed||!running||paused||failed||menuOpen||presentationSuspended||groundScene)return false;if(flightAssist.enabled){cancelAssist();return false}if(!assistStatus().available)return false;const enabled=flightAssist.toggle(state,environment)===true;reportAssist();return enabled},
  prepareAircraft:name=>view.prepareAircraft?.(name),
  prepareSortie,cancelPreparedSortie,
  groundAvailable:()=>view.groundAvailable?.(),
  groundValid:(x,z)=>view.groundValid?.(x,z),
  setGroundScene(next){if(!groundScene!==!next){if(next){allowAssist(false);chart?.pause?.()}dirty=true;input.releaseAll()}else if(next&&['x','z','yaw','pitch','bob','action','character','collected','walking'].some(k=>next[k]!==groundScene[k]))groundChanged=true;groundScene=next},
  setGroundUpdate(fn){groundUpdate=fn},
  suspendPresentation(value){
   value=!!value;if(value===presentationSuspended){if(value){audio?.pause(true);chart?.pause?.()}return true;}
   if(failed||running||!paused||groundScene)return false;
   presentationSuspended=value;if(value)allowAssist(false);input.releaseAll();
   if(value){cancelAnimationFrame(raf);audio?.pause(true);chart?.pause?.();clock.setPaused(true,performance.now());}
   else{lastFrame=performance.now();clock.setPaused(true,lastFrame);dirty=true;hudDirty=true;raf=requestAnimationFrame(frame);}
   return true;
  },
  start(){if(running||failed||presentationSuspended)return;running=true;hud.setRunning(true);if(setPaused(false)===false){dirty=hudDirty=true;input.releaseAll();notifyInvoluntaryPause()}reportAssist()},
  togglePause(){if(running&&!menuOpen)setPaused(!paused)},
  openPauseMenu(){if(failed||!running||presentationSuspended)return false;menuOpen=true;setPaused(true);input.releaseAll();return true},
  resumePauseMenu(){if(failed||!running||!menuOpen||document.hidden||focusLost)return false;menuOpen=false;input.releaseAll();return setPaused(false)!==false},
  closePauseMenu(){menuOpen=false;input.releaseAll()},
  stop(){allowAssist(false);if(failed)return;menuOpen=false;running=false;setPaused(true);if(state.fdmModel==='ac07-jsbsim')flight.disposeState?.(state);hud.setRunning(false);dirty=true;input.releaseAll()},
  setEnvironment(next){if(failed||presentationSuspended)return;cancelAssist();environment={...next};view.setEnvironment?.(environment);dirty=true},
  cycleCockpitView(){if(failed||!running)return cockpitView;cockpitView=views[(views.indexOf(cockpitView)+1)%views.length];state.cockpitView=cockpitView;try{globalThis.localStorage?.setItem('aster-coast-cockpit-view',cockpitView)}catch{}state.cam='cockpit';dirty=true;try{presentationFrames++;view.draw(state,0,true,flight.instruments(state))}catch(e){fail(e)}return cockpitView},
  toggleCamera(){if(failed||!running)return;try{state.cam=state.cam==="cockpit"?"chase":"cockpit";hudDirty=true;presentationFrames++;view.draw(state,0,true,flight.instruments(state))}catch(e){fail(e)}},
  reset(next,{prepared=false}={}){if(failed||presentationSuspended)return false;if(!next)throw Error('Reset requires a new aircraft state');if(prepared&&(!preparedSortie?.ready||preparedSortie.state!==next))throw Error('Flight preparation is incomplete');let adopted=false;try{resetAssist();if(state!==next)flight.disposeState?.(state);state=next;adopted=true;chart?.reset?.();hudDirty=true;priorPhase=state.phase;departedAt=null;state.cam='cockpit';state.cockpitView=cockpitView;clock.reset(performance.now(),state);clock.setPaused(paused,performance.now());input.releaseAll();if(prepared){environment=preparedSortie.environment;preparedSortie=null;dirty=false;groundChanged=false;lastDraw=performance.now();nextDraw=lastDraw+1000/30;}else{view.prepareSafety?.(state,0,true);presentationFrames++;view.draw(state,0,true,flight.instruments(state))}return true}catch(e){fail(e);return adopted}},
  abort:fail,
  dispose(){allowAssist(false);cancelAnimationFrame(raf);document.removeEventListener('visibilitychange',hidden);window.removeEventListener('blur',blur);window.removeEventListener('focus',focus);window.removeEventListener('resize',resize);input.dispose();flight.disposeState?.(state);audio?.dispose();chart?.dispose();view.dispose()},
  snapshot:()=>({menuOpen,flightAssist:assistStatus(),state:structuredClone(state),clock:clock.telemetry(),running,paused,failed,presentationSuspended,presentationFrames,frameCallbacks,renderer:view.info(),terrain:flight.terrainInfo(),flightRuntime:flight.runtimeInfo?.(),audio:audio?.info()})
 });
}
