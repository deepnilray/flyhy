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
- State: confirmed discrepancy; plan carefully after dependability fixes.
## FLY-008 — Canonical editable source incomplete
- Severity: P2, architecture. Current distributed bundle and compatibility module are tracked; no unbundled current build manifest found. Risk of regression on regeneration.
- State: confirmed source-control gap; preserve existing versions and reconstruct a reproducible build in a separate issue.

## FLY-009 — Exact route destination hidden by fixed minimum map extent
- Severity P1, navigation. Route chart always retained 6km physical span, obscuring short legs; generic CHECK marker and rounded scale insufficient. User explicitly reported inability to locate destination.
- Fix: route auto-fit to current leg (720m floor, airport/runway-aware), separate fixed 6km LOCAL chart, exact named target label and scale indicator, honest off-chart arrow, target ring when ownship overlaps. Distance uses existing simulation coordinates, not a claim of 1:1 geographic scale.
- Independent tests: 160 route + 152 local source-coordinate fixtures, 38 proper off-chart directions, 76 closer-leg improved separations, exact target projection; four real WebGL mobile free-flight sizes and 5,200 control hit samples. Actual campaign target route/local/restore verified in compatibility 2D; cloud WebGL campaign page crashed, do not claim 3D story validation. Integrated source preserves V39 save region byte-for-byte, CLI passed. VERIFIED LIVE V41, [PR #7](https://github.com/deepnilray/flyhy/pull/7) merge `15a302925ebbf924719a844088cda49831dd5c6f`; integrated eight campaign saves and actual compatibility campaign route toggles passed. Public airborne WebGL2 954 tiles, exact named Svinøya target; 1.8km auto-fit, 6km LOCAL, restored 1.3km auto-fit as flight progressed; 275/275 tested visible control points.
## FLY-010 — Unintended re-liftoff after accepted touchdown
- Severity P1, flight. Accepted landing incorrectly reverted to takeoff with retained approach commands. Final candidate preserves landed phase and only re-arms ground takeoff following intentional control changes; original lift/rotation criteria preserved. Independently rejected fixed throttle gate, revised intent-based solution PASS 88 new cases and older 144 + FLY-005 + controls/map/runway suites. Pending separate serial integration after FLY-005.
## FLY-011 — Premature campaign tagline on intro
- User requested removing old “One pilot. Seven days.” copy. Do not change progression or story until approved. Separate text-only change.

## FLY-012 — Flight view obscured by routine HUD
- P1 usability. User rejected V40/V41 screenshot: center gear/flap/trim strip, free-flight toast and instrument stack obstruct actual aircraft/horizon, despite all controls passing hit tests.
- Require clear central flight rectangle x30–70%, y24–70%, no obstructive routine overlay, readable edge-based instruments and controls in both simulation modes, accessible settings, camera, map, gear/flaps/trim. Actual WebGL baseline and after in 667×320, 667×375, 844×390 and independent review. Benchmark actual official X-Plane and Aerofly cockpit/chase screenshots and Infinite Flight tutorial; do not copy assets. V43 compact configuration edge docks, no centered startup toast, lower HUD and short labels. Independent PASS final narrow ground + actual multi-viewport WebGL composition and controls; pending public integration.

## FLY-013 — Chase camera frames aircraft too small and low
- P1 experience. Actual model bounds projection at 844×390 prop ~33% width, jet ~30%, Concorde ~14%; lower edge overlaps HUD. Independent camera candidate under test; require center-based framing, aspect-aware full-model bounds, zoom, cockpit cycle and terrain safety. MSFS SDK/Three.js camera references.
## FLY-014 — Stacked Low rendering scale unnecessarily reduces mobile image clarity
- P1 render. Actual 844×390 CSS, 337×156 drawing buffer (40% DPR, 16% area) on software Low due .8 × .5. Isolated Low-only bounded floor candidate gives 506×234, actual paired WebGL2 visual proof and 1728 numerical combinations pass; preserve Auto emergency behavior. Independent review underway; no physical FPS claim.
