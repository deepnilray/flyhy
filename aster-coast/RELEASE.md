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
