# Flyhy V20 — Aster Coast: The Last Light
A civilian browser flight simulation and fictional seven-day island narrative. It is not for navigation or a certified flight simulator.

## Geographic accuracy and playability
- Source geography: 82.8 × 60 km native Lofoten mapping, official Kartverket 10 m DTM and real mapped OSM features throughout. Map source coordinates retained. Physical gameplay scale 0.60; distance and flight time compressed uniformly, airspeed and simulation time unchanged.
- Full verified terrain pack: all 10,422,729 mapped dry cells have valid source coverage; 7,287,889 high-confidence applied cells, 15 original source rasters. Real mapped lakes, coast, runway elevation protection. Native OSM 23,903 buildings, 14,786 transport/water lines, 185 exact pier polygons; absent roof/height/material tags are estimated.
- Native Higravtind detail: measured 5 m ridge residual, regional 10 m baseline and 2 m source normals; height RMSE on 75,051 core samples 9.318→0.835m. Actual n256 stitched tile; 32-bit morph fix prevents overflow, zero corrupted vertices and zero error after repeated morph/cancel tests.
- Current aircraft remain civilian Citation X, prop and airborne-only Concorde. Real Helle ENSH and Leknes ENLK runways, 0.6-scale map, validated takeoff and rollout.
## Rendering
- Actual CC0 winter PBR textures, exposed textured rock, snow elevation/slope/exposure coverage, wind-seeded spindrift, cool shadows and warm directional sunlight.
- True full-DTM horizon/sky-visibility bake, 5.52 million measured regional height samples; live time-dependent direct-sun shadows. Not full baked radiosity.
- Optional High near-storm physical-inspired animated wave mesh with 73,728 surface triangles, Fresnel/planar reflections and crest foam, without moving the authoritative sea surface/collision. Clear Low preserved, actual sea crop pixel-identical in matched test.
- Rich terrain-following cloud banks at High, 3D density/erosion and direct shadow, no uniform full-screen fog; bounded 9–12 sample path, explicit low fallback.
- Cross-chunk Poisson-hard-core grass, real road-width exclusion, near contact protection. Coastal civilian bird flock deterministic separation/alignment/cohesion, one instanced draw.
- Four adapted licensed Rocketbox briefing models + five story role figures (one shared); lazy-load cast, actual feet contact and verified mapped paved aprons. License and provenance in assets/characters and source docs.
## Story and interface
- Aster Coast: The Last Light: fictional pilot Trygve Solheim; seven days, eight sorties, recurring fictional island characters, actual airport start/takeoff/destination touchdown/full stop. Relevant choices and optional checkpoint branches persist. JARVIS radio is a fictional character; optional device speech, captions always available. Actual in-engine skippable camera/actor handovers (not a prerendered video).
- Tektur variable display typography, bespoke asymmetric dispatch menu with visible free-flight and campaign actions, mobile landscape-first UI, responsive controls and preserved free-flight mode.
- Original WebAudio flight sounds and 21 named mechanical control cues (19 distinct waveforms), event-based (no external recordings, no frame-repeat).
## Verification and limits
Functional WebGL2, browser and numerical tests do not establish 60 FPS on the player's device; performance varies by GPU and quality. Distant building dimensions, tree distribution, weather and sea state are estimates, not live conditions or surveyed facade geometry. See V20 413-effect audit for exact/partial/conditional/unavailable distinctions. Full runtime data geospatial source and licenses available under data/ and releases/.
