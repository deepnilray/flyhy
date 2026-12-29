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
