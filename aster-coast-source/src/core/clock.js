// A single, deterministic simulator clock. Rendering only samples committed poses.
// Browser RAF, recording and tests all call advance(now); only this module steps.
// All simulation time is seconds and physics state is in projected metres/radians.
const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const shortestAngleDelta = (from, to) => {
  const delta=to-from;
  return Math.abs(delta)<=Math.PI?delta:Math.atan2(Math.sin(delta),Math.cos(delta));
};
const POS = ['x','y','z','pitch','vertical','speed','rpm','time','controlRoll','controlPitch'];
const ANGLES=['heading','roll'];
const SNAPSHOT_KEYS=[...POS,...ANGLES,'near'];
const snapshot = state => {
  const pose={phase:state.phase,wow:state.wow};
  for(const k of SNAPSHOT_KEYS)if(Number.isFinite(state[k]))pose[k]=state[k];
  return pose;
};
const departurePhase=new Map([['parked',0],['taxi',1],['takeoff',2],['airborne',3]]);
function continuousPhase(previous,current){
 if(previous===current)return true;
 const a=departurePhase.get(previous),b=departurePhase.get(current);
 return Number.isInteger(a)&&Number.isInteger(b)&&b>a;
}
// Only presentation interpolates. The authoritative solver and its collision
// checks stay at 60 Hz; never join a touchdown/crash or a discontinuous reset.
export function departurePoseInterpolation(previous,current,onRunway,allowAirborneDeparture=false){
 if(previous.near>35&&current.near>35)return true;
 if(!continuousPhase(previous.phase,current.phase)||current.phase==='crashed')return false;
 if(current.phase==='airborne'&&(current.wow===true||previous.phase==='airborne'&&previous.wow===true))return false;
 const ground=p=>p==='parked'||p==='taxi'||p==='takeoff';
 // Frozen/uninitialized state and discontinuous poses must snap, not blend.
 const dt=current.time-previous.time;
 if(!(dt>0&&dt<=1/30+1e-8))return false;
 const distance=Math.hypot(current.x-previous.x,current.y-previous.y,current.z-previous.z);
 if(!Number.isFinite(distance)||distance>Math.max(previous.speed||0,current.speed||0)*dt*1.5+.2)return false;
 // Wheel support is only safely interpolated across the measured paved strip.
 if(ground(previous.phase)&&!onRunway?.(previous.x,previous.z,0))return false;
 if(ground(current.phase)&&!onRunway?.(current.x,current.z,0))return false;
 // Below 35 m continue blending the departure, not a landing approach.
 return ground(previous.phase)||ground(current.phase)||allowAirborneDeparture;
}
export function interpolatePose(previous,current,alpha,canInterpolate){
  if(!previous||!continuousPhase(previous.phase,current.phase)||current.phase==='crashed'||
      (canInterpolate&&!canInterpolate(previous,current)))return current;
  const t=clamp(alpha,0,1),pose={...current};
  for(const key of POS) if(Number.isFinite(previous[key])&&Number.isFinite(current[key]))
    pose[key]=previous[key]+(current[key]-previous[key])*t;
  for(const key of ANGLES)if(Number.isFinite(previous[key])&&Number.isFinite(current[key]))
    pose[key]=previous[key]+shortestAngleDelta(previous[key],current[key])*t;
  return pose;
}
export class SimulationClock{
  constructor({step,readCommand=()=>({}),state,stepSeconds=1/60,maxCatchupSeconds=.25,
      canInterpolate=(p,c)=>p.near>35&&c.near>35,
      onStep=()=>{}}){
    if(typeof step!=='function'||!state||!Number.isFinite(stepSeconds)||stepSeconds<=0||
      !Number.isFinite(maxCatchupSeconds)||maxCatchupSeconds<stepSeconds)
       throw new TypeError('Invalid clock configuration');
    this.state=state;this.step=step;this.readCommand=readCommand;this.onStep=onStep;
    this.fixed=stepSeconds;this.maxCatchup=maxCatchupSeconds;
    this.canInterpolate=canInterpolate;this.maxSteps=Math.floor(maxCatchupSeconds/stepSeconds+1e-9);
    this.reset(null);
  }
  reset(now=null,state=this.state){
    if(now!==null&&!Number.isFinite(now))throw new TypeError('Invalid timestamp');
    this.state=state;this.previous=null;this.last=now;this.acc=0;this.tick=0;
    this.dropped=0;this.paused=false;this.stats={steps:0,simulated:0,dropped:0,lagged:false};
  }
  // A pause/visibility/aircraft reset discards uncommitted wall-time. Resume starts at
  // the supplied monotonic timestamp (milliseconds), never catches up a hidden tab.
  setPaused(paused,now=null){
    if(now!==null&&!Number.isFinite(now))throw new TypeError('Invalid timestamp');
    this.paused=Boolean(paused);this.last=now;this.acc=0;this.previous=null;
    this.stats={steps:0,simulated:0,dropped:0,lagged:false};
  }
  advance(now){
    if(!Number.isFinite(now))throw new TypeError('Invalid timestamp');
    if(this.last===null||this.paused){this.last=now;return this.stats={steps:0,simulated:0,dropped:0,lagged:false}}
    if(now<this.last)return this.stats={steps:0,simulated:0,dropped:0,lagged:false};
    const elapsed=(now-this.last)/1000;this.last=now;
    const accepted=Math.min(elapsed,this.maxCatchup);
    const room=Math.max(0,this.maxCatchup-this.acc);
    const credit=Math.min(accepted,room);
    const lost=elapsed-credit;this.dropped+=lost;this.acc+=credit;
    let steps=0;
    while(this.acc+1e-10>=this.fixed&&steps<this.maxSteps){
      this.previous=snapshot(this.state);
      const command=this.readCommand(this.tick,this.tick*this.fixed,this.state);
      this.step(this.state,command,this.fixed);
      this.tick++;steps++;this.acc=Math.max(0,this.acc-this.fixed);
      this.onStep(this.state,this.tick,command);
    }
    // Floating-point residue stays below one simulation quantum.
    const overflow=Math.max(0,this.acc-this.fixed);
    if(overflow>1e-9){this.acc-=overflow;this.dropped+=overflow}
    this.stats={steps,simulated:steps*this.fixed,dropped:lost+overflow,lagged:lost+overflow>1e-9};
    return this.stats;
  }
  get alpha(){return clamp(this.acc/this.fixed,0,1)}
  get time(){return this.tick*this.fixed}
  renderPose(){return interpolatePose(this.previous,this.state,this.alpha,this.canInterpolate)}
  telemetry(){return {tick:this.tick,time:this.time,alpha:this.alpha,totalDroppedSeconds:this.dropped,paused:this.paused,...this.stats}}
}
