# Independent exact combined startup and memory AB/BA/AB
Baseline exact published b11aabf4cacbc412eb64446fdf41596446a1219c, compiled index-BqCO0NKZ.js SHA90b850fc318a8aba3f2d2a2b9c42a2ca30fe26f2a0accae2d5a0eb3e2a78af44. Candidate exact source f76ba3b, compiled immutable 1f357da1346a8e824a9ddadf4e01b6000fd53822, index-DXKDxftq.js SHAcd49fb51bf2cdcf05535572374d94cc5fc6862ada14027341b96596013a17160. All hashes independently verified. Fresh Chromium156.0.8078.159 SwiftShader, mobile viewport844×390, navigator4GB, MAX_TEXTURE_IMAGE_UNITS capped16, same actual story route and native AC07. Local no-store server. Three fresh process pairs AB/BA/AB, all six actual tests pass with no page or network errors apart from allowed video abort (none in reports). All six menu screenshots exactly same SHA256 276632cb804d920c1402bcefcdd2b7ca8edd08c368590a7f8d60ffa2eb0d97e9; pair0 raw PNGs retained. Actual native approved video all unmuted readyState4; presentation tick/frame/callback count stable; skip to briefing, actual choice, flight, pause, UI menu return. Candidate native owners menu/film0, flight1, return0 in all three; baseline counters unavailable. Flight snapshots taken at ticks baseline14,15,13 vs candidate14,14,14 (pause after actual UI, not injected state).
| Median metric | b11 | candidate | delta |
|---|---:|---:|---:|
| Cold ready ms | 12679.9 | 11263.6 | −1416.3ms (−11.17%) |
| Click last briefing→actual native running ms | 475.5 | 471.4 | −4.1ms |
| Menu whole PSS MiB | 901.574 | 889.495 | −12.079 |
| Film whole PSS MiB | 963.264 | 950.564 | −12.700 |
| Paused native flight whole PSS MiB | 1033.435 | 1022.502 | −10.933 |
| UI menu return whole PSS MiB | 1033.860 | 1021.109 | −12.751 |
| Menu retained backing MiB | 323.846 | 310.770 | −13.076 |
| Flight retained backing MiB | 324.541 | 311.530 | −13.011 |
| Menu JS heap MiB | 74.322 | 74.247 | −0.075 |
| Flight JS heap MiB | 76.408 | 77.239 | +0.831 |
| Resource encoded bodies | 26,819,169 B | 26,823,702 B | +4533 B (37 each) |
Raw PSS ranges menu b11 876.806–905.181, cand861.167–889.830; flight b11 1012.991–1038.538, cand994.054–1022.908. Pair2 reversed PSS direction (noise overlaps), so no guarantee per-run PSS decrease; deterministic backing saving, and median cold improvement. Candidate cold11.499/11.264/10.996s vs baseline13.752/11.205/12.680s (2/3 faster). This is whole isolated browser PSS after forced GC (shared pages prorated; includes software GPU+network+audio+renderer etc); not physical phone memory, FPS, VRAM, or 500 MiB achieved. No deploy. Raw report files including resources/long tasks/process rows; third pair raw files retain inner run0 index because separate invocation to avoid overwriting first.
