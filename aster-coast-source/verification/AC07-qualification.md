# Aster Coast · AC-07 integration qualification
Private experimental, fictional touring prop. Baseline 7e5fd7a. No deployment.

## Fresh actual browser adapter tests · lifecycle-corrected source
Each test loads and steps the same optional game adapter, measured terrain and original AC-07 JSBSim 1.2.4 WASM binary, with scripted pilot input. These component replays are not screenshots/live user flights.

|Airport|Case|IAS at 2.5 m / first touchdown|Result|
|---|---|---:|---|
|Helle|takeoff|83.45 kt|152 m runway remained; climbed above 27 m AGL|
|Helle|landing|65.23 kt|0.072 m/s final ground speed; 5 post-contact ticks with no wheel supporting the airplane|
|Leknes|takeoff|83.79 kt|232 m runway remained; climbed above 27 m AGL|
|Leknes|landing|65.22 kt|0.099 m/s final ground speed; 0 post-contact ticks with no wheel supporting the airplane|

## Native lifecycle
Pinned upstream wrapper returned from destroy() with native executor still live. Fixed by freeing the native embind instance and keeping one shared compiled module. Native test: 24/24 distinct executors released, one module used; simultaneously active pairs retained separate clocks and coordinates; double-disposal safely ignored. Upstream binary unmodified.

## Rendered production game (before lifecycle-only change)
Actual Chromium WebGL 2 game, touch viewport, checked through the real menu/controllers:
- Accessible: existing engine; optional SDK not fetched
- Full: existing engine remains default
- Optional JSBSim selected
- Story disables optional engine
- Jet original engine
- Touch throttle and traditional down-stick positive pitch
- Flaps, clear cockpit, frozen clock
- Reset clears actual engine and keeps pause
- visible production ground sortie exceeds journal threshold
- Free-flight outcome journal saved, no campaign key
- Leknes measured approach: first-person camera, real IAS, geographic heading
- A fresh, unmodified game session wrote an outcome of free / ended, 9 seconds, 43 metres, and did not write a Story save.
- The recurrent-switch/reset stress browser process crashed in the old candidate during a subsequent running ground sortie. A fresh session separately verified the actual flight journal and Leknes approach. The native leak above was reproduced separately; causation is not established, and a physical device/performance benchmark is not claimed.
- Retain current standard solver and two user-facing modes; the experimental engine is a separate option under Free Flight → Touring prop → Full physics.
- Corrected zipped source: AC07_JSBSim_Integration_Lifecycle_Fix.zip. Corrected compiled private build: AC07_JSBSim_Private_Preview_v2.zip.
- Scalar center terrain elevation, conservative fuselage center obstacle guard, no independently verified wing strike/wet tire model, and no real aircraft certification or physical phone performance qualification.
