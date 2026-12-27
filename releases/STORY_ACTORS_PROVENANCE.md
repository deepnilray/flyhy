# Island Lifeline sourced story actors

Fictional characters portrayed by genuine professionally authored Microsoft Rocketbox human models (not the user's private likeness). Upstream Microsoft Rocketbox at pinned commit 0943055db6ec570bcef9f2c8b41c9e5467c808f9, MIT Copyright (c) 2020 Microsoft, https://github.com/microsoft/Microsoft-Rocketbox/tree/0943055db6ec570bcef9f2c8b41c9e5467c808f9/Assets/Avatars/Professions. GLB conversion source ch-bas Rocketbox-threejs v0.3.0, https://github.com/ch-bas/rocketbox-threejs/releases/tag/v0.3.0, with per-model SHA verified against https://ch-bas.github.io/rocketbox-threejs/index.json. No external character repository code executed. Same trusted standard meshopt decoder and offline compact pipeline as existing approved airport cast, retaining skeletal geometry/weights and nine facial morph targets. The fictional garments have independent colour adaptations and relaxed arms. No copied animation clips.

| Story role | Source model | Distinguishing visual |
|---|---|---|
| Ingrid, charter operations manager | Business_Female_01 | Dark navy trouser suit, white shirt |
| Eirik, airport rescue crew | Fire_Male_01, existing game asset | Muted teal reflective rescue uniform and yellow helmet |
| Liv, schoolteacher | Business_Female_02 | Glasses, lighter hair, moss green jacket and grey high-neck top |
| Signe, cooperative coordinator | Business_Female_04 | Long dark hair, pinstripe charcoal-green suit |
| Anders, harbour mechanic | Business_Male_06 | Slate green open-collar workshirt, black trousers |

Marta calls from Skrova and JARVIS is radio-only; no physical avatar or fictitious island street/airport. Eirik appears physically only at his Helle base. Airborne, missing, invalid or obstructed apron actors resolve null and existing aircraft/system cutscene remains available. Existing caption speaker names identify the person; original procedural low-amplitude jaw/open vowel, blink, smile and head motion, not recorded audio synchronization.

Four new compact GLBs individually requested when appropriate named cutscene cue is encountered. The existing rescuer is reused. Maximum two cloned source actors resident, maximum one visible, hidden when sequence finishes; no regular flight render or simulation modifications. Source-model physical metres are converted through S() at MAP_SCALE=.60 to match the camera and compressed world.

Grounding uses actual aeroway polygons Helle 9916240902 and Leknes 7240508452 / 7240508602, exact source-coordinate transform and matching rendered apron +0.7m triangulation, no arbitrary structures. Candidate tests require away from runway, camera/actor footprint and eight perimeter points inside valid pavement, height slope limited, no detected roof/terrain interference; actual skinned sole vertices sampled per foot and adjusted to apron within millimetres. Exact current view supplies shore ground height and obstacle checks; fixture checked actual polygons and DEM with a neutral pad render, not full game scenery.

QA: Chromium SwiftShader actual WebGL fixture verified five actors, all loaded and grounded, physical heights 1.69–1.77m, source-coordinate contact gap 0.00333–0.00924m (physical 2.0–5.54mm), 7018–9722 rendered triangles including apron + foot shadows, two clones max. Helle used 9916240902; Leknes used 7240508602. No errors. Remote Eirik at Leknes, Marta, airborne all returned null. Final full game cutscene verification handled by integration agent. See qa.json and [Name]_actual_apron.png.

## Exact hashes and budgets

|Source|Original SHA256|Adapted SHA256|Bytes|
|---|---|---|---:|
|Business_Female_01|770547be2d5b7474d9f1627f158f9d585131926e75e29e4d6724c851ef6e519b|c8544cbf1774cf341d5a9e10e1547e7d558d79c551f2d4c3a04f4198cd085ca4|1180772|
|Business_Female_02|4b19f5c1596d3ecf271ef87ea1f4903f499110c58c50d8d8e5bb1794383190d7|6cc8c3b392cfe96bbfc882a9911c83224cba5a7ecd846ae0ca96c5f7fca1eb43|1636204|
|Business_Female_04|f2c756294b30d7afd51f5ea103a24223bf66ea003dfff9f649d74b0c460d200a|8c24b0edc8289526b6ce47a780475295674170dc3149cceafb60c7edd4d9aa03|931580|
|Business_Male_06|e92cb92ff200a0dbe426d389bcbae343e574677d423790fe2895893ef028863a|04fc1a605ddfe7063ffc0453b5b1ce2531b146277a2f3cc7efcd387e821d2880|687764|
