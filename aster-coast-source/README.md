# Aster Coast — engine rebuild
Separate browser flight simulator source stage. Existing public Flyhy release is preserved.
## Build
Node 20.19+ or 22.12+, npm ci, npm test, npm run build, npm run preview. The browser requires WebGL2 and a secure context for SHA-256 validation; there is no hidden Canvas2D downgrade. The GitHub main release remains independent.
## Core
- 60 Hz deterministic simulation clock; simulation and visual sampling separate.
- Native projected metre coordinate frame with measured full Kartverket DTM pack, SHA-verified native residuals, separate signed shoreline class from N50, optical Sentinel imagery, shared collision/render classification; uncertain cells conservatively retain measured geometry.
- Editable full-body solver and compatibility accessible solver, manual gear and flap controls where supported. UI intention right/left converted to solver coordinate convention explicitly. First-person campaign, optional chase in free flight. Real licensed sourced J-12 scenic airframe/cockpit (underlying Citation X artwork), no claim of authentic Citation X flight dynamics.
- Actual original campaign mission/receipt identities and durable per-flight journal events. Cross-tab lock, canonical/legacy migration, chapter briefing and explicit sortie start. Chart uses the same signed coast classification as terrain and water.
- Original procedural engine/wind/runway/alert/controls audio, a single gesture-unlocked audio context; optional mute.
## Data and asset credit
See public/data/FULL_TERRAIN_PROVENANCE.md, source-v19/*PROVENANCE.md, public/assets/aircraft/*NOTICE*, corresponding GPLv2 source archives, src/adapters/release-physics/licenses and source-v19/vendor license. Contains modified Copernicus Sentinel data (2025); Kartverket N50 Kartdata CC BY 4.0. Source data/map resolution and uncertainty are documented, not field-survey fidelity claims. This browser game is not a training simulator.
## Verification
Source regression suites: node tests/pilot-command.mjs, node tests/camera-contracts.mjs, node source-v19/test-flight-audio.mjs. Browser tests require a Chromium/WebGL2 environment and Playwright. The complete independent automated first mission uses the same simulation, weather, collision and story acceptance; it is not a human-device performance certification. Do not release to main until actual phone playability and remaining story/visual gates are accepted.

## Visibility and illumination revision (V2)
## Story gameplay
Story starts with a mapped-apron walk at Helle: speak to Ingrid, check the physical parcels and letter, then speak to Eirik before boarding. Move with WASD, the four touch buttons, or the guided approach button; drag to look. The aircraft's simulation clock stays stopped until boarding. Subsequent Helle missions adapt the dispatch and manifest; Leknes uses a parked-cockpit dispatch, so an unverified walkable apron is never invented. Landing and braking to the existing campaign acceptance criteria reveals a handover. Skip opening proceeds to the aircraft; Escape returns to the menu.

These are interactive in-world gameplay and subtitle exchanges, not separately directed voiced cinematics. Actual character animation and rendering quality on the user's physical device are not inferred from software WebGL testing.

Ground motion/audio contracts: `npm test`. For actual mobile story entry, serve the built `dist` locally and run `CHROMIUM_BINARY=/path/to/chromium node tests/story-ground-browser.cjs /path/to/evidence http://127.0.0.1:8795/`. Optional `QA_SCREENSHOTS=1` records visible scenes; screenshots do not replace the interaction assertions.

The first-person WIDE view leans slightly forward to expand the usable windscreen, with CLEAR preserving the virtual pilot eye and aircraft attitude without interior masking, and PANEL returning to the traditional instrument framing. View preference persists locally. Fullscreen is an explicit user gesture on compatible browsers. Story remains first-person.
Daylight uses a representative summer solar elevation consistent with green-season imagery, with physically motivated neutral diffuse light under overcast and lower precipitation-dependent aerial veil. Actual weather transitions, precipitation and cloud geometry/inside-cloud extinction are retained. Verification includes matched-position scene frames, opaque cockpit mask and viewport/control hit tests. Neither rendering QA nor simulated flight proves physical-phone FPS.

## Human-control revision (V4)
Independent direct input audit reproduced weak accessible departure after pitch release, excessive 62° bank commands, and approach failures. The accessible prop/J-12 layer now targets bounded bank angle and flight-path response through the same aerodynamic solver; pilot still determines throttle, rotation, steering and brake. The established FlightGear JSBSim control architecture informed this independent adapter (see verification/V4_human_control_audit.md). Full/manual solver and Concorde remain unchanged; the licensed JSBSim WASM prototype is privately evaluated and not substituted for this game's model.
Touch power is an absolute lever with deterministic ±5-point tap nudges and keyboard continuous adjustment. Full mode has direct trim controls; heading card identifies track drift, stick shows actual bank. All terrain, weather and collision requirements remain active. Numeric tests and actual browser touch verification cover direct player sequences; actual physical-phone performance is still device-dependent.

Conventional pilot control direction: pulling the on-screen stick backward/down (ArrowDown or S) raises the nose; pushing forward/up (ArrowUp or W) lowers it. The on-screen stick remains visually uncluttered; its accessible description states the direction.

## Current public rebuild
The playable rebuild is published under the separate `/aster-coast/` path of the Flyhy repository's main branch; the pre-existing Flyhy R2 entry point and historical releases are preserved. The source lives in `aster-coast-source/`. Physical-phone performance is not certified.

## Low-quality first-person terrain culling
The permanent measured low-detail terrain underlay is merged into sectors; the direct Low cockpit pass now omits individual triangles belonging to whole tiles outside the camera frustum. The original index and visibility are restored before other passes even on errors. Four MiB combined CPU/GPU scratch-index payload is a hard limit; any sector beyond the cap retains full geometry. Actual three-view headless WebGL2 comparison removed 10,688, 10,688 and 33,408 triangles, with imperceptible or bit-identical pixels and no WebGL errors. This is frustum culling, not mountain-depth occlusion, and not a general device FPS guarantee.

## Experimental native flight engine
Free Flight + Touring prop + Full physics offers an optional JSBSim AC-07 flight engine. Standard remains default; Story, other aircraft and Accessible still use their existing solvers. The original fictional prop model uses actual pinned open-source JSBSim WASM for flight forces and wheel contact. Corresponding source and licenses ship under `public/fdm/`. Native coast trim and four measured-runway takeoff/landing replays, lifecycle and mobile inputs have been tested; physical-device stress stability, contact bounce elimination, and real-aircraft calibration are not claimed.

## Original loading screen restored
The measured Lofoten relief artwork, V38 loading layout and licensed Tektur font are reused from the original Flyhy release. The loading display follows verified startup progress, retains retry on genuine failure and adds no artificial delay. Both portrait and landscape browser layouts and module-failure recovery were verified.

## Startup render and asset memory
The constructor initializes camera/world state without submitting an invisible frame before the measured-coast shaders are installed; first authoritative presentation is unchanged. AssetRegistry retains parsed GLBs and their validated digest, not redundant raw buffers. Independent browser QA measured 185 fewer startup draws, 380,163 unnecessary submitted triangles removed, identical first visible framebuffer, and 7,976,504 bytes of raw asset memory released.

## Automatic device-aware rendering
Default quality is Auto. Local capability checks start known low-memory/software systems at Low; unspecified devices begin Medium. High is allowed only after sustained real render cadence and submission time meet the budget. Two slow windows downgrade; three fast windows promote, without changing physics or visible scene content beyond the selected quality profile. Small touch displays cap Auto at Medium; explicit quality query parameters remain available for controlled testing. Hardware signals stay local.

## Effect 8: baked indirect mesh-corner light
Static roof overhangs use a baked local vertex visibility factor derived from their actual geometry, reducing indirect light only near the eave. Independent ray integration and matched WebGL screenshots confirm localized shading (about 5–7% at the close visible eave). No extra draw objects or textures; full mapped scene geometry buffer size increases by about 0.95%. Dynamic sun and weather still apply.

## Passive surfaces and physically sourced light
Grass, foliage highlights, runway paint, contact shading, water shoals/foam and aircraft markings use real incident solar/lunar and diffuse sky energy rather than fixed self-brightness. Actual lamps, instruments and sky remain emissive. The direct lunar beam is exactly zero below the actual horizon; daytime intensity is unchanged. Seven matched real WebGL comparisons verified day/golden/night color, readable day runway paint, dark moonless grass and unchanged actual lamps. No additional draw passes.

## Performance and input consolidation
Heavy aircraft GLBs are loaded lazily only for the selected aircraft, with validated shared promises and safe preflight switch/retry handling. Identical compressed geography strings used by both independent decoders are stored once (4.086 MB less JS source/transfer); measured DEM inputs, decoded buffers and terrain coverage are unchanged. Contrail rendering skips impossible wakes and submits only nonzero/fading ribbon segments. The game UI avoids redundant HUD/instrument refreshes while idle/paused and avoids unnecessary per-tick input allocations while preserving fixed 60 Hz simulation, audio, chart and draw cadence. Controls retain traditional pitch, configurable response/deadzone, standard controller support, separate analogue rudder, absolute throttle, compact first-person overlay and optional desktop touch controls. Low cloud optical shadowing uses the actual bounded sunlight path; high quality adapts ray samples only to long grazing paths. Known low hardware still caps Auto at Low; unverified mountain occlusion and visually worse cloud jitter are not enabled.
