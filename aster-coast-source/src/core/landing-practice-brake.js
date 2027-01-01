// The tutorial accepts the same binary wheel-brake controls as Free Flight.
// During practice rollout, limit pressure while moving to keep the native
// AC07 nosewheel load within the demonstrated braking envelope.
export function landingPracticeBrake(state, command) {
 if (!command.brake || !state.wow || state.phase==='crashed') return command;
 const speed=Number(state.groundSpeed);
 if (!Number.isFinite(speed)) return command;
 const prior=Math.max(0,Number(state.brakePressure)||0);
 return {...command,brake:speed<.2?1:Math.min(.32,prior+.012)};
}
export function landingPracticeCue(state,demo){
 if(state.wow||state.phase==='landed') {
  if(demo)return 'Reduce power and brake gently after touchdown.';
  if(state.throttle>.05)return 'Set power to idle.';
  return 'Hold BRK / Space until the aircraft stops.';
 }
 if(state.near<15)return demo?'Raise the nose gently before touchdown.':'Ease the nose up just before touchdown.';
 const roll=Number(state.roll)||0;
 if(Math.abs(roll)>.08)return 'Level the wings.';
 if(state.iasKnots>85)return 'Reduce power slightly to slow down.';
 if(state.iasKnots<68)return 'Increase power slightly to maintain approach speed.';
 return 'Aim at the runway and maintain a gentle descent.';
}
