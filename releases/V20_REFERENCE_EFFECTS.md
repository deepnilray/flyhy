# Flyhy V20 — applicability of visual references
The supplied cinema/game references are visual goals, not proof of effects or assets in Flyhy. No competitor source or artwork copied. See the 413-row V20 audit for original requested effect names and status. 
| Technique | Current use or reason |
|---|---|
| Real-world GIS, DEM and OSM | Whole mapped region, 100% valid mapped dry land source samples, 10m resampled official DTM with local measured native ridge; geometry preserves source geography, physically uniform 0.60 scale for journey times. |
| L-systems | Existing reused/instanced authored trees are preferred to generating branches for each frame; not a strict L-system in the active forest. A separate generator could make reusable variants, but no need to replace verified assets. |
| Poisson disk | Implemented deterministic cross-chunk hard-core grass scattering. 49 chunks, ≥0.34 source metre separation; actual WebGL2 meadow A/B. |
| Parallax occlusion mapping | Existing High simple parallax / Ultra 12-step POM for terrain; conditional, not a replacement for mapped heights/collision. |
| Skeletal animation | Four verified sourced human rigs, original relaxed pose, facial variation, and existing procedural motion. Full animated dialogue gestures require character-specific animation. |
| Spring bones | Existing cloth/hair and motion analogs; not a universal physical spring solver on all sourced bones. |
| Triplanar mapping | Existing terrain plus native winter textures and rock detail, steep cliffs not stretched. |
| Marching cubes | Not a useful default for this geography: replacing true surface DEM with an invented cave would falsify geography and collision; apply only to sourced or explicitly fictional interior assets. |
| Boids | Existing coastal birds, upgraded separately with bounded flock dynamics; actual results recorded in flock report if integrated. |
| Behavior tree | Applicable to story and civilian NPC behavior; currently mission state machines and scripted character cues, not a general NPC behavior-tree sandbox. |
| Measured sky visibility / light baking | Actual regional horizon+SVF atlas, direct shadow from current sun, not a full offline radiosity bake. |
| True moving wave mesh | High-only near rain/storm, actual 73,728 displacement triangles with analytic slopes and foam, planar reflection, clear Low preserved. |
| Volumetric clouds | High terrain-conditioned volume, 9–12 march steps, current actual screenshots, not fluid cloud simulation. |
| WebGPU path tracer, hardware ray tracing, mesh shaders, Nanite | Not the same as browser WebGL2 runtime; optional software path trace/photo exists, hardware-only paths not represented as active. |
