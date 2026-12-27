# Rendering standard
**Deepnil Ray — 27 December 2026.** Standing instruction for every new object and fix in a real-time 3D scene. Aim: between low poly and realistic, every surface behaves like its material. This standard does not authorize changing Far from Gangtok.

## Non-negotiables
1. One good model per kind, reused with variations in size, turn, lean, tint, pose and markings. Instance copies in one draw.
2. Physically based materials; only sun, sky, moon, lamps, signs and lit windows give light.
3. Texture everything with colour, bumps (normal map) and shine (roughness map).
4. Every object touches the ground with soft dark contact shadows. No floating, sinking or intersections.
5. Three detail levels; rich near, simple far; when frame rate drops, reduce far objects first.

## Material starting points
| Material | Roughness | Metal | Also needs |
|---|---:|---:|---|
| Chrome | 0.05–0.15 | 1 | Sky picture with sharp dark ground line |
| Painted metal | 0.35–0.5 | 0 | Clear coat around 0.05 |
| Gold/brass | 0.25–0.4 | 1 | Coloured reflection, dark creases |
| Glass | 0.02–0.1 | 0 | Fresnel reflection |
| Skin | 0.45–0.6 | 0 | Soft red at shadow edge |
| Leather | 0.4–0.6 | 0 | Worn spots shine |
| Cloth/wool | 0.8–1 | 0 | Sheen |
| Wood | 0.6–0.8 | 0 | Worn edges |
| Plaster/concrete/stone | 0.8–0.95 | 0 | Rain streaks, dirt low down |
| Dry road | 0.8–0.95 | 0 | Smoother wheel tracks |
| Wet road/stone | 0.05–0.3 | 0 | Darker, long lamp streaks |
| Leaves | 0.5–0.7 | 0 | Backlighting |

Vary shine across a surface: fingerprints, wear and dust. Give reflective objects an environment. Avoid pure black, pure white and neon. Fresnel, calm distant sparkle. Wear paint at corners and handles; dirt in creases and lower walls, rain streaks under sills, sun fade, rust, moss; subtly round hard edges.

## Light and air
One main sun, white at noon, gold then orange low. Cool nonblack shade, ground bounce, baked AO, HDR + ACES or AgX, soft steady shadows. At night: darker walls/less saturation, lamp pools, about a third of windows lit with different colours. Bloom only from legitimate lights. Distance/height-dependent haze, sky-matched colour, sunward glow, drifting uneven fog without hard lines.

## Plants and characters
Plants have real trunks and branching structure; layered multidirectional leaf clusters, rounded crown lighting, dark interiors and backlit outer leaves, soft edges, natural clumps and 4–5 kinds. Wind in trunk/branch/leaf layers. People/animals: realistic proportions, varied heads/clothes/heights, feet do not slide, breathing, blinking and weight shift.

## Speed and acceptance
At least 30 FPS on an ordinary phone. Frustum culling, instancing, joined static meshes, shared atlas, shader preparation, adaptive quality with far cuts first.
- [ ] Materials look like their material even without colour.
- [ ] Contact shadows, no floating or intersection.
- [ ] Looks right in noon, dusk and night, near and far.
- [ ] No bright false emitters.
- [ ] Adjacent copies look different.
- [ ] Holds frame rate on an ordinary real phone.

Each release must distinguish implemented, approximate, missing, and genuinely tested features. Software/emulated mobile tests do not establish the real-phone 30 FPS criterion. Use actual before/after pictures, not concept art. Reference the original 413-effect list and audit; adapt only applicable techniques, never copy assets or code from examples.
