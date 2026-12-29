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

## R3 detailed grids and Canvas
- Independently verified that all 150,080 triangles removed across 128 test camera poses were outside a camera plane. Retained 144,832 triangles. The 29 split cases skip interior intervals and keep the original indices. Changed attributes, partial draw ranges, skirts and attribution to ridges are covered. The 640-camera sector tests also run unchanged.
- At most one gap is skipped per batch, with six extra calls allowed across the frame. Each gap must save at least 512 triangles on detected software and 1,024 elsewhere. The conservative path draws the original geometry during changes. Narrower gaps may still draw hidden triangles.
- Canvas uses 24 depth rows. Inverse-rotate the screen about the horizon and expand by three backing pixels. Skip columns outside the interval before computing heights. For each remaining face, discard only if all four vertices lie above or below the padded view. The 240-case separating-axis test confirmed 68,308 removed cells, 155,283 retained. The legacy Canvas projection has no depth buffer and its terrain counter measures skipped samples. WebGL has the mountain occlusion pass.

### R3 local WebGL2 samples
At 2.0 seconds the game submitted 159,936 of 211,136 terrain triangles in Chase. It skipped 12,736 triangles behind ridges and 38,464 outside the view, including 2,240 skipped from the detailed grids. Two complete calls were avoided and two added for interior gaps. The monitor refreshes periodically, so captures and program samples may represent adjacent frames.

At 3.5 seconds the Cockpit pass submitted 238,016 of 283,072 terrain triangles. The counters showed 27,904 outside the camera, 17,152 behind ridges, one complete call avoided and four added for gaps. The full scene included 365,996 triangles and 224 calls. Both samples retained 954 known land tiles with none missing.
