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
