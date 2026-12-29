# Dependency and asset licenses
- Current asset sources: [asset provenance](releases/ASSET_PROVENANCE.json), [aircraft sources](assets/aircraft/SOURCE_AND_LICENSE.txt), [scenery manifest](assets/scenery/SOURCE_MANIFEST.json), [Rocketbox](assets/characters/LICENSE-ROCKETBOX.md), [Tektur OFL](assets/fonts/Tektur-OFL.txt).
- Terrain: Kartverket NHM DTM, CC BY 4.0; [full-resolution source and attribution](releases/FULL_TERRAIN_PROVENANCE.md). OSM geography: [OSM provenance](data/OSM_PROVENANCE.md).
- FlightCraft license and notice in runtime licenses. PR #1 cited JSBSim/FlightGear and Aircraft Physics as reference, without importing upstream code; preserve any actual source notices.
- V38 loading artwork samples the verified terrain pack; no external assets or model, no third-party music. Cartographic visualization not new survey data.
- Browser test harness uses optional Playwright tooling only; no paid dependencies added to runtime.

- FLY-012 design references: [X-Plane Mobile official manual and controls](https://www.x-plane.com/manuals/mobile/), [Aerofly camera](https://www.aerofly.com/tutorials/camera-view-control/), [MSFS accessibility and flight interface](https://www.flightsimulator.com/accessibility-msfs-2024/); [OpenSky flight simulator MIT](https://github.com/omidrahimirad/opensky-flight-simulator), [webgl-games flight-sim MIT](https://github.com/webgl-games/flight-sim/blob/main/LICENSE), [W3C disclosure pattern](https://www.w3.org/WAI/ARIA/apg/patterns/disclosure/). Reference-only, no copied implementation or assets. FlightGear GPL restrictions checked, do not embed incompatible assets.
- Engine research: [Three.js MIT](https://github.com/mrdoob/three.js/blob/dev/LICENSE) already used in game; [CesiumJS Apache-2.0](https://github.com/CesiumGS/cesium) architecture reference (not drop-in); [JSBSim LGPL](https://github.com/JSBSim-Team/jsbsim) independent flight model reference, no browser production integration claimed. Evaluate tested modules before any upstream reuse.

## R1 and R2 engineering references
R2 reuses the existing MIT Three.js r183 maths, geometry and renderer modules. No additional game engine, external executable, art, music, aircraft model, network service or npm dependency is introduced. The JavaScript visibility code was written for Flyhy's actual sector packing. The other projects below were reviewed as references only. No code or models were imported from them.

|Source|Decision|
|---|---|
|[Three.js Frustum](https://github.com/mrdoob/three.js/blob/dev/src/math/Frustum.js)|Use the bundled Frustum, Matrix4 and Box3 for local-space tests.|
|[meshoptimizer](https://github.com/zeux/meshoptimizer) and [three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh)|Keep the existing per-tile bounds and contiguous index batches, avoiding a second triangle hierarchy.|
|[Masked Software Occlusion Culling](https://github.com/GameTechDev/MaskedOcclusionCulling) and [VoxelSpace](https://github.com/s-macke/VoxelSpace)|Use continuous elevation crossings to prove ridge cover. No native SIMD integration or new height map.|
|[Martini](https://github.com/mapbox/martini)|A terrain mesh alternative. The existing renderer's tile stitching and collision grid remain in use.|
|[stats.js](https://github.com/mrdoob/stats.js)|Measure renderer submission and FPS separately. Read the existing Three.js counters at HUD cadence.|
|[MapLibre GL JS](https://github.com/maplibre/maplibre-gl-js/tree/d462e83d76ed309a94467ee4e5dadb5b33ba4989/src/symbol)|Reference for separating chart symbols and labels. Use a small fixed set of candidate slots.|
|[JSBSim](https://github.com/JSBSim-Team/jsbsim/blob/33e9bbf573c124d13e52e52ffe8594cd392be1a0/src/models/FGPropagate.cpp) and [Godot interpolation](https://github.com/godotengine/godot-docs/blob/master/tutorials/physics/interpolation/physics_interpolation_introduction.rst)|Body rates and fixed-step visual interpolation. The physics and UI remain local.|
|[Gamepad specification](https://www.w3.org/TR/gamepad/), [pointer capture](https://developer.mozilla.org/en-US/docs/Web/API/Element/setPointerCapture) and [Object.hasOwn](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Object/hasOwn)|Browser control and persistence behavior.|
