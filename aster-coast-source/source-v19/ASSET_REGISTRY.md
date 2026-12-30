# Local, reusable GLB asset library

The game can reuse licensed authored models without downloading the same file again or constructing a full independent mesh for every copy. **This is an asset infrastructure module, not a claim that every world model was replaced.** It is opt-in, and can be integrated before the first rendered frame.

## Manifest and API
```js
import * as T from './vendor/three.module.min.js';
import {AssetRegistry} from './asset-registry.js';
import {BOAT_GLB_B64} from './assets/boat-data.js';

const assets = new AssetRegistry({manifest:{
  boat:{
    base64: BOAT_GLB_B64,
    source:"Original procedural asset, generated for Flyhy",
    author:"Flyhy",
    license:"CC0-1.0",
    // sha256:"64-digit checksum of the complete GLB" (optional; omit rather than guess)
  }
}});
await assets.preload(['boat']);  // cache fetch/decode/parse once
scene.add(assets.clone('boat')); // clone hierarchy, share geometry, materials, textures
const transforms=[new T.Matrix4().makeTranslation(100,0,20),
                  new T.Matrix4().makeTranslation(102,0,30)];
scene.add(assets.instances('boat',transforms,{castShadow:true,receiveShadow:true}));
console.log(assets.info());
```

- Each record requires a unique ID and nonempty source and license. Record an actual source link or original-work description and a verified license, not an assumption. Author and SHA-256 are optional.
- `base64` (raw or data:model/gltf-binary), `bytes` (ArrayBuffer or typed array), or `url` (relative local .glb path) are supported, exactly one per record. Embedded byte sources work without a separate asset file or network fetch. URL assets require a local server in development. If using a different base folder, supply an absolute directory URL ending in `/` as `baseURL`.
- `preload(ids)` loads selected assets concurrently. `load(id)` returns the finalized GLTF scene result (all public scene/camera/animation/asset/userData fields; private parser omitted after loading); concurrent calls and aliases pointing to the same source share the same source parse. `info()` reports state, source bytes and parses. A failure is explicit; no replacement is fabricated.
- `clone(id,{uniqueMaterials:true})` creates per-clone material objects if you need to change their tint/roughness. Textures and geometry still remain shared. Use clones for skinned or animated assets; `animations(id)` returns imported animation clips. Do not mutate or dispose shared resources.
- `instances(id, matrices)` batches visible mesh primitives by identical geometry/material/render-state into InstancedMesh groups. The GLB hierarchy's local matrices are retained. Positive, nonsingular matrices only. This path rejects animation, skinned/morphed geometry, internal instance batches, lights/cameras and lines/points instead of silently dropping them. Group instance batches by terrain cell for effective camera culling; a continent-wide batch defeats culling.
- Art export convention: meters, Y-up, ordinary uncompressed glTF 2.0 (GLB), buffers and PNG/JPEG images embedded. No external references are allowed. Do not use Draco, Meshopt or Basis/KTX2 codecs. The loader is compatible with the bundled Three r183, vendored from the official MIT project with the import path patched locally.

## Evidence
`node test-asset-registry.mjs`: PASS original synthetic GLB source parse/fetch deduplication, concurrent preloads, SHA verification/mismatch, no external resource and unsafe relative-URL rejection, shared/unique clone materials, four nested transform instances, bounding sphere, mirrored transform rejection, provenance and failed-state reporting.

Actual Chromium 156 WebGL2/ANGLE SwiftShader regression: original embedded 2×2 PNG decoded and drawn as two triangles with **one** draw call and one cached parse; sampled framebuffer pixel RGBA [250,19,19,255], zero page/console errors. Network trace showed only the local JS modules and the generated blob: URL for the embedded image. Two existing civilian aircraft candidates were independently rendered through the same registry; one embedded 256×256 WebP image also decoded successfully. WebP is supported when the browser provides its decoder; PNG/JPEG remain the conservative export recommendation.
