# Flyhy authoritative issue register
## FLY-001 — Loading hangs after failed entry or dependency request
- Severity: P0, startup. Baseline V37 `67e84c0`; Chromium WebGL2 local HTTP, injected entry `runtime-v37/app.js` or static dependency `chunk-Z7LI7W3I.js` network abort.
- Expected: offer a usable reload when required module fails. Actual before: “Preparing Lofoten…” permanently visible, Start disabled, Retry hidden.
- Root cause: window non-capturing error listener misses resource-error events dispatched at the entry module; old loading observer only displays Retry after error text.
- Fix: capture filtered module-script errors and ErrorEvent; handle unhandled startup rejection, ignore optional media error; detach handlers on completion. No flight physics change.
- Independent tests: direct entry and dependency abort → Retry visible → remove induced failure → click Retry → parked/Start enabled/overlay detached; optional loading-loop video abort → normal startup. Reviewer PASS. Verification: `node tests/loading-startup-regression.cjs` with Playwright and a local HTTP server.
- State: VERIFIED LIVE. Commit `7a4006e728cf31391385bbd87fe028375853d64a`; [PR #3](https://github.com/deepnilray/flyhy/pull/3) merge `77bb4bf8a4310764dd25939360adf0f1a9efc7d7`. Public V37 exact served loader: injected static dependency failure → Retry → real parked WebGL2 runtime, 954 land tiles. Root portable test 3/3, independent reviewer PASS. No flight changes.
## FLY-002 — Loading presentation not updated as requested
- Severity: P2, experience. V37 still used the prior rain/firefighter poster and 305 KiB loop. User requested change 13:18 IST Dec 28.
- Acceptance: distinctive measured Lofoten design, no fake progress or artificial delays; actual terrain tile counts, usable retry, legible landscape/portrait, no gameplay changes.
- State: implemented, tested and independently reviewed; [V38 evidence](releases/RELEASE_V38.md). Actual terrain chart replaces old video; four layout checks, real startup progress, recoverable failure and optional image error tested. Byte-exact art regeneration. VERIFIED LIVE, [PR #4](https://github.com/deepnilray/flyhy/pull/4), merge `5e2feb75b6f57489170116bd2bb535eb7b480c02`. Fresh public Chromium WebGL2 startup reached parked, 954 land tiles. 
## FLY-003 — Stale tab can erase campaign delivery
- Severity: P0, save. V37 actual Chromium, same-origin two tabs, tab 2 accepts completed leg; stale tab 1 START STORY overwrites persisted completed list with empty record.
- Root cause: unconditional `localStorage.setItem` in app pa(), campaign only loaded at startup.
- State: reproduced; isolated implementation candidate guards against stale writes, eight browser cases passed including non-owner free-flight Back/pause/resume, reviewer PASS on revised ownership guard; VERIFIED LIVE in V39. Eight integrated browser cases passed, existing controls/flight/map/runway suites passed. [PR #5](https://github.com/deepnilray/flyhy/pull/5) merge `13ed63eb2378d6d2af142d00dd4e9bc6d4b25742`, fix commit `5a7e084c8e40e4d87db1a681f2121da3d1e4bb3b`. Public app and entry bytes matched; actual startup reached parked WebGL2 with 954 surveyed tiles.
## FLY-004 — Expanded map intercepts independent controls
- Severity: P1, mobile. V37 667×320 emulated landscape: expanded map intersects top 5/25 hit samples on each four independent pitch/rudder buttons; physics continues.
- Root cause: centered large chart height plus toolbar/caption overlaps controls, higher z-index.
- State: reproduced; reviewer rejected initial narrow viewport overlap; refined final CSS independently passed 15 browser cases and 20,625 rectangular button hit samples; VERIFIED LIVE V40, [PR #6](https://github.com/deepnilray/flyhy/pull/6), merge `90da6e187dfdb21200ab2d1c6e39a2d7f2369f5d`. Exact served HTML, actual public WebGL2 airborne with 954 land tiles, expanded chart left all 275 flight-control hit samples accessible. Keep separate from navigation readability. 
## FLY-005 — Valid final approach receives false terrain warnings
- Severity: P1, flight feedback. V37 valid short-final landings at both airports show PULL UP in approach despite valid touchdown.
- Baseline independent matrix: 2,036 incorrect warning frames in 24 valid touchdown cases. Isolated final candidate: 48 valid directional landings with zero false warnings, 60 unsafe approaches still warn/collide, 2 actual terrain edge clearances, 4 injected wing hazards, 144 existing regressions; independent reviewer PASS for final per-point refinement; VERIFIED LIVE V42; [PR #8](https://github.com/deepnilray/flyhy/pull/8) merge `dea12c813436fa6a36459def70c3c7792ebfe3b6`; 114 integrated safety cases and existing CLI passed; exact public chunk and entry, parked WebGL2, 954 surveyed tiles verified.
- Do not weaken physical collision handling to suppress warnings.
## FLY-006 — Approved V31 walking not integrated
- Severity: P1, character experience. Live V37 uses older automatic CMU-derived arrival/briefing; exact V31 first-person rain/wind/footstep sequence approved by owner is only confirmed in video [Drive evidence](https://drive.google.com/file/d/1HSuOTxZNCc_LXDMyL1Ftc1aenngfpvCI/view).
- Source recovery blocked: available Library V29/V30 historical source IDs not visible; no matching V31 repo branch or Drive archive. Do not counterfeit the exact approved movement. Continue source recovery; request original source if required.
## FLY-007 — Real geography and simulation distance scale differ
- Severity: P1, architecture/physics. Verified historical 0.6 map scale: Helle nominal 949 m runway is 569.4 simulated SI m; Leknes nominal 1071 m is ~642.5 simulated SI m. This is documented game compression, not yet a corrected 1:1 simulation. Must migrate geometry, surfaces, time/distance and physics coherently, not multiply a single parameter.
- State: V48 candidate: source-unit/physical-metre conversions centralized at 1.0; map chart, boundary guards and renderer texture scales migrated. Helle 949 m, Leknes 1070.906 m, route 44.98 km physical. Legacy .6 records preserved with explicit markers, separate canonical keys and shared old/new campaign lock; lockless mode cannot mutate saves; 8 migration + 8 stale-save cases, 72 boundary cases, 2,400 independent boundary steps and ten numerical suites pass. Actual local WebGL2 full DTM 954/954 tiles, zero missing-known. Public verification pending.
## FLY-008 — Canonical editable source incomplete
- Severity: P2, architecture. Current distributed bundle and compatibility module are tracked; no unbundled current build manifest found. Risk of regression on regeneration.
- State: confirmed source-control gap; preserve existing versions and reconstruct a reproducible build in a separate issue.

## FLY-009 — Exact route destination hidden by fixed minimum map extent
- Severity P1, navigation. Route chart always retained 6km physical span, obscuring short legs; generic CHECK marker and rounded scale insufficient. User explicitly reported inability to locate destination.
- Fix: route auto-fit to current leg (720m floor, airport/runway-aware), separate fixed 6km LOCAL chart, exact named target label and scale indicator, honest off-chart arrow, target ring when ownship overlaps. Distance uses existing simulation coordinates, not a claim of 1:1 geographic scale.
- Independent tests: 160 route + 152 local source-coordinate fixtures, 38 proper off-chart directions, 76 closer-leg improved separations, exact target projection; four real WebGL mobile free-flight sizes and 5,200 control hit samples. Actual campaign target route/local/restore verified in compatibility 2D; cloud WebGL campaign page crashed, do not claim 3D story validation. Integrated source preserves V39 save region byte-for-byte, CLI passed. VERIFIED LIVE V41, [PR #7](https://github.com/deepnilray/flyhy/pull/7) merge `15a302925ebbf924719a844088cda49831dd5c6f`; integrated eight campaign saves and actual compatibility campaign route toggles passed. Public airborne WebGL2 954 tiles, exact named Svinøya target; 1.8km auto-fit, 6km LOCAL, restored 1.3km auto-fit as flight progressed; 275/275 tested visible control points.
## FLY-010 — Unintended re-liftoff after accepted touchdown
- Severity P1, flight. Accepted landing incorrectly reverted to takeoff with retained approach commands. Final candidate preserves landed phase and only re-arms ground takeoff following intentional control changes; original lift/rotation criteria preserved. Independently rejected fixed throttle gate, revised intent-based solution PASS 88 new cases and older 144 + FLY-005 + controls/map/runway suites. V47 exact candidate integrated with prior navigation/HUD/camera/loader, FLIGHT-03 88 rollout cases + previous approach/CLI all PASS. VERIFIED LIVE V47, PR #13 merge c66d344c955ae00c2ae4921e4cab580d12ab33e0. 88 cases rerun; exact public 23/23 files and terrain pack; 954/954 known tiles, zero page errors, actual WebGL2. Software rendering only.
## FLY-012 — Flight view obscured by routine HUD
- P1 usability. User rejected V40/V41 screenshot: center gear/flap/trim strip, free-flight toast and instrument stack obstruct actual aircraft/horizon, despite all controls passing hit tests.
- Require clear central flight rectangle x30–70%, y24–70%, no obstructive routine overlay, readable edge-based instruments and controls in both simulation modes, accessible settings, camera, map, gear/flaps/trim. Actual WebGL baseline and after in 667×320, 667×375, 844×390 and independent review. Benchmark actual official X-Plane and Aerofly cockpit/chase screenshots and Infinite Flight tutorial; do not copy assets. V43 compact configuration edge docks, no centered startup toast, lower HUD and short labels. VERIFIED LIVE V43 [PR #9](https://github.com/deepnilray/flyhy/pull/9) merge `8681ac4707fc841366aaf556a69aeb6eb0e7afa7`; integrated 13,100 HUD samples and 8 campaign saves; exact public WebGL center clear with expanded chart and 300/300 configuration hit points.

## FLY-013 — Chase camera frames aircraft too small and low
- P1 experience. Actual model bounds projection at 844×390 prop ~33% width, jet ~30%, Concorde ~14%; lower edge overlaps HUD. Independent final camera candidate approved; V46 split exact, projected mesh convex hull fitted to viewport + HUD-safe area; 1800 geometric stress cases, actual compact aircraft/camera/gear/pitch/bank/zoom tests passed. VERIFIED LIVE V46 [PR #12](https://github.com/deepnilray/flyhy/pull/12) merge 65cb9cde8293c0acf45479bdb81a8229e10bd90f. Public exact nine camera files + app/wrapper and real airborne WebGL2 954, central clear, 300/300 configuration control hits. Combined normal gameplay and split abort/retry PASS at 667×320 and 844×390. MSFS SDK/Three.js/camera-controls MIT reference.
## FLY-014 — Stacked Low rendering scale unnecessarily reduces mobile image clarity
- P1 render. Actual 844×390 CSS, 337×156 drawing buffer (40% DPR, 16% area) on software Low due .8 × .5. Isolated Low-only bounded floor candidate gives 506×234, actual paired WebGL2 visual proof and 1728 numerical combinations pass; preserve Auto emergency behavior. Independent reviewer PASS direct patch plus small wrapper exact equivalence; VERIFIED LIVE V44 [PR #10](https://github.com/deepnilray/flyhy/pull/10), merge `c74cb85112ecb000058a0a02e801e1539751c595`; exact public wrapper, app and base visual; actual public WebGL2 506×234 at CSS844×390, 954 tiles. No physical FPS claim.

## FLY-015 — Required dynamic 3D import failures can silently select compatibility
- Severity P0, startup. Unlike static entry abort (FLY-001), app catches failed visual dynamic import as if WebGL was unavailable, calls simplified compatibility renderer and completes startup. A transient missing asset/module should not silently change intended experience. Browser actual retry must work. Explicit compatibility mode and genuine unsupported device fallback remain intact.
- Split camera module graph adds eight required data modules; serialize required import recovery before camera. Reference Vite build docs and MDN native module guide. V45 independently approved actual Chromium 7/7 cases: required direct/transitive import abort + Retry to WebGL2, missing export, arbitrary constructor exception, true context loss, explicit compatibility, genuine WebGL2 unavailable; optional aircraft module fallback still works. VERIFIED LIVE V45 [PR #11](https://github.com/deepnilray/flyhy/pull/11), merge `7cf25f7e612f7a6eaa30c9d2ea8a2f1da95bc038`. Public exact app/loader/entry, actual dynamic wrapper abort showed interrupted status with controls disabled and compatibility hidden; Retry restored parked WebGL2, 954 tiles, two fetch attempts.

## FLY-016 — Business jet name and physics model dimensions disagree
- P1 aircraft engineering. Existing Citation X converted exterior 12.15m length (documented scaled game asset); full jet profile span11.758m, mass5050kg and combined thrust26.7kN are not real 750 dimensions/mass/thrust. Official EASA type data supports much larger 22m/19m airframe and two 28.66/30.09kN engines. Real takeoff/landing field suitability depends on weight/conditions and real performance data. Avoid blind parameter tuning or airport operations claims. Research pinned licensed PAF model and JSBSim flight reference; coherent full model/gear/cockpit/controls/airport compatibility and independent validation needed. Accessible arcade separate. No real-aircraft training claim.

## R1 validation scope
The following new entries refer to the development branch `engineering/flight-reliability-r1` branched from 9b4aa40. Reproduce against the same-named V48 file by copying the relevant test into a disposable copy of runtime-v48. Browser checks and physical hardware results are separate from the numerical, VM and source tests here.

## FLY-020 — Restore only known settings at startup
- P0 startup. Put `{"stale":true,"aircraft":"prop"}` in `flyhy-lofoten-settings-v1` and reload. Unfiltered assignment made the app look for a missing HTML control. Four fixtures threw at binding and two more allowed unexpected properties.
- Import only own, enumerated values, including the legacy path. Preserve valid preferences, legacy departure exclusion, explicit URL overrides and weather migration. Both actual startup sections now pass 19/19 cases against the entry's IDs including denied storage and quota exceptions.
- Run from `runtime-v48-r1/` with Node 24.24.0 on Linux using `node tests/settings-startup.mjs`. Verified on the R1 development branch. See the [commit log](FLYHY_CHANGELOG.md) for revision and release state.

## FLY-021 — Apply queued trim on the next physics tick
- P1 flight controls. In Full mode press +1° between two 60 Hz physics ticks. V48 consumed input in the display loop even when no simulation tick followed. It also reused a click on catch-up frames.
- Sample the configuration controller at every fixed tick. 174/528 frame phases lost their tap before. The same sequence now delivers all 528 and preserves subsequent held trim. Unchanged control tests passed.
- Run from `runtime-v48-r1/` with Node 24.24.0 on Linux using `node trim-test.mjs`. Verified on the R1 development branch. See the [commit log](FLYHY_CHANGELOG.md) for revision and release state.

## FLY-022 — Keep gamepad yaw and pitch dead zones independent
- P1 controller. Select standard gamepad. Apply [0,0,0.95,0.12]. The radial filter admitted pitch drift during a rudder command. 32 of 40 combinations gave unwanted input.
- Filter and rescale each physical axis separately. All 40 now isolate the intended axis. Diagonals can command both axes at full deflection. Named touch controls, trigger and keyboard behavior tested in the existing controls harness.
- Run from `runtime-v48-r1/` with Node 24.24.0 on Linux using `node gamepad-test.mjs`. Verified on the R1 development branch. See the [commit log](FLYHY_CHANGELOG.md) for revision and release state.

## FLY-023 — Fit both runway thresholds in the Story route chart
- P1 navigation. Fly the final 2 km of each Story leg from either runway direction. The mission projection discarded the solver's runway dimensions and the chart fitted only its centre. 832/832 drawn strips disagreed with the solver. 304/416 route frames cropped an end.
- Pass surveyed dimensions and heading through the mission and include the rotated footprint in the cache check and fit. All 832 samples now agree within 1 µm in model space. Zero cropped ends on ROUTE. LOCAL retains 6 km. Existing 312 navigation fixtures and 12 two-scale legs pass.
- Run from `runtime-v48-r1/` with Node 24.24.0 on Linux using `node tests/campaign-runways.mjs`. Verified on the R1 development branch. See the [commit log](FLYHY_CHANGELOG.md) for revision and release state.

## FLY-024 — Mark unvisited optional Story beacons on both charts
- P1 navigation. Open each Story chart at departure and again in LOCAL near its optional stop. The chart ignored the optional waypoint in the game state. Before, none of the eight missions showed a beacon.
- Draw a teal diamond and optional name when space permits. Preserve the primary objective, zoom and edge arrow. All eight now pass on both scales, with 183 checked diamond projections, eight offscreen and sixteen visited suppressions. No overlap in the sampled label boxes.
- Run from `runtime-v48-r1/` with Node 24.24.0 on Linux using `node tests/campaign-beacons.mjs`. Verified on the R1 development branch. See the [commit log](FLYHY_CHANGELOG.md) for revision and release state.

## FLY-017 — Apply full-mode angular rates in aircraft axes
- P1 flight. In V48 with 60° bank and a pure pitch rate of 0.3 rad/s the one-step rotation error equalled the intended forward-axis change. The full solver had integrated body rates as Euler rates.
- Compose the post-moment body rotation at each substep. The worst basis-vector error in 1,200 seeded draws fell from 0.02703 to 1.95 × 10⁻¹⁵. 24 fixed-clock replays match per aircraft across eight render schedules. Flight, runway, warning and rollout suites passed. The ±85° pitch limit remains. See [validation](FLYHY_PHYSICS_VALIDATION.md).
- Run from `runtime-v48-r1/` with Node 24.24.0 on Linux using `node tests/body-attitude.mjs && node tests/bank-replay.mjs`. Verified on the R1 development branch. See the [commit log](FLYHY_CHANGELOG.md) for revision and release state.

## FLY-025 — Interpolate bank through the short arc
- P1 display. When a bank crosses 179° to −179°, the old linear interpolation displayed a level midpoint during inverted flight.
- Wrap the roll delta like heading. Worst angular error in 28 samples fell from 180° to 2.55 × 10⁻¹⁴°. Committed poses and linear position are preserved. This test observes pose values only.
- Run from `runtime-v48-r1/` with Node 24.24.0 on Linux using `node tests/roll-interpolation.mjs`. Verified on the R1 development branch. See the [commit log](FLYHY_CHANGELOG.md) for revision and release state.

## FLY-026 — Reject unsupported jet nose-wheel touchdowns
- P1 landing. Replaying jet arrivals with roughly 0.3–0.6 m of main gear clearance gave 32 false landings out of 36. The gate allowed a single nose-wheel contact.
- Project both mains and the nose wheel onto the graded surface. Either main suffices within 55 mm, a game allowance. The replay now rejects and identifies 36/36 nose-only impacts. It accepts 100 valid arrivals and rejects 20 unsafe ones. See the [contact assumptions](FLYHY_PHYSICS_VALIDATION.md).
- Run from `runtime-v48-r1/` with Node 24.24.0 on Linux using `node nose-first-test.mjs`. Verified on the R1 development branch. See the [commit log](FLYHY_CHANGELOG.md) for revision and release state.

## FLY-027 — Use projected contacts on graded runways in Accessible mode
- P1 landing. The old flat centre estimate overrode the jet's actual wheel heights on a slope. With 25–50 mm nose lead, four Svolvær arrivals crashed early and four Leknes arrivals settled high.
- Use projected contacts on the strip, preserving the off-runway fallback. All 16 gentle arrivals land once within 0.1 mm of their calculated resting height. The 156 contact cases and inherited approach, rollout, flight and runway checks pass.
- Run from `runtime-v48-r1/` with Node 24.24.0 on Linux using `node slope-contact-test.mjs`. Verified on the R1 development branch. See the [commit log](FLYHY_CHANGELOG.md) for revision and release state.

## FLY-028 — Place airport labels clear of runway and aircraft symbols
- P1 chart readability. Independent review found that ICAO text crossed the runway in 488 of 488 direct approaches. The label sat a fixed vertical distance from the centreline.
- Place labels beside the projected strip first. Test the available slots against the aircraft, target, north mark, scale and optional beacon. In 4,880 direct and offset fixtures across both scales, strip overlaps fell from 4,880 to zero and aircraft overlaps from 608 to zero. All other chart checks passed. Canvas text measurements are simulated.
- Run from `runtime-v48-r1/` with Node 24.24.0 on Linux using `node tests/chart-labels.mjs`. Verified on the R1 development branch. See the [commit log](FLYHY_CHANGELOG.md) for revision and release state.

## FLY-029 — Recover flight inputs from interrupted pointer capture
- P1 mobile. Cancel a press just before setPointerCapture or deliver its terminal event to the window. V48 recorded the pointer before capture and could leave an occupied stick or stale button. The regression caught an uncaught NotFoundError.
- Commit a press only after successful capture. A terminal event on another element now clears only the affected pointer. Five interrupted controls accept the next press, and release of any of four simultaneous touches preserves the others. Control and gamepad suites pass.
- Run from `runtime-v48-r1/` with Node 24.24.0 on Linux using `node tests/pointer-recovery.mjs`. Verified on the R1 development branch. See the [commit log](FLYHY_CHANGELOG.md) for revision and release state.

## FLY-031 — Resolve shared terrain and pavement assets in suffixed runtimes
- P0 staging regression. WebKitGTK loaded two terrain and two pavement maps from the wrong directory on R1 and got HTTP 404. Five renderer decisions only recognized unsuffixed runtime names. The version detection now accepts a numeric R suffix.
- All 30 URL combinations resolve against the intended root. Reconstructed and split checks pass, including the unmodified compressed asset digests. The only changes to the renderer are the five directory tests.
- Run from `runtime-v48-r1/` with Node 24.24.0 on Linux using `node tests/texture-locations.mjs && node tests/camera-split-check.mjs`. Verified on the R1 development branch. See the [commit log](FLYHY_CHANGELOG.md) for revision and release state.

## FLY-030 — Keep primary readouts visible in the pilot view
- P1 cockpit. Public V47 in Chromium and the pre-fix R1 in WebKitGTK hid every digital instrument in desktop Cockpit. The compatibility renderer had no native dials to fall back on.
- Removed two blanket hide rules and restored a four-row left panel with 18 px numerals for desktop. Intro and Photo still hide it. WebKitGTK compatibility flights at 800×600, 844×390, 1024×768 and 1280×720 showed all four numeric fields left of the centre region without overflow. Photo hide and return and the Cinema transition passed. Existing mobile controls preserved.
- Run from `runtime-v48-r1/` with Node 24.24.0 on Linux using `node tests/cockpit-panel.mjs`. Verified on the R1 development branch. See the [commit log](FLYHY_CHANGELOG.md) for revision and release state.

## FLY-018 — Cull terrain inside each sector against the current camera
- Large bounding spheres admitted entire coarse sectors on low-end hardware. Added padded per-tile boxes and one contiguous index span per sector on the main pass. The camera, mesh and material must match and the sector must be clean.
- 640 synthetic camera transforms and streaming masks retained all 5,585 potentially visible test triangles. Actual software WebGL2 excluded 35,840 base triangles on a coastal Chase frame and 21,632 in Cockpit. See the rendering log for limits.
- Check from `runtime-v48-r2` with `node tests/terrain-frustum.mjs`.

## FLY-032 — Reject distant terrain hidden by a continuous mountain ridge
- A sector inside the camera could still be hidden by a nearer ridge. Each frame the renderer now indexes the opaque grids actually in the scene. A tile can be dropped if its entire padded angular footprint crosses from above to below one unbroken foreground patch. Runway cutouts, narrow notches, masked tiles and dithered materials cannot act as blockers. Shadow and secondary cameras keep their original geometry.
- Tested all four directions, partial cover, overflight, gaps and fields. Of 1,473 candidate pairs built from the embedded Lofoten terrain, 19 met the test. All 684 sampled rays to those 19 boxes independently intersected the nearer surface. Frustum-only comparison is available with `?culling=frustum`, and the baseline with `?culling=off`.
- Check from `runtime-v48-r2` with `node tests/ridge-visibility.mjs && node tests/terrain-frustum.mjs`.

## FLY-033 — Cap 3D buffer cost and retain full-resolution instruments on low-memory systems
- Chrome can report deviceMemory of 4 GB or less. In Auto or Low that selects the constrained path, which can also be selected with `?budget=4gb`. The 3D canvas requests a single-sample context. The full scene, shadows, terrain data, weather, physics and native DOM instruments remain available. The 3D scene buffer has a 320,000 pixel ceiling, 180,000 on detected software. Sustained slow samples lower the ceiling and sustained healthy samples raise it. `?budget=native` opts out.
- 625 buffer configurations, capability failure, resize, slow/fast hysteresis, and manual high-quality overrides passed. The no-WebGL path goes straight to compatibility on a failed low-memory probe. No physical 4 GB Chrome frame rate is asserted.
- Check from `runtime-v48-r2` with `node tests/render-budget.mjs`.

## FLY-034 — Show current terrain savings and draw counts in flight
- Add `stats=1` to display scene buffer size, triangles, draws and the number trimmed by each visibility check. All counters come from the running renderer. No static demo figures. Turn the optional panel off by removing this parameter. It hides for Photo, menus and story cinematics.
- The percent is the share of candidate permanent terrain indices trimmed after the original sphere test. It measures geometry, not FPS. Hidden tiles between surviving draws may be batched and submitted. Stale frames never reuse old savings.
- Check from `runtime-v48-r2` with `node tests/render-meter.mjs`.

## FLY-019 — Start Story at the pilot eye and restore the Free Flight camera on exit
- The original Story launch entered Chase in WebKitGTK. Each Story launch now restores the pilot view, zoom and accessible control state. C cannot escape during Photo or gameplay. Cinematics still render from a separate state. Free Flight retains camera choice.
- Actual WebKitGTK compatibility run passed Start, keyboard, Photo, Pause, Leave and the three Free Flight cameras. Ten isolated launch paths passed for prop and jet, including failed, active, next-leg and next-day states.
- Check from `runtime-v48-r2` with `node tests/story-view.mjs`.

## FLY-011 — Remove the old campaign slogan from the intro
- The opening screen now goes from the Story action directly to the existing description and current day and mission. No progress or campaign content changed. The regression checks menu metadata, completion and Continue.
- Check from `runtime-v48-r2` with `node tests/story-copy.mjs`.

## FLY-035 — Clip the Canvas terrain before elevation and colour lookup
- R2 sampled 1,032 vertices at every bank angle. R3 computes a padded inverse viewport before sampling the visible columns, then rejects cells wholly above or below it. Two rows are reused. This preserves painter order, lakes, runway geometry, the safety grid and bank transitions. The meter now includes Canvas quads and skipped samples.
- Level coastal frame at 1280 × 720 reduced paired terrain and water lookups to 792. Matched R2/R3 Canvas output had zero differing channels in 35 coastal and 75 rolling measured frames, plus five warmups per pass. The geometry harness verified 68,308 omitted cells across 240 fixtures. Browser throughput and display composition need separate measurement.
- Check from `runtime-v48-r3` with `node tests/canvas-terrain.mjs`.

## FLY-036 — Cull streamed terrain strips and large gaps inside indexed batches
- R2 tested only permanent sectors and always rendered indices between the first and last visible tile. R3 also bounds each live grid by up to 16 row strips and four skirts. A changed position or index buffer falls back to native drawing until stable. The new bounds are cached per geometry and never rewrite its indices.
- At most six extra calls per frame can skip a large hidden interval, once per drawn sector or grid. Smaller gaps stay inside the batch. Attribute only indices actually removed to ridges and frustum planes. Grouped, off-camera, wireframe and substitute materials retain the normal renderer.
- The new 128-camera independent triangle oracle retained 144,832 triangles and proved 150,080 removed triangles outside the view. It exercised 29 splits, complete coverage, partial masks, changed geometry, skirts and ridge attribution. The existing 640-camera regression also passed.
- Check from `runtime-v48-r3` with `node tests/detail-frustum.mjs`.

## FLY-037 — Keep unchanged flight readouts and units in the DOM
- The flight HUD rebuilt value markup, destination spans and labels on every refresh, including level flight with identical readings. R3 updates changed text, titles and units in place. Story no longer constructs a Free Flight target before replacing it. Gauge and navigation sampling frequency is unchanged.
- A replay of both shipped HUD controllers checked 288 Free Flight states across all three aircraft options, air and ground phases, modes, route state and boundary warnings. The fake DOM counted 5,256 fewer repeated child writes on unchanged updates. This is an operation count, not an FPS estimate.
- Check from `runtime-v48-r3` with `node tests/hud-readouts.mjs`.
