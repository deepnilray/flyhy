# Concorde Arcade-only control qualification
Reference: FlightGear's public Concorde JSBSim model and FlightGear Concorde walkthrough. No upstream code/assets shipped from this investigation.

- FlightGear walkthrough: https://wiki.flightgear.org/Howto:Make_a_trip_in_the_Concorde
- JSBSim aircraft reference used by FlightGear: https://github.com/JSBSim-Team/jsbsim/blob/master/aircraft/Concorde/Concorde.xml (file blob f74cec493cfae01127ed970d9fa5cdb04244ac4d), engine blob 971f24c20461fe1fae29aeb43f585709eb864b18, direct thruster blob cc49e02762524f30766f3d851302040655a81a83. GPL reference used only locally; no reference source embedded in the game.
- Local native WASM reference load required excluding the ground-only pushback Tractor PID (incompatible in bundled WASM); actual flight-control/aerodynamic/propulsion data were untouched. Trimmed at 126083 kg, 200.6 m/s, 1800 m; raw 35% aileron command held 5s reached about 84.5° bank. This is a model comparison, not certified Concorde performance or actual FlightGear desktop gameplay.
- Current game's hidden Full mode, same raw 35% bank 5s, reached 56.6° bank at coast and subsequently crashed without counter-input. Do not expose that as qualified Full controls. The official FlightGear reference also requires proper manual control and fuel-balance/trim systems; the browser Arcade profile has neither equivalent full fuel nor ground systems.
- Helle 949 m and Leknes 1070.906 m mapped runway, both 30 m wide. The FlightGear walkthrough's nominal simulated takeoff/landing minimums of about 3500/2300 m exceed both. Game model is explicitly airborne-only; no fake ground operations or runway extension.
- Arcade-only source change progressively slews the existing normalized manual roll/pitch signal (retains full authority on sustained intentional hold, clears the normalized pilot command on release), applies original bounded pilot-set pitch trim, removes the previous automatic boundary bank (warnings and map limit stay), exposes three existing airborne presets. No power, yaw, aerodynamics, contact, throttle, weather or world geometry changes.

Measured 60 Hz, same game surface, 1-second full input then neutral:
| Scenario | Baseline | Candidate |
|---|---:|---:|
| Coast max bank from key tap | 23.44° | 10.56° |
| Coast max nose-up angle change | 15.45° | 4.09° |
| Coast max vertical response | 10.54 m/s | 2.74 m/s |
| High-speed max nose-up angle change | 16.75° | 4.37° |
| Neutral near east edge, 5 s auto-bank | 7.90° | 0° |
| Trim 3 s positive | ignored | +15%, measurable climb |

All three preset neutral trajectories remain stable; intentional full authority, trim reversal, stall warning, actual map safety limit and independent controls are regression-tested. Browser context remains an Arcade approximation and high-speed preset is not genuine Mach 2 cruise.
