# AC-07 response bench

Run `node scripts/compare-native.mjs /path/to/jsbsim` using a local JSBSim-Team/jsbsim checkout at 1a2e114d79af2430db02a4f7a4a85328cdc5d403. The published game contains the original AC-07 only. The offline comparison uses the checkout's C172x, eng_io320 and prop_75in2f. The bundled WebAssembly build rejected the optional guidance switch during initialization. The bench omits those guidance/autopilot systems and their three command inputs. Manual control actuators, engine and aerodynamic tables remain in use.

The CSV records a 60 Hz five-second open-loop input sequence from each aircraft's own trimmed state, 360 m MSL with level terrain, zero wind. Roll is signed bank at two seconds after a 35% command (negative is right in game). Pitch is change from trim after a 15% command for one second. The rudder response is sideslip after one second at 15%. The final column covers the full five seconds. Baseline rows are from e772d20. The Assisted rows include feedback and target bank, unlike manual mode.

| 92 kt input | Before | Revised | C172x |
|---|---:|---:|---:|
| Right roll, bank magnitude | 26.58° | 37.79° | 37.42° |
| Pull, pitch change | 2.84° | 3.96° | 3.97° |
| Right pedal, sideslip magnitude | 2.88° | 1.72° | 1.64° |

These are tuning cases, not a validation of real aircraft. Full AC-07 has greater peak sideslip in the 92 kt right roll (2.65° to 3.56°, reference 3.86°). The assisted case reduced it from 0.95° to 0.57°. The game retains its own tailwheel geometry. The updated assisted roll law uses bounded inverse airspeed feedforward and inverse-square feedback inspired by the fixed-wing section of https://docs.px4.io/main/en/flight_stack/controller_diagrams. No automatic route or landing controller is installed.

## Terrain and regression

The 40 m lighting map is a gzip-compressed RG8 derivative of the existing terrain pack. See source-v19/DEM_PROVENANCE.md and REGION_PROVENANCE.md for data credit. The command `node scripts/bake-coastal-relief.mjs` regenerates it. The optional texture costs about 7.9 MiB with mipmaps. No terrain height, route, or landing acceptance threshold changed. The 12,000-point terrain digest stays fixed. The expected 2,400-tick legacy Full flight digest changes with crossflow drag and differential lift. The historical comparison disables those effects only inside that test. A second run checks the active model against a deterministic replay and bounds its divergence from the historical short flight.
