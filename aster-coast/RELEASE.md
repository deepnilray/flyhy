# Aster Coast browser game

Playable engine-rebuild release: [Aster Coast](./index.html). Complete editable source: [aster-coast-source](../aster-coast-source/README.md).

Changes include measured 1:1 terrain, first-person cockpit, accessible and full civilian flight controls, absolute throttle and larger mobile stick, atmospheric effects 1–5, and the actual solar/ambient-probe corrections. Original Flyhy main-root release and historical versions are preserved.

WebGL2 is required. Regression tests and headless mobile browser replays are recorded in source; physical device performance is not certified. Optional experimental JSBSim AC-07 is available only in Free Flight → Touring prop → Full physics; Standard remains the default. Native engine is lazy-loaded, with corresponding source and license notices.

Asset licenses, source archives and data provenance are in the corresponding source and asset folders.

Low-mode first-person update: conservative terrain tile frustum culling, with a 4 MiB resident CPU/GPU scratch-index budget. Verified 2.06–13.86% fewer terrain triangles across three matched scenes, preserving visible terrain and all other passes. No overall device FPS guarantee.

Restored original measured Lofoten loading artwork, route, Tektur typography and authentic loading/error indicators; no simulated delay.

Startup optimization: skip the hidden preliminary render (185 draw calls, 380,163 triangles removed in actual startup replay), preserve the first visible framebuffer byte-for-byte, and release 7.6 MiB redundant raw GLB memory while retaining verified asset digests and parsed models.

Automatic quality selection starts unknown devices at Medium, known low-resource/software devices at Low, promotes only after sustained measured cadence, and downgrades with hysteresis. No hardware signals leave the browser; explicit quality query parameters remain available.

Effect 8: baked local roof-edge vertex visibility reduces indirect illumination near existing overhangs; actual Helle before/after frames show local shade, no new draw objects or textures. See source verification.

Performance and cockpit consolidation:
- Selected aircraft only: prop cold-start GLB traffic drops from 7,976,504 to 1,286,680 bytes (83.9%). Other models load only when selected; obsolete requests and failures have tested recovery.
- Deduplicated exact geography payloads: cold JavaScript payload 18,110,750 to 14,024,574 bytes (22.6%), 16 identical strings, with unchanged terrain.
- Cached HUD/input work: zero recurring idle/paused mutations in deterministic regression; active HUD mutations 1,104 to 12. No change to flight stepping or audio.
- Active contrail strips use 124 instead of 1,272 triangles in a matched frame; framebuffer identical.
- Corrected passive material glow, mapped water/land bounce, moon below horizon and existing cloud optical paths, without new default draw objects. Optional DDGI skips unused volume diffusion and uploads.
- Larger separate analog pitch/bank, throttle and rudder; traditional pull-back pitch, Wide cockpit retained, optional clear view, gamepad response/deadzone. Verified actual simultaneous mobile controls. Additional quarter-resolution cloud prototype and terrain-depth occlusion are not included: further integration or performance evidence required.

Woodland revision: replaced solid polygon crowns with tapered branches, texture-cutout leaf sprays, and authored CC0 birch bark. Adapted the existing impostor bake to preserve foliage transparency. Same instancing and render budgets; matched Medium/Low scenes retained 61/67 draw calls and slightly fewer submitted triangles. No additional model download.

FreeWheel-inspired landscape pass: licensed CC0 scanned turf/moor and mineral relief materials, closer full-detail birch/spruce assets within the existing forest budget, fuller grass cutout silhouettes, sun-gated near-root grounding and Low/Medium forward 12-step cloud integration at quarter screen area. Actual matched WebGL2 ground, coastal approach, inside-cloud and above-cloud images passed with no script/shader errors. Existing main cloud draw objects retained; up to two half-resolution offscreen draws and 1.22 MB render targets in the tested view. Flight solver and authoritative terrain untouched. No physical-device FPS promise and no claim that this equals the reference game's final art.

Android compatibility and runway release blocker: the previous terrain shader had 19 active fragment sampler units, exceeding WebGL2's guaranteed 16. New portable variant has 14 in actual linked mobile High shader; ordinary frustum culling is retained, experimental index swapping is opt-in, and a tested emergency vertex-colour terrain shader keeps the measured world visible after a rejected terrain shader. Full solver Day 1 Helle→Leknes takeoff-to-landing delivery passed. Revised first-person pilot eye exposes runway ahead at actual 73kt ground-roll pose; brake moved beside rudder. Genuine terrain caution retained with non-spamming brief-warning audio cadence and actionable climb prompt. Verified on Android-layout software browser with a 16-sampler advertised cap; physical phone performance remains unmeasured.
