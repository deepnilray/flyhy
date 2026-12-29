# Human-control flight audit (exact recovered preview)
Baseline commit 137c6d47c5014881f5eb81bd3929b95f9f33835b, reported on Dec 28. Raw controls were driven without route autopilot: held throttle, explicit rotation, immediate release, simple 2-second stick inputs and neutral controls. The original aerodynamic integrator is not changed by this patch.

## Reproduced
- 16 immediate pitch release trials (2 aircraft x 2 airports x 2 weather presets x full/gentle rotation): existing accessible model remains close to the ground, generally 26–42m actual altitude at 45s, with PULL UP warnings; four Leknes jet cases crash at 44–45s. This is a human control/trim defect absent from previously recorded continuously piloted route successes.
- Full right stick for 2s hits 62° bank; half input hits ~36–39°. Full pitch up for 2s generates ~22–25° pitch. A novice button or edge touch was issuing raw angular-rate demand, not a stable attitude/path request.
- Four aligned, continuous landing fixtures (both aircraft × both runways): direct moderate downward stick produces a terrain strike outside the runway after 7.7–9 seconds.
- Power alone does not auto-rotate; this remains physically deliberate and is clearly prompted by HUD.

## Existing open-source design
- FlightGear's established aircraft FDM is JSBSim: https://github.com/JSBSim-Team/jsbsim (LGPL C++ library).
- Actual general-purpose roll control source: https://github.com/JSBSim-Team/jsbsim/blob/master/systems/Autopilot.xml , angle-demand -> limited rate -> normalized surface command. It is an established source-based architectural reference for a wing-level/angle-hold assist. No external implementation or aircraft data copied; this independent JS adapter inverts the existing Flyhy solver's exact command curve and aerodynamic trim, rather than inserting incompatible C++/XML into an existing browser integrator.
- Aircraft calibration/replace-entire-solver work requires separately qualified JSBSim/WASM build, license compliance, coordinate/terrain/ground contact integration and real aircraft type model data. J-12 is fictional; not represented as a calibrated Citation X.

## Implemented
- Accessible prop/J-12 only: normalized pilot stick maps to stable ±30° bank target via bounded attitude/rate request and inverse normalized control curve. Neutral levels the wings naturally via the solver.
- Pitch stick maps to bounded climb/descent path request with real aerodynamic trim, not direct high-rate rotation. Neutral holds level path, except a modest explicit post-rotation climb request until 115m height gain or 40s or deliberate down input. The engine's actual airspeed/energy/force limits, stall protection, terrain contact, valid runway touchdown and brake remain exactly in force.
- Player throttle axis, absolute target, nudge, rudder, brake, gear/flap edge commands are passthrough. Full mode and Concorde are identity bypass; no automatic takeoff, auto-throttle, altitude teleport, immunity or hidden route autopilot.
- Patch `patch/apply.py`, `patch/accessible-command.js`. Session spread composes with the parent's independent absolute throttle UI/powerNudge conversion. No change to raw solver/source assets or remote release.

## Verified
- `audit-direct.mjs` baseline and ASSIST=1 output; `verify-human-results.mjs` asserts 16/16 immediate-release takeoffs survive; four baseline crashes disappear. Minimum 93.4m altitude gain by 45s, 29.2° max bank for 2s full stick, 14.8° half stick, 11.07° max pitch for 2s up. Neutral cruise and release settle; throttle changes preserve actual energy response.
- Four continuous approach fixtures with single modest downward stick, human-style flare triggered by runway/clearance, idle power and brakes: 4/4 land and stop within actual runways, .673–1.162m/s sink, final speed <.65m/s. The original direct command model crashes all four under same controls. Initial approach alignment, altitude and speed are test initialization, not an injected touchdown. Helle jet fixture stops with only ~10.6m runway margin; do not represent it as safe real operations.
- `controller-contracts.mjs`: full/Concorde/crashed return exact command identity; ground physical rotation direct; all power/edge/rudder/brake fields preserved; input state immutable.
- `baseline-human-audit.json`, `candidate-human-audit.json`, `landing-audit.json`, `verified-results.json`, comparison logs. This is actual solver QA; integrated browser QA is owned by parent. No claim physical phone FPS or aircraft-specific flight training calibration.
