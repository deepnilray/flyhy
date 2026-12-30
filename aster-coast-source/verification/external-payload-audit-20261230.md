# External payload audit — hold

Measured unified-gamepad candidate 4a90f87a7e1d1f61a16d08736ecac13274cfbfba, 2026-12-30. Design note only; no source/runtime changes.

Exact generated JS, large base64 strings (>=10k characters), decoded binary bytes:
- terrain-stream-uX3na18N.js: 3,483,591 JS / 3,292,676 base64 / 2,469,501 binary; raw saving 823,175.
- visual-D-gZnYkU.js: 4,738,460 / 3,981,476 / 2,986,101; raw saving 995,375.
- render-terrain-binding-CHfv6bQr.js: 4,087,729 / 4,068,916 / 3,051,678; raw saving 1,017,238.
- index-fCFkaRIT.js: 1,209,836 / 252,352 / 189,262; raw saving 63,090.
Raw total nominal 2,898,878 B (~11.6% of 24.89 MB local uncompressed cold body), before added paths/manifests/requests.

Actual live GitHub Pages GET of render-terrain-binding-ANuvTvuB.js with Accept-Encoding:gzip returned HTTP200, Content-Encoding:gzip, Content-Length 3,068,249 B, Cache-Control:max-age=600. Full 16 shared terrain compressed streams are 3,064,950 B; base64 inflation is almost eliminated on actual production transport.

Optimistic measured gzip simulation: replace large encoded literal by pathname, concatenate decoded streams per bundle. Columns current JS gzip / hypothetical JS gzip / raw pack / gzipped pack / savings raw-pack / savings gzip-pack:
- terrain-stream: 2,550,294 / 72,316 / 2,469,501 / 2,452,872 / 8,477 / 25,106.
- visual: 3,234,796 / 288,062 / 2,986,101 / 2,899,615 / -39,367 / 47,119.
- shared binding: 3,068,519 / 14,135 / 3,051,678 / 3,022,704 / 2,706 / 31,680.
- index: 469,578 / 277,141 / 189,262 / 188,828 / 3,175 / 3,609.
Totals -25,009 B (raw packs) or +107,514 B gzipped packs before manifest/loader/digest/http overhead. Production savings tiny or negative. No FDT pack reduction: 7.54 MB is real verified already-external terrain source.

Node 24.24 exact shared-geography import with GC five times: 35 ms, heap 7,209,936→11,184,248 (+3,974,312 B). Decoded 39,187,177 B; heap 10,851,560 and ArrayBuffers 39,465,123 B. Independent binary-pack simulation (same 16 gzip streams, identical DecompressionStream, binary pack discarded after decoding function returned and GC seven times): 39,187,177 decoded B, heap 6,799,592 and ArrayBuffers 39,465,116. About 4.05 MB heap difference; retained decoded ArrayBuffers equal. Separate Node process samples, not browser startup/FPS or actual external-network implementation.

Decision: hold. Current shared decode cache already prevents duplicate decode, avoiding 66,936,193 B. External pack would require content-hashed URLs, SHA/offset manifest, one coalesced promise, no duplicate fetch/decode, retry and Node/local/offline tests. Current app has no complete service-worker precache; OSM release/rehydrate must preserve reliable packed source. Preserve exact original terrain and Kartverket/ODbL/Copernicus/GPL corresponding source notices. New runtime fetch risk exceeds limited compressed transport gain. Revisit only after Chrome slow-device profiling shows source parse dominates.
