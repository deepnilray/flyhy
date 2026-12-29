# Reference and defect inventory

This pass targets the first-person Lofoten charter. The baseline is the campaign revision with the same terrain, aircraft and local reunion movie. The engine has two independent costs, fixed-step flight simulation and WebGL presentation. The production tree also contains frozen releases. Only the editable source is under test here.

## System map

* Vite serves index.html, src/main.js and the verified public terrain and FDM assets. The loading bridge and the launch menu precede user-gesture audio unlock.
* src/core/input maps touch, keyboard and gamepads. Session owns the clock at 60 Hz, immutable display interpolation, pause, tab changes, audio and chart. Pilot-command converts roll signs. Accessible-command interprets intention. The release adapter chooses accessible dynamics, full dynamics or native JSBSim for the AC-07. The bridge handles geographic projection, gear contact and instrument conventions.
* src/data decodes measured height residuals, shoreline classes and local imagery. Terrain streaming subdivides the visible region. Near-flight safety probes and obstacle tests are distinct from visual culling. Landings require an authoritative airborne transition and a frozen touchdown sample.
* The renderer adapter binds source-v19 Three.js, airports, cockpit assets, atmospheric precipitation, coastal water, lighting, streamed terrain and camera. The quality controller uses device signals and frame pressure. Low tier and software rendering constrain texture units, fill rate and CPU time. The audio graph is procedural Web Audio plus approved local film sound.
* The controller links eight dispatches over seven days to immutable receipts, journal, navigation and offline story history. Campaign storage uses origin-scoped Web Locks. Dialogues suspend presentation. Unproduced story films remain marked transcripts. The ending uses the approved reunion movie. This limits what can be tested about walking or human facial performance in the playable story.
* Source-v19 contains additional legacy and dormant systems. Archive code and other projects are outside this pass. Automated verification lives in tests and verification.

## Reference checks and perceptual cues

The [Leknes approach photograph](https://www.vlnf.no/aktuelt/nyheter/leknes-lufthavn-flyr-mot-ny-rekord) shows separation of distant ridges and runway lights, airborne moisture and highly directional highlights. The [ASC cockpit photography interview](https://theasc.com/article/top-gun-maverick/) provides a reference for aircraft-relative motion and moving light. [PBRT microfacets](https://pbr-book.org/3ed-2018/Reflection_Models/Microfacet_Models), [MSFS translucent surfaces](https://docs.flightsimulator.com/msfs2024/html/3_Models_And_Textures/Modeling/Aircraft/Cockpit/Textures/Translucent_Elements.htm) and [raindrop imaging](https://www.mdpi.com/1424-8220/20/23/6733) informed the distinction between a surface reflection, a refracting bead and distant precipitation. See the separate council notes for biomechanics and performance references.

| Observable tell or risk | Test or constraint |
|---|---|
| Uniform pavement sheen, hard paint edges, repeating rubber marks, abrupt shoulder transition, little change with drainage | Compare runway pixels under fixed rain and light. Preserve markings, dimensions and physical grip. |
| Clean, empty space between eye and rain, no gradual collection or airflow, droplets moving with the horizon | Anchor beads to the pane. Test adhesion, mass transfer, clearing and chase view exclusion. |
| Rigid head, identical arrival impulse after a soft or firm landing, little lateral acceleration feedback | Bound displacement relative to the eye and use measured sink at contact. Respect reduced motion. |
| Centered motor tone, flat cabin response, no seat impulse, lack of surface transitions | Compare stereo signals on a repeatable event trace and listen to captured Web Audio. |
| Simple blocks, low-detail roofs, isolated buildings, scarce apron activity, empty horizon, sharp silhouette edges, muted terrain texture, mismatched detail scale, limited local shadow/contact contrast | Inspect close and distant approaches. Keep licensed geometry, DEM and approved layout. |
| Pale skyline, simplified water motion, cloud repetition, sea and lake specular mismatch, lack of glass grime, fixed exposure, few cockpit reflections | Compare at the same time of day. Do not mask the gaps with exposure or haze. |
| Text scenes, repeated dialogue prompts, missing body weight, gestures, contact, gaze and live lip sync | Preserve approved media. Score absent interactive acting honestly. |
| HUD occlusion, ambiguous bearing, false save lock errors, nonfunctional retry, stale notices, speed-independent audiovisual events, input latency and stutter | Use touch, interrupt and reload. Preserve delivery qualification. Separate browser readback from simulation timing. |
| Limited persistence beyond dispatches and choices, no changing local traffic, repeated destinations, few environmental reactions | Check actual receipts and interactions. Avoid claiming a live economy or a persistent town. |

These are observations and risks for this release, not a claim that all perceptual cues in every possible frame are known.
