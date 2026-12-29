# Aster Coast — conservative forward terrain culling

Exact staged baseline `47baf5ea97716f8d4daac91fc3f18379a61b000b`. No live checkout modified, no deployment. `python apply.py <checkout>` adds `source-v19/forward-terrain-cull.js`, hooks only `source-v19/finishing.js` direct Low first-person main pass and installs `tests/forward-terrain-cull.mjs`. Debug query `forwardCull=off` disables the candidate.

## What is already true, and what changed
- Actual renderer already hides the exterior aircraft in cockpit view. It already frustum culls Three terrain meshes, and uses GPU query visibility hints only to defer distant refinement at Ultra. It does not discard terrain behind mountains. No duplicate exterior GPU work to remove in cockpit, and no unsafe claim of mountain occlusion.
- The coarse measured DEM merges up to 3×3 terrain chunks per render sector. Three's enclosing sphere admits entire sectors even when many individual tiles lie completely outside the camera frustum. In Low direct cockpit rendering only, cache immutable per-tile world AABBs, test exact frustum with a conservative 0.5m pad, and substitute a compact temporary index containing only visible tiles. If every tile is outside, omit the sector. The existing full terrain underlay, masks, LOD, collision, on-ground and rapid-turn safety remain unchanged.
- Original geometry index, draw range and visibility are restored even if rendering throws. No change to shader, fog, color, local terrain detail, camera, textures, photo/high/medium rendering or offscreen passes. Shadow-casting meshes skipped. Reflections/GI are prepared before direct main render; only Low direct main pass receives cull. Cached compact indices are lazy per sector; warm fixed poses perform no index uploads.
- Node Three.js synthetic contract covers exact tile rejection, cache reuse, draw-range/index restoration even on exceptions, shadow preservation and rear-facing turn. Actual A/B QA hook is **only** in stage, never part of deploy patch; it captures the real WebGL framebuffer after a frozen identical camera and render, toggling only culling, and compares each color channel.

## Verified Coast camera
- Actual Low WebGL2: 84→83 scene draws, 228,867→218,179 triangles (−10,688, −4.67%), 22 rejected tiles; one entire sector culled. Exterior remained hidden.
- 844×390 viewport, native Low drawing buffer 607×280. The final cached candidate's A/B has only 15 changed color channels, maximum 2/255 code values, mean 0.000025 code values (imperceptible, not bit-identical). No scene pixels deliberately changed.
- Warm culling CPU 0–0.2ms; three cloud software-render direct render timings (ms) off 11.1/5.6/3.7 and on 17.7/5.4/2.6. Median 5.6→5.4ms; too noisy and narrow to claim real-device FPS improvement. This is not whole-game frame rate or physical 4GB laptop performance. Triangles/draw counts are authoritative.
- `coast-results.json` and `coast-before.png`/`coast-after.png` contain the actual final candidate evidence. Additional camera tests pending.

## Final additional camera QA
- Mountain-facing: 511,570→500,882 triangles (−2.09%); 191 unchanged calls; **bit-identical** framebuffer. 18 tiles rejected. Median cloud direct render 8.9→9.2ms.
- Leknes: 241,001→207,593 triangles (−13.86%); 107 unchanged calls; only 11 color channels differ by 1/255. 39 tiles rejected. Median cloud direct render 6.3→5.2ms.
- All three actual matched WebGL2 captures have no visible geometry loss; zero page errors; all exterior groups hidden. `all-results.json` holds numerical results. `mountain-before.png`/`mountain-after.png` and `leknes-before.png`/`leknes-after.png` are real matched framebuffer captures.
- Overall 54,784 unused terrain triangles removed over three sampled frames (unweighted total 5.58%). Frame timing is noisy and not a universal improvement; recommend conservative low-profile optimization and repeat on physical 4GB laptop before claiming FPS. This is frustum culling, not true mountain-depth occlusion.

## Final memory-budget revision (supersedes unbudgeted measurements)

Actual permanent DEM index arrays total **3,645,696 bytes CPU**. Allocating one full scratch index for every sector and matching WebGL payload would be **7,291,392 bytes / 6.95 MiB combined**. The final patch caps cumulative scratch CPU allocation plus equal reserved GPU index payload at **4,194,304 bytes (4 MiB)** for entire renderer lifetime, counting all buffers allocated, never assuming WeakMap collection or driver release. This is an index-payload cap, not a cap on browser/GL driver overhead or all renderer RAM. Whole outside sectors still omit without allocation. Partially visible sectors whose required allocation would exceed cap render their original full geometry, with truthful fallback counters. Existing indices retain versioned `bufferSubData` updates, not reallocations. Zero and exhausted budgets passed actual Three geometry contracts with original index/draw-range restoration and no missing geometry. Cached world AABBs remain fixed per measured static tile.

Actual final budgeted WebGL2 same-camera rerun on three Low viewpoints, all zero page errors:

| Camera | Before→after triangles | CPU+reserved GPU allocated cumulatively | Changed RGBA channels / maximum delta | Cloud direct median ms |
|---|---:|---:|---:|---:|
| Coast | 230,979→220,291 (-4.63%) | 1,184,256 B / 18 buffers | 14 / 2 | 5.8→4.8 |
| Mountain | 518,770→508,082 (-2.06%) | 1,316,352 B / 22 buffers | 0 / 0 | 10.5→4.9 |
| Leknes | 241,001→207,593 (-13.86%) | 1,803,264 B / 31 buffers | 11 / 1 | 8.8→3.5 |

Same -54,784 culled triangles as previous test; minor different unculled triangle totals reflect independently initialized streaming. Stable off/on within each camera. No budget fallback in these three sampled camera transitions; exhaustion handled in dedicated geometry contract. No claim of real-device FPS; clouds/software renderer timing is noisy. Final `all-results.json` and PNGs supersede initial run; `pre-budget-results.json` retains previous evidence. Optional `MOUNTAIN_OCCLUSION_RESEARCH.md` is investigation only.
