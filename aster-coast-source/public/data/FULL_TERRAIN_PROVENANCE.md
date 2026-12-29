# Full Lofoten geographic terrain download and immutable runtime pack
**Acquisition and verification: 27 December 2026.** Original Flyhy map playable outer raster bounds, nominal UTM33 metres: East 415200–498000, North 7528200–7588200. This is an 82.8 × 60 km (4,968 km²) rectangle; geography is at real metre scale. It is not the whole of Norway, and the native source is not all physically accurate at 1m.

## Source and license

- **Kartverket / Norwegian Mapping Authority**, national detailed height model (NHM DTM), official current government WCS: [GetCapabilities](https://wcs.geonorge.no/skwms1/wcs.hoyde-dtm-nhm-25833?service=WCS&request=GetCapabilities&version=1.0.0) / [official terrain service overview](https://www.kartverket.no/api-og-data/terrengdata). Coverage `nhm_dtm_topo_25833`. Advertised native grid 1m; requested 10m output via bilinear server resampling. Separate current [DTM1 ATOM bulk service](https://kartkatalog.geonorge.no/no/metadata/fd96e6c3-eff6-437c-8fd6-e7c4718b1bf8) documents 15km 1m native files; downloading those for the entire map would require much greater storage and processing. Historical 50km DTM10 distribution is explicitly no longer the current dataset.
- License: **CC BY 4.0**, [official DTM service metadata](https://kartkatalog.geonorge.no/no/metadata/fd96e6c3-eff6-437c-8fd6-e7c4718b1bf8); [OpenTopography source citation and license](https://portal.opentopography.org/datasetMetadata?otCollectionID=OT.052026.25833.1), DOI 10.5069/G9DF6PFH. Credit: **Elevation data provided by the Norwegian Mapping Authority (Kartverket), licensed under CC BY 4.0** https://creativecommons.org/licenses/by/4.0/. Data resampled, quantized, masked and blended by Flyhy. Not for navigation or survey.
- Actual GeoTIFF horizontal CRS is ETRS89 / UTM33 (EPSG:25833), exact 10m pixel size and exact bounding edges; OpenTopography collection metadata states vertical datum NN2000 (EPSG:5941). WCS GeoTIFFs do not independently encode vertical datum. Existing game uses Copernicus DSM coordinates EPSG:32633 and original sea/lake masks. The packer uses PROJ EPSG:25833→32633 operation (estimated accuracy 1m; near-identity at this scale). No surveyed vertical datum conversion is claimed; preserve existing lowlands, runway grades and water elevations.
- Exactly 15 non-overlapping bounded WCS requests partition the map; at most two simultaneous and 24MiB per response. No arbitrary bulk crawl, gated data, third-party map assets or competitor content. All original GeoTIFFs, precise per-file URLs and SHA256 hashes are in `sources/` and `dtm_full_sources.json`. Two all-void open-sea rectangles were diagnosed with GDAL and revalidated—not interpreted as fabricated zero-height land. Sparse TIFF zero-offset/bytecount tiles are explicitly marked void.

## Measured coverage

| Measure | Result |
|---|---:|
| Rectangular 10m source grid | 8,280 × 6,000 = 49,680,000 cells |
| Official 10m rows with plausible numeric source elevation including coastal/water pixels | 19,336,320 |
| Valid source at mapped dry-land cells | 10,422,729 / 10,422,729 (**100%**) |
| Additional unknown-kind cells with existing base >2m and valid source | 983,361 |
| Source sparse void tiles | 1,969 |
| Raw downloaded GeoTIFF files | 15, 81,766,145 bytes |
| Runtime residual nonzero cells | 8,047,054 |
| Runtime >90% active real-source cells | 7,287,889 |
| Protected water/lake, base ≤4m and invalid-source changes | 0 / 0 / 0 |
| Most negative / positive applied residual | −123.5 / +116.5 m |

**Meaning:** geographic source coverage is complete for mapped dry land at requested 10m output. The runtime uses a conservative measured residual where appropriate, not full literal unmodified DTM in every coastal or protected pixel. Existing Copernicus baseline, lakes, shoreline, low ground and airport grading remain authoritative where guarded. 10m raster resolution ≠ centimetre geometric accuracy, and real-world surveying precision is not claimed. The entire native 1m 4,968km² rectangular grid would hold 4.968 billion cells (about 19.9GB Float32 before metadata); this is not a practical browser startup payload.

## Runtime encoding & integrity

- One global source grid with coast/lake/low-land and official-source-validity masks. Only the exterior map edges taper over 250m. Internal source/download/stream rectangle boundaries **never fade**. Quantized residual 0.25m Int16 relative to original baseline (not previous pilot residual); extreme discrepancy taper retained. Corrected heights derive from original source, not synthetic extra terrain.
- 204 separate 5km core tiles, 86 nonzero, each with one-cell halo; 118 entirely zero residual tiles require no storage. Each independent gzip frame contains 16-byte FDT2 header, Int16 delta array and bit-packed confidence mask. Global grid encoding, every frame SHA, halo equality and full pack byte identity verified.
- `lofoten10m.fdtpack` exactly **7,543,543 compressed bytes (7.19MiB)**, **45,337,227 decoded bytes (43.24MiB)**. `terrain_manifest.json` 47KB records offsets, dimensions, per-frame SHA, whole-pack SHA, coverage and source information. Individual frames under `terrain_tiles/` are equivalent to pack slices; no need distribute both in production.
- Pack SHA256: `fd249ba4eceb7ee0d9f5e9e1f73a819bc1c79b8bcc9b13db01aaa214a1148ce0`.
- Manifest SHA256: `2a790871d7a7de8d2204b2ed98915c583b1bfb16e975b822d6aaa9eaabd57223`.
- Full terrain error metadata SHA256: `051f55f481e3d3527d5c92e38b378b28a0e149b28b320123e959f7d230aafb62`.

## Integration & verification

**Preload before constructing any world scenery or flight state; immutable thereafter.** Lazy correction changes would make anchored roads/buildings/vegetation float or change collision surfaces. `terrain-residual-dataset.js` accepts the local same-origin pack or a local File/Blob/ArrayBuffer (embedded bytes). It decodes and verifies all 86 nonzero frames before exposing a synchronous immutable sampler. No runtime request to Kartverket. If verification or configured memory limit fails, retain the coherent existing pilot map for the entire session. Do not change source mid-flight or combine old/new residuals.

Replace V20 `dtm-detail.js` with `dtm-detail-full.js`, preserving original as `dtm-detail-pilot.js`; use `initFullTerrain({manifest,baseURL:location.href,version:'release'})` ahead of `freshFlight` and dynamic visual import. `detailDeltaProjected`, `hasSourceDetailProjected` retain synchronous APIs. `fullTerrainInfo()` reports actual source, bytes and source confidence. Select the **full** newly generated `terrain-error-data.js` only for successful full preflight, and original pilot error table if using fallback.

Local Node test: full verified preflight 1.24–1.60s; 38,976 grid centers exactly match independent frame samples; 6,458 internal core-boundary checks (2mm gap) max 0.009175m delta change; corrupted checksum, incomplete manifest and memory budget reject; 100,000 world queries max identity error 7.68e−11m; 64,670 mapped water/lake samples and 77,033 base<2m samples unchanged; all 66 runway samples exact. Full error survey 3,564 geographic tile cells, 954 sampled land tiles, 33 coarse-grid land misses retained, 664 source-detail tiles surveyed at 128 grid. 12.28s offline error survey after preflight. Actual physical device FPS not measured.

Reproduce with `/usr/bin/python3 download_full_dtm.py --workers 2` (GDAL/PIL/numpy); `/usr/bin/python3 pack_full_dtm.py` (also scipy/pyproj). `node test-full-terrain.mjs`, then `node error-build/build-full-terrain-error.mjs`. These tools write only to this isolated directory, using frozen V20 source data. Source data is preserved separately from runtime pack.
