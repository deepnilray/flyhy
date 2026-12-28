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
- State: reproduced; reviewer rejected initial narrow viewport overlap; refined final CSS independently passed 15 browser cases and 20,625 rectangular button hit samples; V40 integrated with V39 runtime unchanged, public verification pending. Keep separate from navigation readability. 
## FLY-005 — Valid final approach receives false terrain warnings
- Severity: P1, flight feedback. V37 valid short-final landings at both airports show PULL UP in approach despite valid touchdown.
- Baseline independent matrix: 2,036 incorrect warning frames in 24 valid touchdown cases. Isolated final candidate: 48 valid directional landings with zero false warnings, 60 unsafe approaches still warn/collide, 2 actual terrain edge clearances, 4 injected wing hazards, 144 existing regressions; independent reviewer PASS for final per-point refinement, pending serialized integration.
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
