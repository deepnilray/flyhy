# CAMERA-01: Aircraft framing correction
**Scope:** chase camera only, isolated against visual Git blob e9fd4fa78c11747983a2c8b9664714dbedaa20c8. No aircraft geometry, flight model, HUD, weather, lighting, camera-cycle app code, or cockpit eye changed.

## Verified references
- Microsoft Flight Simulator 2024 SDK, [cameras.cfg](https://docs.flightsimulator.com/msfs2024/retail/content-configuration/cfg-files/cameras.cfg/): external spot camera centers on the visual model; chase distance and altitude are adjustable. Used as design benchmark, not copied.
- [Three.js PerspectiveCamera source](https://github.com/mrdoob/three.js/blob/dev/src/cameras/PerspectiveCamera.js) (MIT): perspective frustum width and actual camera projection; use the already-shipped Three.js math library.
- [camera-controls](https://github.com/yomotsu/camera-controls) ([MIT license](https://github.com/yomotsu/camera-controls/blob/dev/LICENSE)): smooth camera and fit-to-bounds technique studied. No dependency or code copied.

## Actual WebGL2 measurements
All widths are measured from projected actual visible model geometry in the game renderer, default level-flight chase view, not fabricated image overlays.

| 844×390 | Baseline width | Candidate width | Baseline bottom | Candidate bottom |
|---|---:|---:|---:|---:|
| AC-07 prop | 32.79% | 40.97% | 76.63% | 67.53% |
| Citation X | 29.89% | 45.49% | 67.68% | 62.17% |
| Concorde | 13.83% | 35.07% | 59.87% | 67.51% |

Final exact split WebGL2 compact 667×320: 43.05%, 45.49%, 36.52% respectively; model bottoms 67.54%, 61.79%, 67.51%. This protects the compact HUD beginning near 70.4% screen height and the right control dock near x=.727. At extreme bank/pitch or terrain-avoidance camera elevation, model size is reduced dynamically to keep every visible part in frame. Manual zoom may intentionally enlarge the model over UI, but remains bounded inside viewport.

Final split browser suite: actual startup, static ESM loading, 3 default aircraft, 18 pitch/bank/zoom cases, 3 camera cycles and zoom controls, 8 full gear/flap/ground configurations; exit 0. No points behind camera or viewport clipping. Offline exact shipped Three.js math: 1,800 geometry cases using measured high-precision hulls across four aspect ratios, three aircraft, five pitches, five banks, three zoom settings and two terrain camera raises; worst default mobile bottom 0.675365. These are not physical-device FPS or photorealism claims.

## Files
- Reconstructed exact candidate Git blob 6543f0496dcc6c65a69914a4406df24c108eed82.
- Five-op deterministic manifest: [CAMERA-01.semantic.json](CAMERA-01.semantic.json); verifies baseline and candidate Git/SHA256.
- Published runtime-v46 split with main visual module and eight static-data ESM files. Reassembly restores candidate byte-for-byte. Serial WebGL validated.
- Actual matched fixture screenshots captured baseline and candidate, clear and maritime, HUD visible in candidate. Level shots are unchanged by final Concorde pitch-follow delta (pitch=0); split exact projected compact bounds match. Software WebGL Low, not phone device screenshots nor a full visual-fidelity upgrade.
- Portable geometry and digest tests reproduce the numerical evidence from released modules. QA injection remained in local interception experiments, not production code.

## V46 integrated release notes
Combines camera-only visual fit with prior V45 startup, V44 resolution and V43 edge HUD. Source visual data is split into eight traceable ESM modules solely to permit reliable file transfer; exact unsplit candidate reconstructed by tests/camera-split-check.mjs. The model hull tests/camera-geometry.mjs is portable, validates 1,800 poses/viewport/zoom/terrain correction cases. No flight dynamics changes. Actual integrated Chromium injected new split static dependency failure, exact Retry restored parked WebGL2; normal clear/day 667×320 and 844×390 actual WebGL2 airborne chase, compact and expanded configuration/map checked, central routine UI clear. Both actual gameplay sizes pass. Public verification pending.
