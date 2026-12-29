# Flyhy V19: Kartverket national terrain detail pilot

**Data credit:** Elevation data provided by the Norwegian Mapping Authority (Kartverket), National Detailed Elevation Model / NHM DTM, licensed under Creative Commons Attribution 4.0 International (CC BY 4.0): https://creativecommons.org/licenses/by/4.0/. Data resampled, masked and blended by Flyhy; not for navigation. See https://portal.opentopography.org/datasetMetadata?otCollectionID=OT.052026.25833.1 (official open dataset acknowledgement) and official WCS below. Original Copernicus DEM/N50 provenance remains applicable.

## Acquisition
Official government WCS:
https://wcs.geonorge.no/skwms1/wcs.hoyde-dtm-nhm-25833?service=WCS&request=GetCapabilities&version=1.0.0
Coverage `nhm_dtm_topo_25833`. Actual GetCapabilities confirmed free/no access constraints. DescribeCoverage reports EPSG:25833 ETRS89 UTM33 native projected grid, 1m native spacing, GeoTIFF supported. Five small GetCoverage requests (exact parameters and SHA256 in dtm_sources.json) on 27 December 2026. Requested and validated 10m output spacing in GeoTIFF geotags, float32 height. Native survey coverage/vertical datum at individual locations was not verified; not claiming uniform native 1m source accuracy. No third-party competitor code/assets, no service scraping, no Mapterhorn tiles used in packaged terrain. No runtime network requests.

Horizontal source EPSG:25833 vs baseline EPSG:32633 uses approximately aligned UTM33 coordinate system for game-scale scenery (no explicit datum epoch transform). Vertical absolute datum offsets vs Copernicus EGM2008 not explicitly corrected: smooth blend limits discontinuity, preserve critical low terrain, no use for real geographic navigation or surveying.

| Patch | E/N bounds meters | grid | requested area | meaningful modified area |
|---|---|---|---:|---:|
| Svolvær | 478000,7567000–484000,7573000 | 600×600 | 36 km² | 18.7367 km² |
| Henningsvær | 464000,7558500–470000,7564500 | 600×600 | 36 km² | 5.3081 km² |
| Reine | 416500,7533500–423500,7540500 | 700×700 | 49 km² | 15.3402 km² |
| Svolvær airport hills | 484000,7567500–489000,7572500 | 500×500 | 25 km² | 3.5218 km² |
| Leknes | 440000,7558000–445000,7563000 | 500×500 | 25 km² | 10.4970 km² |
| Total | | 1.71M cells | 171 km² | 53.4038 km² |

~40.1 km² >90% valid source blend. Nonzero correction in 534,038 source cells. Maximum raw applied difference Reine −71.46/+57.73 m. This is measured topographical refinement by a different source from initial 30m DSM, not an accuracy proof at each point. All exact details in DTM_DETAIL_STATS.json.

## Safety and encoding
Sparse GeoTIFF zero-offset and zero-bytecount tiles are unknown/sea. Pillow may decode them as header bytes: explicitly invalidate each before use (20 sparse tiles across five extracts). Do not use out-of-range values. No fabricated elevations or reconstructed missing observations.
Calculate official DTM minus frozen existing source at each 10m grid center and encode only a conservative smooth residual. N50 inland valid-land classes and valid height required; fade 20–120m from unknown/coast/lake, fade 250m at every exterior patch border, low-land taper 4–20m original and 3–13m source elevation. Keep actual existing sea, islands/shoreline and lake mapping. Extreme residual taper from 120–200m (not encountered in valid pilot). Quantized 0.25m Int16 deltas and fully-valid-source bitset; gzip embedded in ~677KB JS (~512KB gzip transfer; ~3.63MB decoded arrays). No on-demand internet. Existing original DEM is never overwritten, all world terrain/physical height shares the same adapter. Existing runway grading in world.js remains authoritative. Non-active baseline 30/60m metadata remains unchanged, resolution helper returns 30 baseline conservative and 10 only source fully active.

## Numerical QA
DTM_RUNTIME_QA.json: standalone JavaScript adapter vs original, deterministic 100,000 coordinate tests (20k/patch); 52,864 mapped lakes/sea unchanged exactly; 51,922 base <2m unchanged exactly; 66 full runway blend positions unaffected; 5,000 random outside queries checked and zero unexpected differences. Exact 16-bit edge zeros; maximum 2cm-cross-border delta jump 0.0005m; interpolation identity max 7e-11m. Actual rendering must independently verify e.g. Reine and Svolvær, correct terrain/vegetation grounding, runway integrity and camera turns with updated terrain LOD. No claim that entire region is 10m or actual hardware framerate measured.

Integration: copy dtm-detail-data.js, dtm-detail.js and lofoten-terrain.js from this isolated folder into V19 after review. The adapter imports existing unchanged lofoten-data.js; preserve old base data/source. detailResolutionAt(x,z) tells LOD agent where 10m source confidence >90% at all four grid corners. regenerate geometric residual LOD metadata against same modified world terrainHeight. Keep this provenance and actual source hashes as source evidence. No GeoTIFFs should be required for runtime.
