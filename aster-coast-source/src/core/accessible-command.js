// Independent command-law implementation. Reference architecture:
// JSBSim systems/Autopilot.xml (FlightGear flight dynamics): a bounded roll
// attitude command -> roll-rate command -> normalized control surface.
// https://github.com/JSBSim-Team/jsbsim/blob/master/systems/Autopilot.xml
// The original Flyhy aerodynamic/energy/ground/contact solver is unchanged.
// This optional human control layer applies ONLY to Accessible prop/J-12.
// Fictional AC-07 Accessible lift calibration, not a real aircraft rating.
// Full force/moment and native JSBSim retain their own aerodynamic models.
export const AC07_ACCESSIBLE_STALL_MPS=31.5;
const DEG=Math.PI/180,clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),finite=x=>Number.isFinite(x)?x:0;
const ground=s=>['parked','taxi','takeoff','landed'].includes(s.phase);
const shape=x=>x*(.76+.24*x*x); // inverse of existing solver's own input curve
function inverseMoment(target,response){
 let lo=-1,hi=1;
 if(target<=response(lo))return lo;
 if(target>=response(hi))return hi;
 for(let i=0;i<16;i++){
  const mid=(lo+hi)*.5;if(response(mid)<target)lo=mid;else hi=mid;
 }
 return (lo+hi)*.5;
}
export function createAccessibleController(profileFor){
 const flights=new WeakMap();
 return function commandAccessible(state,command){
  // The BRK button is digital. On the AC-07 taildragger, holding full
  // pressure immediately after touchdown pitches the nose into the runway.
  // Meter the player's request during rollout only. No automatic braking.
  if(state.fdmModel==='ac07-jsbsim'&&state.physicsMode==='accessible'&&
     state.departed&&state.wow&&state.groundSpeed>4&&command.brake){
   return {...command,brake:Math.min(.42,Number(command.brake))};
  }
  if(state.fdmModel==='ac07-jsbsim'||state.physicsMode==='full'||state.aircraft==='concorde'||state.phase==='crashed')return command;
  const profile=profileFor(state.aircraft);
  if(!profile||!['prop','jet'].includes(state.aircraft))return command;
  let mem=flights.get(state);
  if(!mem){mem={ground:ground(state),departure:false,departedAt:0,departedY:0};flights.set(state,mem)}
  if(ground(state)){
   mem.ground=true;mem.departure=false;
   // Rotation remains explicit and physical. Rudder and brake stay direct.
   return command;
  }
  if(state.phase!=='airborne')return command;
  if(mem.ground&&state.departed){mem.departure=true;mem.departedAt=state.time;mem.departedY=state.y;}
  mem.ground=false;
  const pitch=clamp(finite(command.pitch),-1,1),roll=clamp(finite(command.roll),-1,1);
  // Neutral immediately after liftoff retains a modest initial climb until
  // gaining 115 metres (or 40 seconds, or a deliberate downward input).
  // This is a climb command only; no ground following, auto-rotation,
  // auto-throttle, teleport, altitude floor, or stall immunity.
  if(mem.departure&&(state.y-mem.departedY>=115||state.time-mem.departedAt>=40||pitch<-.10))mem.departure=false;
  const density=clamp(Math.exp(-(state.y-445)/8700),.38,1.12);
  const q=density*(state.speed/profile.cruise)**2, dynamic=clamp(q,.32,1);
  const bankCos=Math.max(.34,Math.cos(state.roll));
  const stall=state.aircraft==='prop'?AC07_ACCESSIBLE_STALL_MPS:profile.stall;
  const stallSpeed=stall/Math.sqrt(density*bankCos);
  const margin=state.speed/stallSpeed;
  const bankLimit=(margin<1.11?15:30)*DEG;
  const targetBank=roll*bankLimit;
  const desiredRollRate=clamp((targetBank-state.roll)*1.8-finite(state.rollRate)*.12,-27*DEG,27*DEG);
  const rollMoment=desiredRollRate/dynamic;
  const rollCmd=inverseMoment(rollMoment,u=>shape(u)*profile.rollAuthority-state.roll*.95*(1-Math.abs(u)));
  // Stick is a flight-path request (not a raw angular-rate command).
  // Small movements give gentle climbs/descents; centre levels the path.
  // Airframe energy and AoA still come from the original model.
  const climbLimit=(state.aircraft==='jet'?10:8)*DEG;
  const descendLimit=8*DEG;
  const energy=clamp((margin-1.02)/.24,0,1);
  const neutralClimb=mem.departure?4.5*DEG*energy:0;
  let gammaDemand=pitch>=0?neutralClimb*(1-pitch)+climbLimit*pitch*energy:neutralClimb*(1+pitch)+descendLimit*pitch;
  // As lift margin disappears, avoid requesting impossible climb. The
  // actual solver can still stall/descent/crash at insufficient energy.
  if(margin<1.03)gammaDemand=Math.min(gammaDemand,-3*DEG*clamp((1.03-margin)/.12,0,1));
  const liftQ=density*(state.speed/stall)**2*.46/1.44;
  const trimAlpha=clamp((.46/Math.max(.33,liftQ*bankCos)-.46)/3.2,-.135,.178);
  const pitchNeutral=clamp((.46/Math.max(.33,liftQ*bankCos)-.46)/3.2+state.gamma*.25,-.135,.16);
  const desiredAlpha=clamp(trimAlpha+1.6*(gammaDemand-state.gamma),-9*DEG,11*DEG);
  const targetPitch=clamp(state.gamma+desiredAlpha,-22*DEG,24*DEG);
  const desiredRate=clamp((targetPitch-state.pitch)*2.7-finite(state.pitchRate)*.15,-17*DEG,17*DEG);
  const pitchMoment=desiredRate/dynamic;
  const pitchCmd=inverseMoment(pitchMoment,u=>shape(u)*profile.pitchAuthority+(pitchNeutral-state.pitch)*1.15*(1-Math.abs(u)));
  return {...command,roll:rollCmd,pitch:pitchCmd};
 }
}
