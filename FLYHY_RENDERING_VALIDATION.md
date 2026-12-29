# Rendering/geography validation
See [terrain provenance](releases/FULL_TERRAIN_PROVENANCE.md), [rendering standard](RENDERING_STANDARD.md). V35 shader fix: WebGL2 min16 fragment samplers, terrain4, max linked9. V37–V43 actual public WebGL2 retains 954 surveyed land tiles across fresh starts. V32 measured ridge and road collision alignment repairs preserved. Physical-phone rendering and performance remain unmeasured.
V43 actual screen composition validated against official X-Plane/Aerofly/MSFS references; clear routine center rectangle; camera aircraft framing remains separate FLY-013. V44 bounded renderer Low floor improves actual matched runway edge and terrain fidelity; Auto unchanged to maintain performance guard.
Future: matched camera screenshots across airports/shoreline/weather, camera and depth tests, true measured runway/survey scale, PBR materials, grounded structures, source license and original scene/cast safety. No copyrighted show music or external game assets copied.

## R2 frustum results
The main WebGL pass now applies a per-tile bounding-box test after Three.js tests the sector sphere. The original terrain and collision arrays, masks, draw ranges and offscreen passes stay intact. Rerun with `?culling=off` for the original traversal. Check `asterFlightStatus().terrainDraw` in the browser for counts.

WebKitGTK software WebGL2, Low, 1280×720 coastal jet, clear daytime air start, embedded pilot DEM. Camera samples taken at different simulation times. These counts measure permanent terrain submitted in one pass, excluding active detailed tiles. They do not measure frame time.

|View|Candidates|Rejected|Submitted|Complete calls saved|
|---|---:|---:|---:|---:|
|Chase|206528|35840|170688|1|
|Cockpit|278272|21632|256640|2|
|Cinema|114688|18816|95872|0|

All 954 known land tiles remained registered. No missing known tiles. Software rendering was still slow. The optional full-resolution pack was unavailable in the local mirror. The versioned live release loads the original pack.

## R2 combined visibility
Ridge rejection uses only live, stitched terrain. The entire padded tile projection must be covered by a continuous nearer occluder. Uncertain and partial coverage remains visible. A single contiguous index range per sector can still include interior hidden tiles. The terrain used for flight safety is independent of drawing. This pass does not cull every landmark, tree, building or cloud.

- 640 camera transforms checked, 5,585 potentially visible triangles retained. A separate ridge oracle traced all 684 rays to 19 rejected boxes, including pass, crest and gap checks. See `tests/terrain-frustum.mjs` and `tests/ridge-visibility.mjs`.
- Local CPU WebGL2 low coastal sample. 42,944 of 211,328 terrain triangles removed including 2,304 behind mountains. A separate 4 GB budget run showed 42,368 of 211,328 removed, including 2,688 behind ridges, three draw calls avoided. Cockpit sample showed 25,856 of 278,464 removed, including 4,224 behind ridges. Camera positions vary between frames.
- Actual R2 public flight verified in Chrome on the Canvas compatibility renderer. Full WebGL2 and physical hardware are separate validation items.
