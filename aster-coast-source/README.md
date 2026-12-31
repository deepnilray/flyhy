# Aster Coast — source

Browser-based civilian flying game set in Lofoten.

## Build and run

Requirements: Node.js 20.19+ or 22.12+ and a browser supporting WebGL2.

```sh
npm ci
npm test
npm run build
npm run preview
```

The source contains the deterministic game simulation, measured terrain and coastline, aircraft controls and rendering, campaign state, menus, audio and assets. Runtime data integrity is checked by SHA-256. Rebuild the source manifest with `python scripts/source-closure.py` after source changes.

## Attribution

- Terrain and imagery: [full terrain provenance](public/data/FULL_TERRAIN_PROVENANCE.md), [DEM](source-v19/DEM_PROVENANCE.md), [imagery](source-v19/IMAGERY_PROVENANCE.md), [OSM](source-v19/OSM_PROVENANCE.md).
- Aircraft assets: [source and license](public/assets/aircraft/SOURCE_AND_LICENSE.txt), corresponding cockpit notices and source archives.
- Native flight dynamics: [notices](public/fdm/NOTICE.txt), corresponding source and licenses under `public/fdm/`.
- Character and animation assets: [cast provenance](source-v19/CAST_PROVENANCE.md), [motion notice](source-v19/CMU_MOTION_NOTICE.md), corresponding licenses.
- Third-party software notices are retained with the associated code and assets.

This game is not a certified flight-training or navigation tool.
