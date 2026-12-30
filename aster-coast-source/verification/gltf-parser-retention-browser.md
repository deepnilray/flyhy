# GLTF source and browser retention gate (2026-12-30)

Exact unified source & production asset candidate from 6a61f866cb249035d2a9ebd0606a6990aeb7ccf1. Chromium 156 headless shell, flag --disable-gpu; no WebGL context created. Actual GLTFLoader and Canvas2D pixel hashes, not a mock image decoder.

## WebP gate
All seven original→candidate GLB model pairs passed geometry/index/material/transform hash match and actual decoded texture RGBA SHA comparison. 31 texture entries, no mismatched pixel hashes: red cottage 3, wooden jetty 3, young spruce 4, silver birch 4, Citation X exterior 8, Concorde cockpit 5, Concorde exterior 4. Scene material texture sampling settings remained equal. This is browser decode/data equality; whole-game pixel parity is a separate release gate.

## Parser retention
Using actual registry loadFlyhyAssets and prop→jet→Concorde→prop sequence:
- CDP Runtime.getHeapUsage backingStorageSize: empty 21 B, prop 3,032,803 B, jet 10,418,324 B, Concorde 14,678,350 B, switching back prop 14,678,350 B.
- Dropping only parser property from the finalized GLTF result, after all loads, and collecting garbage 3x yielded 4,542,783 B backingStorage (10,135,567 B decrease). JS usedSize 3,010,236→2,762,092 B. No native GPU/image heap estimate claimed from these measurements.
- Explicit unique parser-only known ArrayBuffer references total 9,976,965 B: red cottage 176,292; young spruce 208,300; silver birch 1,127,636; wooden jetty 181,556; Citation exterior 1,491,918; Citation cockpit 4,015,743; Concorde exterior 1,376,874; Concorde cockpit 1,398,646. Count deduplicates parser binary body, cached BufferViews/accessors against scene geometry/animation references.
- Parser-only extra decoded image counts zero. Scene-owned decoded image RGBA dimension estimates (not actual allocation) retained by scenes. Do not close scene-owned textures/ImageBitmaps. Aircraft-switch cache deliberately remains to preserve ownership and switching responsiveness.
- All eight current static model clones remained valid after parser omission, four scenery instancing batches valid. All current GLBs have no animations; additional synthetic skinned animated GLB fixture tested shared source/alias parse, independent bone clone and material clone, mixer updating clone only, custom point light, camera, metadata, preserved public fields and animated instancing rejection. PASS.

Consumer audit: repository AssetRegistry runtime methods use scene/animations/provenance; no parser consumer outside the loader implementation. GLTFLoader.parseAsync waits for all dependencies and afterRoot extension promises before resolving. Registry change removes only the parser property after parse completion, retaining every other result property and all scene-owned resources. No geometry/image disposal or asset reload behavior changed.

Reproduce with built dist containing original and optimized GLBs:
`CHROMIUM_BINARY=/path/to/chromium node tests/gltf-parser-retention-browser.cjs /path/to/aster-coast-source`
For patched source set `EXPECT_SLIM=1`; run `npm run test:asset-registry-parser` for the CPU synthetic regression. Actual current candidate patch source regression executed via in-memory loader in read-only environment; browser parser removal proof used the exact loaded registry instance. Whole-game browser smoke and quality gate required before production.
