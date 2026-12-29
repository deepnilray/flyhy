# Flight engineering handover
The front page remains V47. [R1](https://deepnilray.github.io/flyhy/aster-v48-r1.html) and [R2 with the live monitor](https://deepnilray.github.io/flyhy/aster-v48-r2.html?stats=1&budget=4gb&quality=low&departure=coast&weather=clear&light=day&route=free&aircraft=jet) have independent Pages entries. Select Free Flight. The Quick Start Story view is cockpit only. Free Flight retains all camera modes.

Use branch `engineering/flight-reliability-r1`, [PR 14](https://github.com/deepnilray/flyhy/pull/14) based on `engine/rebuild`. See [change history](FLYHY_CHANGELOG.md) for individual fixes, [issue register](FLYHY_KNOWN_ISSUES.md) for reproduction and remaining risks, and [performance results](FLYHY_PERFORMANCE_RESULTS.md) for measurements. Never use versioned distribution files to replace the homepage implicitly.

## Verified through R2
R1 live 8ac168d9. R2 live 3b5a6659, source 6c12b09d. GitHub Pages deployment succeeded. The public R2 game started a coastal flight in Chrome, advanced, switched to cockpit and paused. Chrome offered no WebGL2 in that session. The full WebGL2 test ran in local WebKitGTK on software graphics with the pilot elevation data. The optional high-resolution pack was unavailable in the partial mirror. All 34 checks passed in the development checkout with `node runtime-v48-r2/tests/verify.mjs`.

## R3 release
[Play with counters](https://deepnilray.github.io/flyhy/aster-v48-r3.html?budget=4gb&stats=1&departure=coast&quality=low&weather=clear&light=day&route=free&aircraft=jet) by selecting Free Flight. Public commit 555e9702, source b128fd37. [Pages deployment](https://github.com/deepnilray/flyhy/actions/runs/52450103891) succeeded on a0f9a73c with the identical R3 entry and runtime. The PR targets the engine development line. The public homepage and independent Aster Coast project are unchanged by the R3 publish.

Use `node runtime-v48-r3/tests/verify.mjs` from the full development checkout. 36 checks passed together and the newly added HUD differential replay passed separately. The runner now includes all 37. For the 2D fallback request `compat=1`. Select `culling=frustum` to isolate the 3D frustum pass, or `culling=off` for normal engine visibility. Public Chrome passed launch, instrument, camera, bank, route update and pause checks, with a low 1 FPS result. See the performance and rendering logs.

## Next work
1. Profile browser paint and presentation on a physical 4 GB machine with no discrete GPU. Compare frame intervals with simulation and Canvas execution, resident RAM and chart activity. Keep safety and visual quality in the comparison. Verify full campaign completion and the public fine terrain on a WebGL2 browser.
2. Check full terrain and occlusion on ridges, low passes, airport approaches and near-vertical attitudes. Evaluate smaller batches against increased draw calls. Obtain frame-time percentiles, process memory and sustained thermals on physical hardware.
3. Calibrate aircraft data (FLY-016), verify the complete campaign on-device, follow up on character rig provenance (FLY-006) and source reconstruction (FLY-008). See the roadmap. No claim of complete simulator fidelity or physical device certification.
