# V38 loading presentation (FLY-002)
V38 keeps the exact V37 flight, terrain, map and controls runtime, with FLY-001 startup recovery already merged separately.
## Visual design
The former low-resolution character/rain video is replaced by a north-up shaded-relief regional chart and original Aster Coast title treatment. The relief uses the same verified real Kartverket DTM and mapped coastline that the game uses, sampled offline across EPSG:25833 bounds 415215–497985 E and 7528215–7588185 N at 1600×1160. The two airports are plotted from their actual projected game coordinates. Hill shading, contours, graphic shoreline glow and palette are cartographic visualization, not measured bathymetry and not a gameplay screenshot.
- Source: Kartverket NHM DTM, CC BY 4.0, and original game terrain pack; [provenance](FULL_TERRAIN_PROVENANCE.md). Tektur OFL. No third-party image or music.
- Reproduce: `node tools/sample-loading-relief.mjs <scratch>`, then `python tools/render-loading-relief.py <scratch> loading-relief-v38.webp`. NumPy, Pillow, SciPy are offline art-build dependencies only.
- New static relief 98,750 bytes; CSS and small observer only. No original-loop video request, no WebGL inside loading screen, no artificial wait. Actual tile count drives determinate progress; scene construction remains indeterminate. Interrupted status has a static line and retry, reduced motion respected.
## Verification
Actual Chromium browser loading at 1440×900, 844×390, 390×844, and 667×320: no title/footer/brand overlap or clipping. Independent reviewer additional sizes 320×568, 360×640, 640×360 and desktop, portrait source credit visible, compass hidden if cropped. Actual game startup observed real progress; WebGL2, 954 measured land tiles, parked, Start enabled; no page errors. Required entry and dependency abort → Retry → actual parked gameplay; missing optional image does not interrupt startup. No physical-phone performance benchmark. V37 direct entry remains available. 

Art rebuild SHA-256: `5121c46b3ea74a7d996fdb301cc8fbabd4b86f022a099370033a2f99b16a17bb` matched byte-for-byte.
