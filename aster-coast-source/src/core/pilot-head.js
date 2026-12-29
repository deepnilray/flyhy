// Presentation only. Both solvers replace vertical velocity on contact.
// The receipt holds the speed normal to the runway at the instant of impact.
export function contactStrength(f) {
  const sink = f.landingSample?.sinkRate ?? Math.max(0, -(f.vertical || 0));
  return Math.min(1, .16 + Math.max(0, sink) * .265);
}

// Exact critically damped spring for constant target over one sample.
// x and v are in metres and metres/second in the aircraft's local frame.
function settle(axis, target, dt, omega) {
  const error = axis.x - target, decay = Math.exp(-omega * dt);
  const step = (axis.v + omega * error) * dt;
  axis.x = target + (error + step) * decay;
  axis.v = (axis.v - omega * step) * decay;
}
const limit = (x, max) => Math.min(max, Math.max(-max, x));

export function createPilotHead(motion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')) {
  const side = {x:0,v:0}, up = {x:0,v:0}, aft = {x:0,v:0};
  const pose = {x:0,y:0,z:0,pitch:0};
  let time, lastPlane, speed, heading, phase;
  return function sample(f, enabled) {
    const now = f.time, dt = now - time;
    const moving = enabled && !motion?.matches && !f.photoMode && !f.groundScene &&
      f.phase !== 'parked' && f.phase !== 'crashed' && Number.isFinite(now);
    const gs = f.groundSpeed ?? f.speed ?? 0;
    if (!moving || f.aircraft !== lastPlane || !(dt >= 0 && dt <= .25)) {
      side.x = up.x = aft.x = side.v = up.v = aft.v = 0;
      pose.x = pose.y = pose.z = pose.pitch = 0;
    } else if (dt > 0) {
      const flying = f.phase === 'airborne';
      // In a coordinated left bank, the negative heading rate cancels
      // gravity's component along the right wing. Keep heading wrap continuous.
      const bank = f.roll || 0, turn = Math.sin((f.heading || 0) - heading) / dt;
      const lateral = gs * turn * Math.cos(bank) + 9.81 * Math.sin(bank);
      const accel = (gs - speed) / dt;
      const load = flying ? (f.load ?? 1) - 1 : 0;
      const contact = phase === 'airborne' && f.phase === 'landed';
      if (contact) up.v -= .86 * contactStrength(f);
      settle(up, limit(-load * .009, .012), dt, 21);
      settle(side, limit(-lateral * .0016, .011), dt, 15);
      // Avoid treating a change from airspeed to wheel speed as braking.
      settle(aft, contact ? 0 : limit(accel * .0015, .012), dt, 14);
      pose.x = side.x;
      pose.y = limit(up.x, .019);
      pose.z = aft.x;
      pose.pitch = pose.z * .21 + pose.y * .16;
    }
    time = moving ? now : undefined;
    lastPlane = f.aircraft;
    speed = gs;
    heading = f.heading || 0;
    phase = f.phase;
    return pose;
  };
}
