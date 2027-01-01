import {playerWarning} from './player-copy.js';
const assign=(node,key,value)=>{if(node[key]!==value)node[key]=value};
const attr=(node,key,value)=>{if(node.getAttribute(key)!==value)node.setAttribute(key,value)};
// Intl retains the sign of negative zero after rounding a small descent.
const whole=value=>{const rounded=Math.round(value);return rounded===0?'0':rounded.toLocaleString('en-US')};
export function createHUD(root=document){
 const nodes=new Map();
 let correctingBank=false;
 const f=name=>{if(!nodes.has(name))nodes.set(name,root.getElementById(name));return nodes.get(name)};
 const lever=root.querySelector('[data-throttle]'),gearButton=root.querySelector('[data-control="gear"]'),flapButton=root.querySelector('[data-control="flaps"]'),brakeButton=root.querySelector('[data-control="brake"]');
 const text=(id,value)=>assign(f(id),'textContent',String(value));
 // One source for touch and keyboard readouts, including transitional values.
 const configuration=(name,value)=>{
  text(name+'-state',value);
  const readout=f('keyboard-'+name);
  if(readout)assign(readout,'textContent',value);
 };
 const hidden=(id,value)=>assign(f(id),'hidden',value);
 return Object.freeze({
  status(message,progress=null){const n=f('loading-text');if(progress&&Number.isFinite(progress.done)&&Number.isFinite(progress.total)&&progress.total>0){attr(n,'data-progress-now',String(progress.done));attr(n,'data-progress-total',String(progress.total))}else{n.removeAttribute('data-progress-now');n.removeAttribute('data-progress-total')}text('loading-text',message)},
  ready(){f('loading').hidden=true;f('start').disabled=false;},
  fail(err){console.error('Flight presentation failed:',err);f('loading').hidden=false;text('loading-text','Flight preparation failed. Select Reload to retry.');f('retry').hidden=false;f('start').disabled=true;},
  update(state,metrics,clock,{departureAdvisory=false}={}){
   text('speed-kind',metrics.speedKind+' · KT');assign(f('speed-kind'),'title',metrics.speedKind==='GS'?'Ground speed':metrics.speedKind==='IAS'?(metrics.indicatedApproximate?'Approximate indicated airspeed':'Indicated airspeed'):'True airspeed');text('ias',Math.round(metrics.speedKnots));text('alt',whole(metrics.altitudeFeet));text('hdg',String(Math.round(metrics.headingDeg)%360).padStart(3,'0'));text('vs',whole(metrics.verticalFpm));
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
   if(brakeButton&&f('brake-state')){const brake=Math.max(0,Math.min(1,Number(state.brakePressure??(state.brake?1:0))||0));configuration('brake',brake>.005?Math.round(brake*100)+'%':'OFF');if(f('keyboard-brake'))attr(f('keyboard-brake'),'data-engaged',String(brake>.005));attr(brakeButton,'data-engaged',String(brake>.005));}
   if(lever){const value=Math.max(0,Math.min(1,state.throttle||0)),power=String(Math.round(value*100));if(lever.style.getPropertyValue('--lever-power')!==String(value))lever.style.setProperty('--lever-power',String(value));attr(lever,'aria-valuenow',power);attr(lever,'aria-valuetext',power+' percent')}
   assign(root.body.dataset,'manualConfig',String(state.physicsMode==='full'||native));text('phase',state.phase.toUpperCase().replace('-',' '));hidden('phase',state.phase==='airborne');
   // Brief pilot-facing cues derived from actual state. They never alter physics.
   const cue=f('pilot-cue');
   if(cue){
    let prompt='';
    // JSBSim can unload the wheels before the phase changes to airborne.
    // Keep the bank cue steady through small excursions around five degrees.
    correctingBank=native&&state.phase==='takeoff'&&state.iasKnots>=55&&
     Number.isFinite(bank)&&Math.abs(bank)>=(correctingBank?2.5:5);
    if(state.phase==='parked')prompt='SET TAKEOFF POWER 100%';
    else if(state.phase==='landed')prompt='APPLY BRAKES UNTIL STOPPED';
    else if(state.phase==='taxi')prompt='RUDDER TO STEER';
    else if(state.phase==='takeoff'){
     // Native AC-07 uses the demo's indicated speed cue. Standard aircraft
     // keep the existing 82% profile cue in m/s, using airspeed in Full.
     const rotation=state.aircraft==='jet'?53:46;
     const airspeed=state.physicsMode==='full'?state.tas??state.speed:state.speed;
     const ready=native?state.iasKnots>=55:airspeed>=rotation*.82;
     if(!ready||state.brake||state.brakePressure>.005)prompt='HOLD RUNWAY HEADING';
     else if(correctingBank)prompt=bank>0?'LEVEL WINGS · ROLL RIGHT':'LEVEL WINGS · ROLL LEFT';
     else if(native&&state.wow===false)prompt='KEEP WINGS LEVEL';
     else prompt='ROTATE GENTLY';
    }
    else if(state.phase==='airborne'&&state.departed&&state.near<110&&state.vertical>=0)prompt='CLIMB GENTLY · KEEP AIRSPEED';
    assign(cue,'hidden',!prompt||!!state.warning);text('pilot-cue',prompt);
   }
   const full=state.physicsMode==='full',fixed=state.aircraft==='prop',manualGear=full&&!fixed&&state.aircraft!=='concorde',manualFlaps=(full||native)&&state.aircraft!=='concorde';
   assign(gearButton,'disabled',!manualGear);assign(flapButton,'disabled',!manualFlaps);
   assign(gearButton,'title',manualGear?'Landing gear':fixed?'Fixed landing gear':'Automatic gear (accessible mode)');
   assign(flapButton,'title',manualFlaps?'Select flap position; indicator shows current extension':'Automatic flap configuration');
   configuration('gear',fixed?'FIXED':!manualGear?'AUTO':state.gear>=.98?'DN':state.gear<=.02?'UP':state.gearTarget===1?'↓ MOV':'↑ MOV');
   configuration('flap',manualFlaps?Math.round((state.flaps??0)*100)+'%':'AUTO');
   text('warning',departureAdvisory?'LOW CLEARANCE · CONTINUE CLIMB':playerWarning(state.warning));hidden('warning',!state.warning);
   text('pause',clock.paused?'RESUME':'PAUSE');
  },
  setRunning(running){root.body.dataset.running=String(running);f('pause').disabled=!running;f('start').hidden=running;f('reset').disabled=!running;}
 });
}
