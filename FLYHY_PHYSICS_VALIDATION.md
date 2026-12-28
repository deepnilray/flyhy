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
