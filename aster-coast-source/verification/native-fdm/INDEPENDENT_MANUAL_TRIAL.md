# Independent manual flight controller trial (civilian AC-07 only)

**Separate opt-in test build, not production.** Start a fresh Day 1 mission with `?controller=manual-fg&play=story`, or choose free flight with the same flag plus `play=free&departure=airport` (or `leknes`). The optional visible runway-steering checkbox is initially **off**; `departureAssist=on` is an explicit convenience. It changes only ground steering before departure and yields immediately to pedal or brake input. It cannot hold heading/track in flight or command power, pitch, brakes, trim or position. Manual mode requires Touring prop, JSBSim AC-07 and Full physics; campaign history and journal are temporary in-memory data, independent of the regular game.

## Independent reference
FlightGear 2024.1 manual, primary controls, keyboard and joystick conventions: https://flightgear.gitlab.io/getstart/release-2024.1/en/HTML/getstart-ench5.html. The reference uses distinct elevator, aileron, rudder, throttle, trim, brake and flaps; manual controls separate from autopilot. Our ordinary WASD/QE and numpad controls are spring-centered and progressive (deliberate choice to avoid retaining a keyboard deflection invisibly), analog controls are direct. No upstream code or aircraft assets copied. Upstream JSBSim FlightGear adapter example documents aerodynamic rudder vs ground steer signs: https://github.com/JSBSim-Team/jsbsim/blob/master/examples/FlightGear.cxx. This generic example is not a tailwheel model reference. Actual modeled AC-07 tailwheel tested at +/-20% pedal: original model’s steering sign gives −8.430°/+8.596° heading motion; blindly substituting generic reference sign reverses turns to +8.561°/−8.395°. We retain native tailwheel sign. Actual JSBSim and original project assets unchanged.

## Verified evidence
* Exact native state equality for 4,740 ticks across nine direct-analog tests (neutral clear/maritime, deliberate pitch/roll/rudder signs, trim and power), original Full vs independent adapter. Analog inceptors take only operator source data, never state, heading, position, navigation, wind or terrain.
* Actual 2D browser keyboard W/S/A/D after six 60Hz samples ±0.135, Q/E ±0.18; all center on release, blur reset, gamepad requires a neutral round-trip, simultaneous emulated touch analog stick/rudder/power, differential brakes, trim taps and flap edges pass. These are browser emulated inputs, not a physical Android/joystick measurement.
* Separate keyboard-only deterministic QA pilot, 20Hz decision sampling (no such pilot in the game): 4/4 native takeoffs followed by 18s airborne; lateral at lift Helle clear −1.38m, maritime +11.85m, Leknes clear −1.97m, maritime +5.63m; no crashes. Terrain cautions can still occur and need normal pilot response.
* Separate independent analog adapter plus existing scripted QA pilot: actual Full maritime Helle→Leknes, 1596.9 simulated sec, 1 delivery receipt, 1.79m/s sink, 0.639m/s stopped speed, zero crashes. Same prior native timing. Not a personal physical human flight, not a real FlightGear desktop binary benchmark.
* Optional explicit ground-only aid, external QA pilot independently commanding pitch and bank: 4/4 native takeoffs and 18s airborne; zero aid ticks after airborne, manual pedal/brake override; liftoff lateral Helle clear −1.45m/maritime +9.52m, Leknes clear −2.00m/maritime +5.22m.
* Separate narrow Accessible response correction inherited from parent 37726e3: physically same native airplane, calibrated deliberate pull above 55kt. Eight weather/airport .35 tests pass; previous Leknes rain/maritime overran. Zero and .85 sampled traces unchanged. No new heading hold.
* Separate keyboard throttle indicator actual AC-07 state .70 shown in desktop/narrow keyboard layouts; original touch bank unchanged.
* In-memory campaign/history/journal isolated, no production lock or write; trial ends at Day1 and can switch to free flight.

## Important physical distinction
Custom Touring Prop is not native AC-07; identical 16-case backend/airport/weather/mode matrix shows custom 8/8 takeoffs, but native Full with no pedal input departs the runway on both airports. Model prop torque, tailwheel and crosswind can make neutral controls drift; that is not a hidden remote agent. Full manual requires deliberate rudder/trim. Trial does not flatten native physical consequences to imitate a simpler game solver.

## Build
1f5b96b4e0858b5ce8a480d9eeac052d1392ae7bf5f31c5b2ecd4f35670e6b56  dist/index.html
33a24a01c89c5661b6391a517df8ac44acaeff8ffbc921aec93d0c9dee98d7ba  dist/assets/index-q0x9N4Nz.js
8539e63a064bebf1e9db7413efec9dd32c43a0ebf5140a4de4f5c201ae43b5d1  dist/assets/ac07-runtime-Dgs4cB_V.js
39c7ea42a5e62df152d0cd42ae1ac8826c41b1606054e2c8d3b1ab995aab2b8b  dist/assets/visual-s-KVqvgo.js
  <script type="module" crossorigin src="./assets/index-q0x9N4Nz.js"></script>
9f4d1a56dc309ef946866d02b867aade0c81fafb1c5469ea08554bb7433e2c11  src/core/manual-flight-input.js
ca147e7cb612330c73503cdabdad842044d802c838434ab4d054f4e65631bd57  src/fdm/manual-runway-aid.js
77 /tmp/manual-fg-npmtest.log


All 32 default test targets passed against the final source after storage isolation; the dedicated storage gate passed as well. The final production build compiled (5.45s). No 3D renderer change and identical visual bundle hash. Actual full 3D app URL trial still requires independent browser confirmation; no claim deployed or approved.

Actual upstream C172P reference engine comparison completed; see C172P_REFERENCE_COMPARISON.md and executable study fixtures. No aircraft model distributed.