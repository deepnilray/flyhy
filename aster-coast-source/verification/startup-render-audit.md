# Independent rendering audit: hidden startup presentation + GLB retention
Base `a538d57` (current recovered Aster Coast source with effects 1–5, control changes, forward-cull). No changes to main, remote, terrain/simulation, scenery visibility, camera or material fidelity.

## 1. Hidden startup presentation
The constructor previously drew a full scene before authoritative coast and aerial photo shaders had been installed; the adapter immediately drew again. The first frame is covered by the startup loading overlay. The narrow patch retains constructor CPU camera/terrain/effect updates and all existing offscreen logic, but defers its main renderer submission *only* when called by the authoritative adapter. Other callers keep the original constructor default. The subsequent presentation after coast installation is unchanged. No extra shader settings, resolution changes or draw culling.

Measured on actual game WebGL2/SwiftShader in Chromium 143, 568×320 touch viewport (408×230 real framebuffer), Coast prop, first-person, unchanged fixed initial state and seed. One QA build selects original or optimized via test-only query and instruments GL calls. Production patch has no QA query or hook. Exact `baseline.png` and `skip.png` match all 93,840 framebuffer pixels, max absolute channel difference 0; decoded pixel-array SHA256 identical `4e7a6a4ff3b5a56ba61a0c54e4e4f0f6a60da2db821462a46abe74f1eca67c01` (signed widened numeric array). Camera coordinates exact. No page or GL compile errors reported.

| Actual startup metric | Baseline | Deferred presentation |
|---|---:|---:|
| Constructor+authoritative GL draws | 385 | 200 |
| Constructor+authoritative submitted triangles | 760,506 | 380,343 |
| Three shader programs | 27 | 25 |
| GL shader compile calls | 54 | 50 |
| First authoritative scene draw calls | 185 | 185 |
| First authoritative scene triangles | 380,163 | 380,163 |
| First authoritative Three textures | 71 | 71 |
| Cumulative GL texture storage request estimate | 54,654,783 bytes | 54,654,783 bytes |

47–50% less *startup submission*, not a claim of same improvement to steady-state FPS. Timing is affected by parallel software rendering and driver shader stalls, so no wall-clock gain claim. Texture upload total identical after first visible frame. Exact patch: `python redundant-render-qa/apply.py <clean-source-root>`.

## 2. Remove raw GLB CPU buffer retention
The actual `AssetRegistry.sources` cache stored `{gltf,buffer:b}` through a resolved promise after parsing. The vendor binary glTF parser slices the binary body, so the full original raw file is redundant. Instead cache a single verified SHA256 string and parsed glTF. Preserve same source dedupe and per-alias digest rejection, including no-digest sources.

Actual browser loaded all 8 real GLB source files (8 parses). Before: 7,976,504 original bytes retained through cached promise, all 8 WeakRefs remained alive after QA-only forced GC. After: 0 original retained bytes; all 8 WeakRefs reclaimed. Mesh/vertex/index digests, geometry counts, texture counts exact equal before/after. Added alias shares existing parse; deliberately mismatched alias digest rejected in both. Zero page errors. 7.6MiB CPU source memory saved, not GPU VRAM or texture compression. Separate patch: `python redundant-render-qa/asset-retention/apply.py <clean-source-root>`.

Evidence `results.json`, `qa.log`, screenshots, and asset-retention `results.json` + `log.txt`. QA harnesses are not production code. No physical low-memory Android/Windows FPS benchmark from software renderer.
