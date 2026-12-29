const text=(root,id,value)=>{const e=root.getElementById(id),v=String(value);if(e.textContent!==v)e.textContent=v};
export function createHUD(root=document){
 const f=(name)=>root.getElementById(name);
 return Object.freeze({
  status(message){text(root,'loading-text',message)},
  ready(){f('loading').hidden=true;f('start').disabled=false;},
  fail(err){f('loading').hidden=false;text(root,'loading-text',String(err?.message||err));f('retry').hidden=false;f('start').disabled=true;},
  update(state,metrics,clock,{departureAdvisory=false}={}){
   text(root,'speed-kind',metrics.speedKind+' · KT');f('speed-kind').title=metrics.indicatedApproximate?'Approximate indicated airspeed':metrics.speedKind==='GS'?'Ground speed':'True airspeed';text(root,'ias',Math.round(metrics.speedKnots));text(root,'alt',Math.round(metrics.altitudeFeet).toLocaleString('en-US'));text(root,'hdg',String(Math.round(metrics.headingDeg)%360).padStart(3,'0'));text(root,'vs',Math.round(metrics.verticalFpm).toLocaleString('en-US'));
   const trk=Math.round(metrics.trackDeg??metrics.headingDeg)%360,hdg=Math.round(metrics.headingDeg)%360,drift=Math.atan2(Math.sin((trk-hdg)*Math.PI/180),Math.cos((trk-hdg)*Math.PI/180))*180/Math.PI;
   text(root,'heading-kind',Math.abs(drift)>=3?'HDG · TRK '+String(trk).padStart(3,'0'):'HDG · °');
   const bank=metrics.bankDeg??0,bankText=Math.abs(bank)<2?'LEVEL':(bank>0?'L ':'R ')+Math.round(Math.abs(bank))+'°';text(root,'bank-readout',bankText);
   text(root,'trim-state',((state.trimAlpha??0)*180/Math.PI).toFixed(1)+'°');
   text(root,'power',Math.round(state.throttle*100)+'%');
   const lever=root.querySelector('[data-throttle]');if(lever){const value=Math.max(0,Math.min(1,state.throttle||0));lever.style.setProperty('--lever-power',String(value));lever.setAttribute('aria-valuenow',String(Math.round(value*100)));lever.setAttribute('aria-valuetext',Math.round(value*100)+' percent')}
   root.body.dataset.manualConfig=String(state.physicsMode==='full');text(root,'phase',state.phase.toUpperCase().replace('-',' '));
   // Brief pilot-facing cues derived from actual state. They never alter physics.
   const cue=root.getElementById('pilot-cue');
   if(cue){
    const ground=['parked','taxi','takeoff','landed'].includes(state.phase),rot=state.aircraft==='jet'?53:46;
    let prompt='';
    if(state.phase==='parked')prompt='SET TAKEOFF POWER 100%';
    else if(state.phase==='landed')prompt='HOLD BRK UNTIL STOPPED';
    else if(ground)prompt=state.physicsMode==='full'?'RUDDER TO STEER · PULL BACK GENTLY':state.speed<rot*.82?'BUILD SPEED · KEEP RUNWAY HEADING':'PULL BACK GENTLY TO LIFT OFF';
    else if(state.phase==='airborne'&&state.departed&&state.near<110&&state.vertical>=0)prompt='CLIMB GENTLY · KEEP AIRSPEED';
    cue.hidden=!prompt||!!state.warning;text(root,'pilot-cue',prompt);
   }
   const full=state.physicsMode==='full',fixed=state.aircraft==='prop',manualGear=full&&!fixed&&state.aircraft!=='concorde',manualFlaps=full&&state.aircraft!=='concorde';
   const gearButton=root.querySelector('[data-control="gear"]'),flapButton=root.querySelector('[data-control="flaps"]');
   gearButton.disabled=!manualGear;flapButton.disabled=!manualFlaps;
   gearButton.title=manualGear?'Landing gear':fixed?'Fixed landing gear':'Automatic gear (accessible mode)';
   flapButton.title=manualFlaps?'Cycle actual flap target':'Automatic configuration (accessible mode)';
   text(root,'gear-state',fixed?'FIXED':!manualGear?'AUTO':state.gear>=.98?'DN':state.gear<=.02?'UP':state.gearTarget===1?'↓ MOV':'↑ MOV');
   text(root,'flap-state',manualFlaps?Math.round((state.flaps??0)*100)+'%':'AUTO');
   text(root,'warning',departureAdvisory?'LOW CLEARANCE · CONTINUE CLIMB':state.warning||'');f('warning').hidden=!state.warning;
   text(root,'pause',clock.paused?'RESUME':'PAUSE');
  },
  setRunning(running){root.body.dataset.running=String(running);f('pause').disabled=!running;f('start').hidden=running;f('reset').disabled=!running;}
 });
}
