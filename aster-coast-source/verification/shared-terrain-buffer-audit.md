# Shared terrain buffer audit (2026-12-30)

Base core candidate 6ff03383ba5af603f6aee40380c6def729742ca3. Implementation 6400732cd522f3534b5df4d00adcaeb3a59c7068. Source test ran through read-only in-memory Node loader using identical committed transformations; large physics module's SHA checked against SOURCE_CLOSURE. No claimed browser FPS result; actual browser A/B required before release.

## Reproducible module-import measurement (Node 24.24, forced GC x3)

| stage | baseline retained ArrayBuffers | candidate retained ArrayBuffers | baseline wall import | candidate wall import |
|---|---:|---:|---:|---:|
| after flight-release module | 53,990,967 B | 40,116,459 B | 631 ms | 344 ms |
| after lazy lofoten-terrain module | 107,052,652 B | 40,116,459 B | 421 ms | 13 ms |

66,936,193 bytes (63.84 MiB / 62.53%) less retained ArrayBuffers after both modules; renderer adds zero ArrayBuffer bytes. RSS during this Node sample 271,986,688→140,435,456 bytes. These timings and RSS are single environment observations; do not conflate them with physical Chrome phone/PC metrics, network bytes, frame time or full-world memory.

## Deterministic assertions

- Solver made 18 decodes (includes 2 physics-only terrain payloads); renderer used 16 cache hits with 0 additional decompressions.
- 16 shared source gzip payloads independently decoded with node:zlib and SHA-256 compared. Total exact buffer length 39,187,177 bytes.
- Physics and visual terrain wide/near/region raw and N50 ArrayBuffers have identical references. Each N50 lake portion is a native-endian, aligned Int16 view where possible; nonaligned fallback is exact previous copied representation. 13,874,508 bytes per consumer of redundant lake copies eliminated.
- Concurrent callers receive same promise and resolved ArrayBuffer; invalid decompression clears cache and new calls retry. Aligned and unaligned cases checked.
- 12,000 deterministic source terrain samples (height, mapped surface, detail resolution) gave baseline and candidate digest `016cf1aea376798030f3c85690b3c186eb01161d311b03bf88ae9b0d270d8c8b`.
- 2,400 full-mode prop flight physics steps in actual maritime environment yielded same baseline and candidate digest `7ca6bcf38f41604f6f5d4aa0fcb5cb74099e4268b82600fad5a9385360c31b1c`; final aircraft airborne. Raw packed terrain buffers remained unchanged after all samples and steps.
- Static consumer audit: renderer raster and DTM files, physics sampler, forest mask classification and terrain-shading texture construction only read former raw buffers. Texture creation uses independent output arrays. No transfer or detach is performed on source buffers. Cache helpers are imported only by these audited source modules. JS typed-array immutability is not enforced by object freeze; explicit read-only contract and digest regression protect it.

Run `npm run test:shared-terrain` in a full source checkout. Whole-game browser comparison and memory instrumentation are separate release gates.
