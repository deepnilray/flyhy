# Dependency and asset licenses
- Current asset sources: [asset provenance](releases/ASSET_PROVENANCE.json), [aircraft sources](assets/aircraft/SOURCE_AND_LICENSE.txt), [scenery manifest](assets/scenery/SOURCE_MANIFEST.json), [Rocketbox](assets/characters/LICENSE-ROCKETBOX.md), [Tektur OFL](assets/fonts/Tektur-OFL.txt).
- Terrain: Kartverket NHM DTM, CC BY 4.0; [full-resolution source and attribution](releases/FULL_TERRAIN_PROVENANCE.md). OSM geography: [OSM provenance](data/OSM_PROVENANCE.md).
- FlightCraft license and notice in runtime licenses. PR #1 cited JSBSim/FlightGear and Aircraft Physics as reference, without importing upstream code; preserve any actual source notices.
- V38 loading artwork samples the verified terrain pack; no external assets or model, no third-party music. Cartographic visualization not new survey data.
- Browser test harness uses optional Playwright tooling only; no paid dependencies added to runtime.
