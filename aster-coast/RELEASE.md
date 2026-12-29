# Aster Coast browser game

Playable engine-rebuild release: [Aster Coast](./index.html). Complete editable source: [aster-coast-source](../aster-coast-source/README.md).

Changes include measured 1:1 terrain, first-person cockpit, accessible and full civilian flight controls, absolute throttle and larger mobile stick, atmospheric effects 1–5, and the actual solar/ambient-probe corrections. Original Flyhy main-root release and historical versions are preserved.

WebGL2 is required. Regression tests and headless mobile browser replays are recorded in source; physical device performance is not certified. The experimental JSBSim candidate is not selected or bundled until its full integration is qualified.

Asset licenses, source archives and data provenance are in the corresponding source and asset folders.

Low-mode first-person update: conservative terrain tile frustum culling, with a 4 MiB resident CPU/GPU scratch-index budget. Verified 2.06–13.86% fewer terrain triangles across three matched scenes, preserving visible terrain and all other passes. No overall device FPS guarantee.
