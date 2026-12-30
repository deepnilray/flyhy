# Three independent comparable browser-process RAM pairs — final medians
Three fresh Chromium instances per build, AB/BA/AB order; exact d3 published baseline and current local 6a61 source-closure build (fingerprinted in parent audit). Same 844x390 mobile SwiftShader, navigator 4GB/16 texture slots, native AC-07 JSBSim selected. Actual native flight click and pause before simulation tick0; no errors. Every CDP SystemInfo process smaps_rollup readable.
| Metric | Baseline median | Candidate median | Difference |
| --- | ---: | ---: | ---: |
| Menu total browser PSS after GC | 977.095 MiB | 905.429 MiB | -71.666 MiB (-7.33%) |
| Flight-ready total browser PSS after GC | 1079.945 MiB | 1005.277 MiB | -74.668 MiB (-6.91%) |
| Menu private after GC | 897.297 MiB | 827.102 MiB | -70.195 MiB |
| Flight private after GC | 993.824 MiB | 919.129 MiB | -74.695 MiB |
| Menu PSS before GC (transient, noisy) | 1667.194 MiB | 1647.899 MiB | -19.295 MiB (not stable) |
| Flight PSS before its GC (menu already GC'd) | 1087.555 MiB | 1009.934 MiB | -77.621 MiB |
| Menu used JS heap after GC | 80.336 MiB | 74.094 MiB | -6.242 MiB |
| Flight used JS heap after GC | 81.539 MiB | 75.323 MiB | -6.215 MiB |
| Menu backing storage after GC | 416.796 MiB | 325.424 MiB | -91.372 MiB (-21.92%) |
| Flight backing storage after GC | 417.419 MiB | 326.068 MiB | -91.351 MiB (-21.88%) |
| Native cold ready | 12249.978 ms | 11015.201 ms | -10.08% |
| Actual Start-to-native-ready | 292.557 ms | 405.102 ms | +112.55ms |
| Cold native resource bodies | 27030693 B | 26802285 B | -228408 B |
| Requests | 37 | 37 | unchanged |
Ranges: menu after-GC PSS baseline967.82–1015.91 vs candidate899.67–930.35 MiB; flight baseline1069.17–1105.31 vs candidate978.77–1012.62 MiB. Baseline cold times12881.86/12249.98/12089.41ms; candidate11015.20/12045.56/10871.58ms, faster every pair. Click-to-ready candidate slower in first two and essentially equal third. No claim active rendered FPS. PSS apportions shared memory; private footprint excludes shared pages. Both include browser/renderer/software GPU/utility processes from exact fresh instance only. Heap is already included in process footprint, so do not sum. This is not the user's actual physical PC/GPU/VRAM total. Forced-GC retained size is comparable and stable; transient cold-menu pre-GC peaks are timing-dependent and variable. User-facing real device memory requires measurement on their own hardware. Raw per-process reports for all trials retained separately.
