# Flyhy V17 — Landscape rendering overhaul

V17 preserves the real geography, existing game routes, flight handling and V16 authored Citation X. This is a visual overhaul, not a claim of Microsoft Flight Simulator parity.

## Water
- Larger spatially coherent directional wave packets and independently phased mipmapped normal layers, stronger GGX sunlight and sky Fresnel, resolved microfacet highlight lobe; mapped N50 coastal foam and actual known marine-depth tint. Shallow known bathymetry can drive an optical caustic approximation (not measured seabed transparency).
- All tiers can now use a budget-gated cached planar scene mirror; dominant sea or a mapped inland lake is chosen, with the correct water elevation, one target at a time. Slow/unsupported hardware falls back to sky plus approximate reflected ray intersection of the real DEM rather than a plain sky sheet. In Low software full-game screenshots the real mirror was gated; the matched forced diagnostic verified real mirror and mountain reflections.
- Matched water shader fixture (actual WebGL2 measured Lofoten DEM), low-facing-sun water local luminance RMS 5.23→12.24, away-from-sun 2.54→7.30. Low/medium/high forced mirror and all 12 matched renders had GL0. Matched actual full-game low golden scene water crop luma std .02470→.04849, same camera, same detail pending, zero errors. These are different test scopes; no synthetic comparison.
## Terrain and atmosphere
- Irregular rock fracture, sheltered moss, turf/peat microtexture, bounded derivative relief, more credible wet dielectric film and snow. No geometric change to the 30 m terrain. Matched real cliff shader fixture bright isolated spikes 110→0, same terrain draw/triangle count.
- Eight-direction horizon from measured full-region 150 m grid, including west previously not covered by horizon light bake. Eastern existing horizon field resampled/blended offline, same two GPU samplers. No added collisions or fictitious mountains.
- Clear-weather marine haze reduced; actual western fog field expanded to measured world, enclosed hollows remain thick, atmospheric contrast, cloud and gap shafts maintained. Actual same-camera Low-day whole game coastline detail high-pass RMS +24.1%, no added fog draw.
- Reflective runway paint, polished dry tracks and wet-normal flattening, wet road/roof material film. Retain same geometry and terrain contact.
- Near authored forest objects replace mapped tree instances in a capped high-tier budget. Five authored jetties align actual mapped short piers, with lower/far fallback; no invented boats/hangar locations.
- Startup menu idle terrain streaming adds bounded CPU work before takeoff; coarse coverage remains resident, no extra work during active play. Effect Max explicitly selects High post, compatible SSR and TAA unless the user chooses alternative settings. Settings now include real last-rendered status of reflection/lighting/weather/LOD, not a fake tick list.

## Scope and testing
Full 413-effect audit at releases/Flyhy_V17_413_Effect_Audit.csv. It distinguishes direct landscape and crosscutting effects, actual code evidence, conditional and alternative methods, partial approximations, absent/unsupported/context-inappropriate features, and outside-landscape effects. Not every effect can be active simultaneously or is useful with this game. Real WebGL2 software fixture and full-game tests are evidence of compatibility and visual changes, not measured hardware 60 FPS.
