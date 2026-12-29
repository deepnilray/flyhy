# Aster Coast effect sequence
The full 414-entry register is audited sequentially. An effect is never added just to duplicate a verified technique. Each implementation uses actual matched game rendering, source regression and independent checks.

| # | Effect | Decision | Evidence |
|---|---|---|---|
| 1 | Parallel directional sun | Applied | 1,500 transitions, same-view direction error 90.65° to zero |
| 2 | Two-tone sky light | Applied | 150,000 irradiance components, 25% directional contrast improvement |
| 3 | Warm sun, cool shade | Applied | Actual maritime cloud break, unchanged intensity and exposure |
| 4 | Sun colour from its height | Applied | 29,021 elevation and weather checks; single chromaticity law |
| 5 | Nine-term spherical harmonics | Applied | 14,405 cache checks, two actual stationary WebGL cases |
| 6 | Ambient cube | Skipped | Duplicates existing diffuse SH |
| 7 | Baked light maps | Deferred | Current terminal exterior has no interior or secondary light-map UVs; fixed exterior light would double dynamic ambient |
| 8 | Baked mesh-corner light | Applied | Local roof-overhang indirect shade; actual Low context −5.52% eave luminance; no new draw objects |

Independent optimization: Low direct cockpit terrain frustum culling verified in three actual views, bounded 4 MiB scratch index payload. Existing main-root R2 preserved.

| # | Effect | Decision | Evidence |
|---|---|---|---|
| 9 | Ambient occlusion maps | Deferred | No verified secondary UV atlas; existing vertex/local contact shading retained |
| 10 | Ground colour bounce | Applied | Actual sea vs mapped ground albedo, bounded lower hemisphere SH; no added lights |
| 11 | Dynamic diffuse probes | Optimized optional path | DDGI-only skips unused LPV diffusion and uploads, exact retained probe bytes; default off |
| 12–19 | Higher-cost global illumination variants | Not added | Redundant or not validated for low-resource forward rendering; existing optional approximations remain opt-in |

Additional: physically corrected passive materials, solar cloud optical depth, and below-horizon lunar direct irradiance; lazy aircraft assets, deduplicated exact geography payload, active-only contrails and HUD/input work. Quarter-resolution cloud experiment excluded pending production integration and temporal/depth verification. Mountain-depth occlusion prototype rejected: no additional visible triangle savings in tested views, extra CPU cost.
