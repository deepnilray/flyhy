const assign=(node,key,value)=>{if(node[key]!==value)node[key]=value};
const attr=(node,key,value)=>{if(node.getAttribute(key)!==value)node.setAttribute(key,value)};
const integerFormat=new Intl.NumberFormat('en-US');
function wholeReadout(value){
 const rounded=Math.round(value);
 return rounded===0?'0':integerFormat.format(rounded);
}
export function createHUD(root=document){
 const nodes=new Map();
 const f=name=>{if(!nodes.has(name))nodes.set(name,root.getElementById(name));return nodes.get(name)};
 const lever=root.querySelector('[data-throttle]'),gearButton=root.querySelector('[data-control="gear"]'),flapButton=root.querySelector('[data-control="flaps"]'),brakeButton=root.querySelector('[data-control="brake"]');
 const text=(id,value)=>assign(f(id),'textContent',String(value));
 const hidden=(id,value)=>assign(f(id),'hidden',value);
 return Object.freeze({
  status(message){text('loading-text',message)},
  ready(){f('loading').hidden=true;f('start').disabled=false;},
  fail(err){f('loading').hidden=false;text('loading-text',String(err?.message||err));f('retry').hidden=false;f('start').disabled=true;},
  update(state,metrics,clock,{departureAdvisory=false}={}){
   text('speed-kind',metrics.speedKind+' · KT');assign(f('speed-kind'),'title',metrics.indicatedApproximate?'Approximate indicated airspeed':metrics.speedKind==='GS'?'Ground speed':'True airspeed');
   const speed=Math.round(metrics.speedKnots);
   // A stationary aircraft can settle onto its struts during initialization.
   // Suppress only that parked indication. Keep the actual telemetry intact.
   const parked=state.phase==='parked'&&speed===0;
   text('ias',speed);
   text('alt',wholeReadout(metrics.altitudeFeet));
   text('hdg',String(Math.round(metrics.headingDeg)%360).padStart(3,'0'));
   text('vs',parked?'0':wholeReadout(metrics.verticalFpm));
   const trk=Math.round(metrics.trackDeg??metrics.headingDeg)%360,hdg=Math.round(metrics.headingDeg)%360,drift=Math.atan2(Math.sin((trk-hdg)*Math.PI/180),Math.cos((trk-hdg)*Math.PI/180))*180/Math.PI;
   text('heading-kind',Math.abs(drift)>=3?'HDG · TRK '+String(trk).padStart(3,'0'):'HDG · °');
   const bank=Number.isFinite(metrics.bankDeg)?metrics.bankDeg:Number.isFinite(state.roll)?state.roll*180/Math.PI:null,pitch=Number.isFinite(metrics.pitchDeg)?metrics.pitchDeg:Number.isFinite(state.pitch)?state.pitch*180/Math.PI:null;
   const bankText=bank===null?'—':Math.abs(bank)<.5?'0°':(bank>0?'L':'R')+Math.round(Math.abs(bank))+'°';
   const pitchText=pitch===null?'—':(Math.round(pitch)>0?'+':'')+Math.round(pitch)+'°';text('bank-readout',bankText);text('pitch-readout',pitchText);
   const native=state.fdmModel==='ac07-jsbsim',trim= native?state.trimNorm:state.trimAlpha;
   const trimLabel=Number.isFinite(trim)?native?`${trim>0?'+':''}${Math.round(trim*100)}%`:`${trim>0?'+':''}${(trim*180/Math.PI).toFixed(1)}°`:'—';
   text('trim-state',trimLabel);assign(f('trim-state'),'title',native?'Actual normalized elevator trim (percentage)':'Actual angular elevator trim');
   text('power',Math.round(state.throttle*100)+'%');
   if(brakeButton&&f('brake-state')){const brake=Math.max(0,Math.min(1,Number(state.brakePressure??(state.brake?1:0))||0));text('brake-state',brake>.005?Math.round(brake*100)+'%':'OFF');attr(brakeButton,'data-engaged',String(brake>.005));}
   if(lever){const value=Math.max(0,Math.min(1,state.throttle||0)),power=String(Math.round(value*100));if(lever.style.getPropertyValue('--lever-power')!==String(value))lever.style.setProperty('--lever-power',String(value));attr(lever,'aria-valuenow',power);attr(lever,'aria-valuetext',power+' percent')}
   assign(root.body.dataset,'manualConfig',String(state.physicsMode==='full'||native));text('phase',state.phase.toUpperCase().replace('-',' '));
   // Brief pilot-facing cues derived from actual state. They never alter physics.
   const cue=f('pilot-cue');
   if(cue){
    const ground=['parked','taxi','takeoff','landed'].includes(state.phase),rot=state.aircraft==='jet'?53:46;
    let prompt='';
    if(state.phase==='parked')prompt='SET TAKEOFF POWER 100%';
    else if(state.phase==='landed')prompt='HOLD BRK UNTIL STOPPED';
    else if(ground)prompt=state.physicsMode==='full'?'RUDDER TO STEER · PULL BACK GENTLY':state.speed<rot*.82?'BUILD SPEED · KEEP RUNWAY HEADING':'PULL BACK GENTLY TO LIFT OFF';
    else if(state.phase==='airborne'&&state.departed&&state.near<110&&state.vertical>=0)prompt='CLIMB GENTLY · KEEP AIRSPEED';
    assign(cue,'hidden',!prompt||!!state.warning);text('pilot-cue',prompt);
   }
   const full=state.physicsMode==='full',fixed=state.aircraft==='prop',manualGear=full&&!fixed&&state.aircraft!=='concorde',manualFlaps=(full||native)&&state.aircraft!=='concorde';
   assign(gearButton,'disabled',!manualGear);assign(flapButton,'disabled',!manualFlaps);
   assign(gearButton,'title',manualGear?'Landing gear':fixed?'Fixed landing gear':'Automatic gear (accessible mode)');
   assign(flapButton,'title',manualFlaps?'Cycle flap target; shown value is actual position':'Automatic configuration (accessible mode)');
   text('gear-state',fixed?'FIXED':!manualGear?'AUTO':state.gear>=.98?'DN':state.gear<=.02?'UP':state.gearTarget===1?'↓ MOV':'↑ MOV');
   text('flap-state',manualFlaps?Math.round((state.flaps??0)*100)+'%':'AUTO');
   text('warning',departureAdvisory?'LOW CLEARANCE · CONTINUE CLIMB':state.warning==='TERRAIN AHEAD'?'TERRAIN AHEAD · CLIMB':state.warning||'');hidden('warning',!state.warning);
   text('pause',clock.paused?'RESUME':'PAUSE');
  },
  setRunning(running){root.body.dataset.running=String(running);f('pause').disabled=!running;f('start').hidden=running;f('reset').disabled=!running;}
 });
}
