// Optional Arcade command conditioning for the civilian transport. The original
// aerodynamic/energy solver, actual input direction, power and collision remain
// unchanged. FlightGear's Concorde JSBSim model independently sums pitch trim
// with pilot elevator; this is an original, bounded accessible approximation.
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const norm=x=>clamp(Number(x)||0,-1,1);
const move=(a,b,rate,dt)=>a+clamp(b-a,-rate*dt,rate*dt);
export function createConcordeControls(){
 const memory=new WeakMap();
 return function concordeCommand(state,command,dt){
  if(state.aircraft!=='concorde'||state.physicsMode==='full'||state.phase!=='airborne')return command;
  let m=memory.get(state);if(!m){m={roll:0,pitch:0};memory.set(state,m);}
  const d=clamp(Number(dt)||0,0,.065),roll=norm(command.roll),pitch=norm(command.pitch);
  // Progressive response for brief digital key taps and direct access to full
  // authority with a deliberate hold; quicker return lets the pilot correct.
  const rate=(current,target,onset,returning)=>current!==0&&(Math.sign(current)!==Math.sign(target)||Math.abs(target)<Math.abs(current))?returning:onset;
  // A released key is no longer a pilot command. The existing solver still
  // damps its physical surface/rotation state; never replay a stale command.
  m.roll=roll===0?0:move(m.roll,roll,rate(m.roll,roll,1.1,2.2),d);
  m.pitch=pitch===0?0:move(m.pitch,pitch,rate(m.pitch,pitch,.75,2.4),d);
  state.trimNorm=clamp((Number(state.trimNorm)||0)+norm(command.trim)*.05*d,-.18,.18);
  return {...command,roll:m.roll,pitch:clamp(m.pitch+state.trimNorm,-1,1)};
 };
}
