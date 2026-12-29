# Integrated measured terrain / coast rendering contract

This patch targets the isolated source-owned Flyhy/Aster Coast engine rebuild. It does not replace the DEM terrain mesh, invent elevations, modify the editable flight solver, alter aircraft/cockpit assets or publish a release.

## Installation
- Copy `coastal-render-contract.js` to `src/data/`.
- Copy `renderer-v19.js` to `src/adapters/` (or apply its import, asynchronous preparation, contract installation, renderer height/info/disposal changes if that adapter has diverged).
- Copy `assets/coast-global-guarded.gz`, `assets/coast-local-5m.gz`, and `assets/leknes-sentinel2-10m.jpg` to `src/data/coast-assets/`. No duplicate WebGL library is required.
- Keep `assets/render-safe-mask-provenance.json` and the original source metadata for attribution.
- Run npm build and actual WebGL regression in the integrated core.

## What changes
- The actual editable V19 PBR terrain/merged adaptive DEM, exact N50 coast positive overlay and atmospheric water material now use one shared signed confidence mask. Verified sea fragments reject accidental positive terrain interpolation. Confident rendered dry land rejects the sea surface. Unknown/mixed areas retain depth-based prior behavior (not inferred sea).
- Flight collision surface is clamped to the rendered water level only in verified marine cells with nonpositive actual source terrain, while known roof obstacles remain conservative. It never erases measured positive ground.
- Source coverage guard preserves unknown where a dry cell crosses a missing permanent terrain tile. This prevents an uncovered dry mask from exposing a sky hole; positive real shoreline overlays remain ordinary geometry. Same geographic source, no fabricated elevation.
- Existing real coast-distance textures are packed into protected rectangles of a single R8 atlas, and signed mask codes are stored two nibbles per byte. One texture lookup uses integer-exact texel centers for confidence; old distance uses GPU hardware bilinear interpolation within each rectangle, clamped at edges. No shader sampler count expansion on the terrain. The native photo crop is 24×24 km at 10 m, tiering 800² / 1200² / 2400² for Low / Medium / High, blended into real existing regional/eastern photography. PBR, terrain/LOD, source horizons, meadow/rock/forest, existing weather and lighting remain.
- Ocean body absorption is moderated without replacing sky reflection, Fresnel, original waves, mapped EMODnet depth, precipitation or real water visibility.
- Mask and image SHA-256 integrity verified at startup; failed downloads/hash/layout trigger the core's existing retry path, no silent simplified coast.

## Data, provenance and restrictions
- Kartverket N50 Kartdata (CC BY 4.0, 2026-12-25): Vågan, Vestvågøy, Flakstad, Moskenes. Exact positive polygons and holes guarded; default classifications are not exact coastal surveying at subcell boundaries.
- Kartverket NHM 10 m DTM, native 5 m ridge detail, verified full source terrain pack. Forecast airfield/runtime terrain grades retained.
- Contains modified Copernicus Sentinel data (2025): S2C_33WVR_20250716_1_L2A, 10 m sampling, cloud cover 0.0036%, 24×24 km crop (EPSG32633 E428000–452000, N7544000–7568000). This is optical RGB with observed light/shadow, not measured surface reflectance. Other geography uses existing real imagery.
- Existing EMODnet Bathymetry Consortium 2024 (CC BY 4.0) mean DTM = optical tint proxy only, not surveyed seabed geometry or water-clarity observations.
- Existing Three.js MIT; original source-owned shader hook and no imported proprietary assets.
- Cesium quantized mesh water-mask concept reference: https://github.com/CesiumGS/quantized-mesh (design reference, no copied code).

## Verified evidence
- One million random global/local projected probes after safe-visibility guard: 214,785 retained dry points, all in the real 954-tile measured render coverage; zero known dry without a base mesh.
- Independent 229,088 source probes, including local sea cell corners: zero projected coordinate classification mismatch; zero positive measured raw altitude >1 mm across 162,215 confirmed SEA probes.
- Actual 844×390 mobile-like Chromium WebGL2, reconstructed screenshot pose E439182/N7557824, 1144 ft, heading 134°, 202 kt: 14,801 forward-cone samples, 9,025 confirmed SEA, 5,442 confirmed DRY, 326 uncertain and 8 inland lake. No confirmed dry lacking terrain geometry. 415 original geometrically positive false marine surface samples corrected to zero collision height.
- Same shader and actual GPU packed atlas test: 14,801 classifications identical to CPU, packed distance ≤1 byte difference from original texture across all 14,801 samples, zero >1 byte. Active shader program used 16 terrain and 8 sea samplers on medium; no WebGL errors. The atlas is 4096×3295 R8 (13,496,320 bytes), including 6,589,383 existing coast-distance bytes and 5,382,000 signed-mask bytes. Medium photo GPU estimate 7,680,000 bytes.
- `qa-v1/` retains original comparison in earlier verified integration. Final atlas candidate QA result and image are saved separately.
- The user screenshot depicts a real coastline with mostly actual water in the tested cone (61% independently confirmed sea); this fix is scoped to false marine terrain and land/water distinction, not removal of real water.
- Tests are software WebGL2 browser checks, not a physical-device FPS benchmark or complete campaign, and screenshot UI shows the old stage cockpit. Full photo coverage at 10 m outside the crop remains pending. Unknown or source-disagreeing coastline is conservative. No claim of Microsoft Flight Simulator parity.
