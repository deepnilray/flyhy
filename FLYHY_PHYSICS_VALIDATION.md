# Flight physics validation
Existing force/moment full and accessible simulation, not a calibrated pilot-training model. [Full physics report](releases/FULL_PHYSICS_REPORT.md), [V36](releases/RELEASE_V36.md). Prior V34 24 + V36 24 + V36 wind96 suite PASS, controls/flight/runway retained.
- V42 FLY-005: 48 valid runway approaches zero false terrain warnings, 60 unsafe retain warning, 2 measured terrain edges and 4 individual wing hazard fixtures PASS; actual telemetry 207→0 false frames in one matched 5m/s crosswind with identical trajectory and 7.03s touchdown. Public exact chunk and startup verified. Two crosswind prop cases re-launch under retained inputs; separate rollout.
- FLY-010 independently approved final intent-latch 88 rollout cases, no arbitrary throttle clamp; integrate individually after visual issues.
- FLY-007 current map-scale discrepancy: legacy .6 multiplied every source coordinate distance, Helle 949m physically 569.4, Leknes 1070.906 physically 642.544. Isolated 1:1 and history migration underway; preserve exact survey pack and prior records, revalidate all adjusted physical fixtures, do not release before final independent review.
- Remaining calibrated aircraft coefficients, realistic energy balance and maneuver tests, actual hardware and mission walkthrough.

### FLY-017 • Full flight attitude

The Full solver computes angular acceleration in body axes. Feeding those rates directly to Euler angles left the pitch axis horizontal as the wings banked. At V48 development base `9b4aa40`, initialize an airborne jet at zero pitch, 60° bank, heading north and body pitch rate +0.3 rad/s. Advance one 1/120 s substep with no control input. The ratio of the incorrect axis displacement to the intended forward displacement was 100% at 60° bank and 128.56% at 80°.

The update uses forward, right and down axes. Positive Flyhy bank lifts the right wing, so the standard rate tuple is (−rollRate, pitchRate, yawRate). Right-multiply orientation by the unit quaternion of that body rotation after moments update each substep. Normalize on matrix extraction. The global yaw factors out as a left rotation and returns after extraction. Rebuild from the public pose so changes due to contact, spawns and replay corrections remain authoritative.

Node 24.24.0, `node tests/body-attitude.mjs`, seed 96785, all three aircraft, 1,200 one-step randomized states. Maximum Euclidean basis-vector error against a separate world-axis Rodrigues rotation fell from 0.0270291 to 1.95 × 10⁻¹⁵, under the 10⁻¹¹ limit. Maximum isolated pitch relative error fell to 4.49 × 10⁻¹⁴. Both pitch limits and recovery passed on each aircraft. `node tests/bank-replay.mjs` drives the experimental source clock and Full solver with the same eight seconds of commands at 15, 24, 30, 45, 60, 90, 120 and 144 Hz. All 24 runs reached identical end poses per aircraft. These are simulated render schedules. The game’s original ±85° pitch constraint still limits vertical maneuvers. Aerodynamic coefficients, moment dynamics and landing rules are unchanged.

Reviewed [JSBSim FGPropagate.cpp, eBuss1](https://github.com/JSBSim-Team/jsbsim/blob/33e9bbf573c124d13e52e52ffe8594cd392be1a0/src/models/FGPropagate.cpp), LGPL-2.0-or-later. Original JS implementation with no upstream source or runtime dependency added.

### FLY-025 • Interpolated bank

At ±179° bank crossing the ±π seam, the live V48 render helper selected a 358° path. Its midpoint was upright during inverted flight. The app now wraps the difference before interpolation using the existing heading helper. `node tests/roll-interpolation.mjs` exercises the actual render helper at 28 combinations of direction, start and frame fraction. Maximum angular error fell from 180° to 2.55 × 10⁻¹⁴°, under the 10⁻⁹° limit. Heading, position and the committed simulation state were preserved. This is a numeric pose check. Screen recording remains outstanding.

Reviewed [Godot 4.4 math_funcs.h, lerp_angle](https://github.com/godotengine/godot/blob/4c311cbee68c0b66ff8ebb8b0defdd9979dd2a41/core/math/math_funcs.h), MIT, as a reference for shortest-arc interpolation.

### FLY-026 — Jet credited for nose-only runway contact

On `engine/rebuild` at `9b4aa40`, the landing gate treated any wheel as sufficient support. Start at 57 m/s, 1.2 m/s descent, 60 m inside the runway end, 20 mm above projected wheel contact. Test −0.10 and −0.15 rad pitch, both surveyed strips and directions, Accessible and Full, 60 and 120 Hz step calls, plus Full at 96% gear extension. The baseline credited 32 of 36 nose-only contacts as landings. Four others received a generic crash.

Run `node nose-first-test.mjs` inside the candidate runtime. Under Node 24.24.0 on Linux the revised model rejected and identified all 36 nose-only contacts, accepted 100 intended contacts including both bank directions, and continued to reject 20 hard or gear-up arrivals. The main wheels were 0.303–0.582 m above the strip at projected nose contact. The recorded failure now includes attitude, time, and main clearance. Retry clears the event. All 156 cases use the existing game integrator.

The individual wheel probes include pitch, roll, extension and surveyed grade. Either main can support touchdown. The simultaneous-contact allowance of 55 mm equals one 60 Hz tick at the existing Full jet sink-rate limit of 3.3 m/s. Converting larger nose-only contacts into a failed approach is an explicit game assumption. No strut compression, damage loads or rebound are simulated. Tailwheel propeller aircraft and the airborne-only Concorde retain their original rules.

### FLY-027 — Assisted jet contacts a fictitious fourth wheel on downhill pavement

The Accessible collision floor flattened the wheelbase at the aircraft origin, even after projecting contact points onto the sloped runway. Reproduce using `node slope-contact-test.mjs`. For nominally simultaneous gear contact with 25, 35, 45 and 50 mm nose lead, start 25 mm above actual contact in both directions at both strips. Baseline Svolvær registered four premature crashes, and four Leknes cases rested about 3.2 mm high. With the projected wheel and body contacts plus a separate center surface test, all 16 fixtures remain airborne at the first step and land once with vertical error below 0.1 mm. Off-runway collision fallback is retained.

Reviewed [JSBSim FGLGear.cpp](https://github.com/JSBSim-Team/jsbsim/blob/33e9bbf573c124d13e52e52ffe8594cd392be1a0/src/models/FGLGear.cpp#L301-L389) for per-contact geometry and strut logic, LGPL-2.0-or-later, and [FAA Airplane Flying Handbook, Chapter 9](https://www.faa.gov/sites/faa.gov/files/regulations_policies/handbooks_manuals/aviation/airplane_handbook/10_afh_ch9.pdf#page=35) for wheelbarrowing. Both fixes use Flyhy geometry and original JavaScript. No upstream code or dependency added.
