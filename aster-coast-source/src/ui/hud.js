const assign=(node,key,value)=>{if(node[key]!==value)node[key]=value};
const attr=(node,key,value)=>{if(node.getAttribute(key)!==value)node.setAttribute(key,value)};
export function createHUD(root=document){
 const nodes=new Map();
 const f=name=>{if(!nodes.has(name))nodes.set(name,root.getElementById(name));return nodes.get(name)};
 const lever=root.querySelector('[data-throttle]'),gearButton=root.querySelector('[data-control="gear"]'),flapButton=root.querySelector('[data-control="flaps"]');
 const text=(id,value)=>assign(f(id),'textContent',String(value));
 const hidden=(id,value)=>assign(f(id),'hidden',value);
 return Object.freeze({
  status(message){text('loading-text',message)},
  ready(){f('loading').hidden=true;f('start').disabled=false;},
  fail(err){f('loading').hidden=false;text('loading-text',String(err?.message||err));f('retry').hidden=false;f('start').disabled=true;},
  update(state,metrics,clock,{departureAdvisory=false}={}){
   text('speed-kind',metrics.speedKind+' · KT');assign(f('speed-kind'),'title',metrics.indicatedApproximate?'Approximate indicated airspeed':metrics.speedKind==='GS'?'Ground speed':'True airspeed');text('ias',Math.round(metrics.speedKnots));text('alt',Math.round(metrics.altitudeFeet).toLocaleString('en-US'));text('hdg',String(Math.round(metrics.headingDeg)%360).padStart(3,'0'));text('vs',Math.round(metrics.verticalFpm).toLocaleString('en-US'));
   const trk=Math.round(metrics.trackDeg??metrics.headingDeg)%360,hdg=Math.round(metrics.headingDeg)%360,drift=Math.atan2(Math.sin((trk-hdg)*Math.PI/180),Math.cos((trk-hdg)*Math.PI/180))*180/Math.PI;
   text('heading-kind',Math.abs(drift)>=3?'HDG · TRK '+String(trk).padStart(3,'0'):'HDG · °');
   const bank=metrics.bankDeg??0,bankText=Math.abs(bank)<2?'LEVEL':(bank>0?'L ':'R ')+Math.round(Math.abs(bank))+'°';text('bank-readout',bankText);
   text('trim-state',((state.trimAlpha??0)*180/Math.PI).toFixed(1)+'°');
   text('power',Math.round(state.throttle*100)+'%');
   if(lever){const value=Math.max(0,Math.min(1,state.throttle||0)),power=String(Math.round(value*100));if(lever.style.getPropertyValue('--lever-power')!==String(value))lever.style.setProperty('--lever-power',String(value));attr(lever,'aria-valuenow',power);attr(lever,'aria-valuetext',power+' percent')}
   assign(root.body.dataset,'manualConfig',state.physicsMode==='full'?'true':state.fdmModel==='ac07-jsbsim'?'flaps':'false');text('phase',state.phase.toUpperCase().replace('-',' '));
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
   const full=state.physicsMode==='full',fixed=state.aircraft==='prop',manualGear=full&&!fixed&&state.aircraft!=='concorde',manualFlaps=(full||state.fdmModel==='ac07-jsbsim')&&state.aircraft!=='concorde';
   assign(gearButton,'disabled',!manualGear);assign(flapButton,'disabled',!manualFlaps);
   assign(gearButton,'title',manualGear?'Landing gear':fixed?'Fixed landing gear':'Automatic gear (accessible mode)');
   assign(flapButton,'title',manualFlaps?'Cycle actual flap target':'Automatic configuration (accessible mode)');
   text('gear-state',fixed?'FIXED':!manualGear?'AUTO':state.gear>=.98?'DN':state.gear<=.02?'UP':state.gearTarget===1?'↓ MOV':'↑ MOV');
   text('flap-state',manualFlaps?Math.round((state.flaps??0)*100)+'%':'AUTO');
   text('warning',departureAdvisory?'LOW CLEARANCE · CONTINUE CLIMB':state.warning==='TERRAIN AHEAD'?'TERRAIN AHEAD · CLIMB':state.warning||'');hidden('warning',!state.warning);
   text('pause',clock.paused?'RESUME':'PAUSE');
  },
  setRunning(running){root.body.dataset.running=String(running);f('pause').disabled=!running;f('start').hidden=running;f('reset').disabled=!running;}
 });
}
