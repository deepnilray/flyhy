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
  if(state.throttle>.05)return 'Set power to idle · Ctrl / − or lever down.';
  return 'Hold BRK / Space until the aircraft stops.';
 }
 if(state.stall||String(state.warning??'').includes('STALL'))return demo?'Lower the nose to recover airspeed.':'Ease nose down · W / ↑ or stick up.';
 const roll=Number(state.roll)||0;
 if(Math.abs(roll)>.08)return demo?'Level the wings.':roll>0?'Level wings · D / → or stick right.':'Level wings · A / ← or stick left.';
 if(state.iasKnots<68)return demo?'Increase power slightly.':'Increase power · Shift / + or lever up.';
 if(state.iasKnots>85&&state.near>=15)return demo?'Reduce power slightly.':'Reduce power · Ctrl / − or lever down.';
 if(state.near<15)return demo?'Raise the nose gently before touchdown.':'Ease nose up · S / ↓ or stick down.';
 if(state.vertical< -3.5)return demo?'Reduce the descent rate.':'Ease nose up · S / ↓ or stick down.';
 return 'Aim at the runway and maintain a gentle descent.';
}
