# 500 MiB whole-browser active target — measured gap and exact-source review
Actual prior matched 3-pair independent AB/BA/AB (released d3→6a61), 844×390 emulated 4GB SwiftShader, post-GC, native AC07, all CDP processes PSS readable. Source evidence commit c93f3e3399746a941fb22a3452302992396bb305, verification/independent-unified-gate/ram.
| PSS component (MiB median of three independent process values) | menu | native flight ready |
|---|---:|---:|
| browser | 47.388 | 46.600 |
| renderer | 577.863 | 591.854 |
| software GPU | 255.343 | 325.188 |
| network | 25.682 | 24.129 |
| audio service | absent | 16.951 |
| whole-browser PSS median | 905.429 | 1005.277 |
| CDP retained JS heap (included in above, not extra) | 74.094 | 75.323 |
| CDP backing storage (included in above, not extra) | 325.424 | 326.068 |
Medians of components are not mathematically identical to the median of per-trial summed values. Approximate active non-renderer component median sum 412.867 MiB leaves only 87.133 MiB at an unchanged-services 500 MiB cap; active JS retained heap alone 75.323 MiB. This is a conditional measured budget, not an immutable lower bound or a physical-GPU/device measurement. SwiftShader is CPU Vulkan (google/swiftshader official repo); its driver buffers, compiled shader/JIT and other CPU resident memory cannot equate to dedicated VRAM. Thus target needs ~505 MiB whole-browser measured reduction in this old software configuration, including both GPU and renderer allocations. File gzip/WebP size reduction does not prove resident RAM reduction. No measured blank baseline yet; separate QA harness added. Do not run profiling while other reviewers measure frame performance.

Current exact candidates:
- Coarse attrs aaa860fdac769624f37ae50e2c0a6ba7c6fb6432 + index ranges 05e3c12f83d47555f89def390038f9c6d1843837. Independently inspected local actual report 8dd924e9: 27,431,460→13,715,730B backing at desktop Helle, WebGL ELEMENT_ARRAY_BUFFER subData 423168→187392B & calls16→11, no errors, camera/tris/calls/textures/geometry identical. Candidate ON before/after PNG SHA256 exact 20ed0a5aff085a87d8521d11a6e60d5678548dbb95cb5502f338463fbe703352, matches true independent actual b11 baseline report cbba5f23. QA OFF each stable but SHA537cd9a74f8f5940035db53cbb091433bad97391ede4b8823dedfce83796b5af differs 7334/477078 pixels, reason unresolved; report only true baseline parity, not OFF-vs-ON exact parity. Code preserves copied attr typed-array bytes and detaches stitch/morph writes; index compaction retains pending ranges and modifies only relocated bounds. 
- Parallel startup 636fad3eb10855bef4b6ec6d94382a64244f562c and native lifecycle predecessor0ddc9b2394e2302e553e53e7e7e814c9b9cb7967. Independent local SHA256 of all 7 edited source files matched committed closure. Ran actual node tests/renderer-inputs.mjs (five concurrent start/strict readiness/failure permutations) and tests/preview-native-release.mjs (10 actual native exact preview instrument/pose spawn fixtures, 20 owners created/disposed, 0 live; real session pause/resume retains owner, stop and fatal cleanup release; restart works). Source audit: no top-level OSM use, late allSettled successful input cleanup, optional texture scan semantics retained. Existing WebGLView partially allocated constructor failure cleanup remains an existing risk, not newly claimed fixed. Must actual browser cold/visual/retained PSS; durable startup-ab.cjs from 92e8f8ef remains active QA plan.
- Lossless exact priority next: actual CPU backing trace and memory-infra effective allocation attribution; never add allocated raw size or PSS twice. Compare blank and tiny WebGL2 control in independent fresh browsers, active same pose and render workload. Exact streamed CPU/GPU terrain geometry/texture residency bounded under camera predictiveness, retaining full collision DEM; complete region safety/no late holes, no pop, abrupt camera/teleport and shadow/mirror parity. Preserve prior visible output and texture dimensions. Existing Low active fine geometry cache 4 MiB; simply shrinking it cannot solve this gap and can cause stutter. Existing aircraft loader already lazily constructs jet/Concorde, so don't claim that as a new menu saving. Existing cinematics freeze actual render callbacks and audio unlock deferred; unloading whole renderer mid-film may induce expensive reload/recompile and is not an automatic improvement. Investigate static geometry reclaim only where no CPU sample/morph/raycast or context restoration consumers, retain exact reconstructible asset, no quality reduction. GPU texture compression is often lossy; exact lossless WebP/meshopt reduces transport but uploaded texture decoded memory may remain unchanged. 
Primary references:
https://github.com/google/swiftshader
https://chromium.googlesource.com/chromium/src/+/HEAD/docs/memory-infra/README.md
https://chromedevtools.github.io/devtools-protocol/tot/Tracing/
https://threejs.org/manual/pages/how-to-dispose-of-objects.html
https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html
https://hhoppe.com/proj/geomclipmap/
No release from this QA branch. No new physical Android FPS or 500 MiB achieved claim.
