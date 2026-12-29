// Flyhy full flight uses clockwise heading, nose-up pitch and LEFT-positive
// bank. In aerospace forward/right/down axes this is yaw, pitch, minus roll.
// The moment solver has already advanced body rates for this <= 1/120 s step.
const pitchLimit = 85 * Math.PI / 180

export function advanceBodyAttitude(state, dt) {
  const p = -state.rollRate, q = state.pitchRate, r = state.yawRate
  const rate = Math.hypot(p, q, r)
  if (dt === 0 || rate === 0) return

  // Factor out the existing heading. Rebuild from the public pose each step
  // so spawn, contact and replay corrections need no secondary state.
  const cr = Math.cos(-state.roll/2), sr = Math.sin(-state.roll/2)
  const ct = Math.cos(state.pitch/2), st = Math.sin(state.pitch/2)
  const w = ct*cr, x = ct*sr, y = st*cr, z = -st*sr

  // Right-multiply by exp(omega_body * dt/2), exact for held body rates.
  const half = rate*dt/2
  const a = Math.cos(half), scale = Math.sin(half)/rate
  const b = p*scale, c = q*scale, d = r*scale
  const W = w*a - x*b - y*c - z*d
  const X = w*b + x*a + y*d - z*c
  const Y = w*c - x*d + y*a + z*b
  const Z = w*d + x*c - y*b + z*a

  // Normalized matrix elements suffice for Z-Y-X extraction. Preserve the
  // existing 85-degree pitch envelope, including the ability to back out.
  const k = 2/(W*W + X*X + Y*Y + Z*Z)
  const sinPitch = Math.max(-1, Math.min(1, k*(W*Y - Z*X)))
  const heading = state.heading + Math.atan2(k*(W*Z + X*Y), 1 - k*(Y*Y + Z*Z))
  state.roll = -Math.atan2(k*(W*X + Y*Z), 1 - k*(X*X + Y*Y))
  state.pitch = Math.max(-pitchLimit, Math.min(pitchLimit, Math.asin(sinPitch)))
  state.heading = Math.atan2(Math.sin(heading), Math.cos(heading))
}
