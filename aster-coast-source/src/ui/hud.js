import {playerWarning} from './player-copy.js';
const assign=(node,key,value)=>{if(node[key]!==value)node[key]=value};
const attr=(node,key,value)=>{if(node.getAttribute(key)!==value)node.setAttribute(key,value)};
// Native game cues follow the solver's indicated-airspeed gate, not
// ground speed. No change to control commands, physics or warning priority.
export function pilotCueText(state,metrics={}){
 const ground=['parked','taxi','takeoff','landed'].includes(state.phase);
 if(state.phase==='parked')return 'SET TAKEOFF POWER 100%';
 if(state.phase==='landed')return 'APPLY BRAKES UNTIL STOPPED';
 if(ground&&state.fdmModel==='ac07-jsbsim'){
  const ias=state.iasKnots??metrics.iasKnots;
  if(!Number.isFinite(ias)||ias<55)return state.physicsMode==='full'?'BUILD SPEED · RUDDER TO STEER':'BUILD SPEED · KEEP RUNWAY HEADING';
  return 'ROTATE GENTLY · PULL STICK / S';
 }
 if(ground){const rot=state.aircraft==='jet'?53:46;return state.physicsMode==='full'?'RUDDER TO STEER · ROTATE GENTLY':state.speed<rot*.82?'BUILD SPEED · KEEP RUNWAY HEADING':'ROTATE GENTLY'}
 if(state.phase==='airborne'&&state.departed&&state.near<110&&state.vertical>=0)return 'CLIMB GENTLY · KEEP AIRSPEED';
 return '';
}
export function createHUD(root=document){
 const nodes=new Map();
 const f=name=>{if(!nodes.has(name))nodes.set(name,root.getElementById(name));return nodes.get(name)};
 const lever=root.querySelector('[data-throttle]'),gearButton=root.querySelector('[data-control="gear"]'),flapButton=root.querySelector('[data-control="flaps"]'),brakeButton=root.querySelector('[data-control="brake"]');
 const text=(id,value)=>assign(f(id),'textContent',String(value));
 const hidden=(id,value)=>assign(f(id),'hidden',value);
 return Object.freeze({
  status(message,progress=null){const n=f('loading-text');if(progress&&Number.isFinite(progress.done)&&Number.isFinite(progress.total)&&progress.total>0){attr(n,'data-progress-now',String(progress.done));attr(n,'data-progress-total',String(progress.total))}else{n.removeAttribute('data-progress-now');n.removeAttribute('data-progress-total')}text('loading-text',message)},
  ready(){f('loading').hidden=true;f('start').disabled=false;},
  fail(err){console.error('Flight presentation failed:',err);f('loading').hidden=false;text('loading-text','Flight preparation failed. Select Reload to retry.');f('retry').hidden=false;f('start').disabled=true;},
  update(state,metrics,clock,{departureAdvisory=false}={}){
   text('speed-kind',metrics.speedKind+' · KT');assign(f('speed-kind'),'title',metrics.speedKind==='GS'?'Ground speed':metrics.speedKind==='IAS'?(metrics.indicatedApproximate?'Approximate indicated airspeed':'Indicated airspeed'):'True airspeed');text('ias',Math.round(metrics.speedKnots));text('alt',Math.round(metrics.altitudeFeet).toLocaleString('en-US'));text('hdg',String(Math.round(metrics.headingDeg)%360).padStart(3,'0'));text('vs',Math.round(metrics.verticalFpm).toLocaleString('en-US'));
   const trk=Math.round(metrics.trackDeg??metrics.headingDeg)%360,hdg=Math.round(metrics.headingDeg)%360,drift=Math.atan2(Math.sin((trk-hdg)*Math.PI/180),Math.cos((trk-hdg)*Math.PI/180))*180/Math.PI;
   text('heading-kind',Number.isFinite(metrics.groundSpeedKnots)&&metrics.groundSpeedKnots>=3&&Math.abs(drift)>=3?'HDG · TRK '+String(trk).padStart(3,'0'):'HDG · °');
   const bank=Number.isFinite(metrics.bankDeg)?metrics.bankDeg:Number.isFinite(state.roll)?state.roll*180/Math.PI:null,pitch=Number.isFinite(metrics.pitchDeg)?metrics.pitchDeg:Number.isFinite(state.pitch)?state.pitch*180/Math.PI:null;
   const bankText=bank===null?'—':Math.abs(bank)<.5?'0°':(bank>0?'L':'R')+Math.round(Math.abs(bank))+'°';
   const pitchText=pitch===null?'—':(Math.round(pitch)>0?'+':'')+Math.round(pitch)+'°';text('bank-readout',bankText);text('pitch-readout',pitchText);
   const native=state.fdmModel==='ac07-jsbsim',trim= native?state.trimNorm:state.trimAlpha;
   const trimLabel=Number.isFinite(trim)?native?`${trim>0?'+':''}${Math.round(trim*100)}%`:`${trim>0?'+':''}${(trim*180/Math.PI).toFixed(1)}°`:'—';
   text('trim-state',trimLabel);assign(f('trim-state'),'title',native?'Elevator trim · percent':'Elevator trim · degrees');
   const powerText=Math.round(state.throttle*100)+'%';text('power',powerText);
   if(f('keyboard-power'))text('keyboard-power',powerText);
   if(brakeButton&&f('brake-state')){const brake=Math.max(0,Math.min(1,Number(state.brakePressure??(state.brake?1:0))||0));text('brake-state',brake>.005?Math.round(brake*100)+'%':'OFF');attr(brakeButton,'data-engaged',String(brake>.005));}
   if(lever){const value=Math.max(0,Math.min(1,state.throttle||0)),power=String(Math.round(value*100));if(lever.style.getPropertyValue('--lever-power')!==String(value))lever.style.setProperty('--lever-power',String(value));attr(lever,'aria-valuenow',power);attr(lever,'aria-valuetext',power+' percent')}
   assign(root.body.dataset,'manualConfig',String(state.physicsMode==='full'||native));text('phase',state.phase.toUpperCase().replace('-',' '));hidden('phase',state.phase==='airborne');
   // Brief pilot-facing cues derived from actual state. They never alter physics.
   const cue=f('pilot-cue');
   if(cue){
    const prompt=pilotCueText(state,metrics);
    assign(cue,'hidden',!prompt||!!state.warning);text('pilot-cue',prompt);
   }
   const full=state.physicsMode==='full',fixed=state.aircraft==='prop',manualGear=full&&!fixed&&state.aircraft!=='concorde',manualFlaps=(full||native)&&state.aircraft!=='concorde';
   assign(gearButton,'disabled',!manualGear);assign(flapButton,'disabled',!manualFlaps);
   assign(gearButton,'title',manualGear?'Landing gear':fixed?'Fixed landing gear':'Automatic gear (accessible mode)');
   assign(flapButton,'title',manualFlaps?'Select flap position; indicator shows current extension':'Automatic flap configuration');
   text('gear-state',fixed?'FIXED':!manualGear?'AUTO':state.gear>=.98?'DN':state.gear<=.02?'UP':state.gearTarget===1?'↓ MOV':'↑ MOV');
   text('flap-state',manualFlaps?Math.round((state.flaps??0)*100)+'%':'AUTO');
   text('warning',departureAdvisory?'LOW CLEARANCE · CONTINUE CLIMB':playerWarning(state.warning));hidden('warning',!state.warning);
   text('pause',clock.paused?'RESUME':'PAUSE');
  },
  setRunning(running){root.body.dataset.running=String(running);f('pause').disabled=!running;f('start').hidden=running;f('reset').disabled=!running;}
 });
}
