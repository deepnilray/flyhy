# Council review · pilot movement and immersion

## Baseline evidence and scale

I inspected the low-tier Chromium 143 AC-07 letters-1 approach and rollout, the catch-1 jet approach and both browser playthrough traces. These are automated flights. Camera and sound observations also use the rendering code and a controlled four-second stereo Web Audio render at 24 kHz. That control uses the prop in rain at 40 m/s, contact at 2 s with 1.37 m/s sink, braking at 2.5 s. It sounded like a steady motor buzz with a faint thud. Left and right were identical, peak 0.11277, RMS 0.02926. This is signal evidence, not a calibrated aircraft recording.

Scores use an industry-wide scale where 10 requires top-tier results. Low confidence on character animation and controller feel from an automated cockpit run.

| Area | Baseline /10 | Observed limitation and next check |
|---|---:|---|
| Photorealism | 3 | At 166 ft on final the white cowl has a featureless edge. Check material variation under moving light. |
| Visual fidelity | 4 | The touch readouts are legible but the small physical dials smear together. Check contrast and texture resolution at the actual viewport. |
| Lighting | 4 | A coherent sun streak is visible at rollout but the near-black panel separates abruptly from the bright exterior. Check reflected sky in the cabin. |
| Materials/Textures | 3 | Smooth hoop and nose show no appreciable variation. Check roughness under grazing light. |
| Environmental detail | 4 | Hangars right of ENLK read as isolated blocks. Use grouped ground clutter and anchored shadows within the near-field budget. |
| VFX | 4 | Wet runway is readable but the jet approach shows repeated parallel bands in open water. Check crossing swells at 252 ft. |
| Animation | 4 | Camera position and look direction trail the same turn at different rates. Measure panel drift and restrain motion in seat coordinates. |
| Physics | 6 | Distinct wind corrections and measured sink rates survive on receipts. The accepted contact clears angular rates instantly. Preserve the solver and communicate the impulse separately. |
| Sound design | 3 | Mono center, repeating sample starts, steady harmonic tone, no differentiation by actual sink once vertical velocity resets. Compare equal speeds at different impacts. |
| Immersion | 4 | A harder landing has no associated head compression. Couple motion and audio to the same recorded event. |
| Gameplay feel | 5 | Heading and track differ 6° on prop approach. Preserve both and keep runway sightlines stable through correction. Verify inputs separately on physical controls. |
| Art direction consistency | 6 | Soft coastal palette is coherent. Bright plastic nose and razor-sharp control overlays differ markedly from the soft panel. Preserve approved layout. |
| Performance/stability | 4 | Two prop and five jet day receipts are evidence of functioning transitions, not smooth real-time rendering. Measure matched draw load before raising this score. |
| Overall wow factor | 4 | The watery mountain approach is evocative. Fuselage, surface and occupant need a common touchdown response. |

The two prop receipts show 1.37 and 0.84 m/s sink, jet receipts span 1.87–2.53 m/s. Both solvers preserve the contact sample, then set vertical velocity to zero or local runway rate. The previous sound formula read that later value. Camera lag also depended on distance from the origin of the aircraft, so the long aircraft amplified the same turn.

## Reference and scope

- [Paddan & Griffin, 1988](https://pubmed.ncbi.nlm.nih.gov/3379079/) measured both translational and rotational head responses to seat vibration. [Vertical mechanical impedance study](https://pubmed.ncbi.nlm.nih.gov/10975668/) found a peak near 5 Hz varying by posture. A highly damped seat response is a comfort approximation. Neither paper establishes a unique pilot rig or amplitude.
- [NASA, Interior Noise](https://ntrs.nasa.gov/api/citations/19920005567/downloads/19920005567.pdf) distinguishes tonal blade passage from broadband noise. The local AC-07 prop specification has three blades, so the existing RPM × 3 / 60 Hz fundamental stays intact.

## Response and signal checks

The wide seat now moves in the aircraft frame. Longitudinal acceleration and residual lateral acceleration drive a critically damped pose. A coordinated turn largely cancels the lateral term. Load and normal sink drive vertical motion. The state is independent of the solver. Parked, clear, panel, story-ground, photo and reduced-motion presentations disable the offset. Pitch is limited by construction to less than 0.32°. An earlier alternative, lagging both world-space vectors faster, would still allow cockpit displacement proportional to distance from the aircraft origin.

At 60 Hz, equal 40 m/s approaches with 0.84 and 2.53 m/s contact samples produced 5.76 and 12.50 mm peak compression. At 30 Hz those peaks were 5.45 and 11.82 mm. At 120 Hz both matched 60 Hz to two decimals. Event strengths were 0.383 and 0.830. Previously both were 0.687 with post-contact vertical speed at zero. A continuously sampled 5 m/s² deceleration produced forward motion. Paused time held the pose and time reversal cleared it. The 24 corners of the permitted eye box across three landscape aspect ratios retained the reference gauge in frame and kept the windshield arch outside the near clip. These are numerical regression checks, not pilot measurements.

A separate geometric check used a constant 20° left bank at 60 Hz for 2 s with heading rate −9.81 tan(bank) / speed and load 1 / cos(bank). At 40, 70 and 95 m/s, the old 13 s⁻¹ eye filter lagged the nominal prop, jet and Concorde seat anchors by 2.59, 15.88 and 60.51 mm. With seat-relative motion, the same coordinated turn gives all three 0.58 mm vertical displacement from load. This is a mathematical camera test with the fixture anchors from camera-visibility.mjs.

For sound, I compared the controlled offline browser render with identical inputs. The stereo effect is subtle. The tonal motor still dominates, with a little width and a duller contact. This is synthetic sound design. The two fixed cabin reflections are a low-cost approximation, with no geometric acoustic tracing or measured airframe response.

| 4 s stereo fixture | Before | Candidate |
|---|---:|---:|
| RMS | 0.02926 | 0.02997 |
| Side RMS, (L−R)/2 | 0 | 0.00212 |
| Peak magnitude | 0.11277 | 0.11800 |
| Persistent graph nodes | 48 | 53 |
| Continuous sound sources | 15 | 15 |
| Contact events | 1 | 1 |
| Individual runway joint events | 10 | 8 |

A repeat render matched all but 54 of 192,000 signed 16-bit sample values, with a maximum difference of one quantization step. The offline graph schedules the whole sequence before rendering. The 12-voice cap also applies in that mode. Event counts describe emitted requests, not simultaneous voices in live play. The main crash, mute, reset and terrain priority checks still pass. No music, sampled library, live network call or flight law was added.

### Reproduce from engine root

Run the following commands with Playwright and its Chromium available. Set CHROMIUM_BINARY for a separate Chromium installation. For a baseline, run the same audio fixture in a source tree with the original flight-audio module and set BEFORE=1.

```sh
node tests/pilot-head.mjs
node tests/camera-contracts.mjs
node tests/camera-visibility.mjs
node tests/runway-view-contract.mjs
node tests/terrain-warning-audio.mjs
node source-v19/test-flight-audio.mjs
node tests/pilot-audio.cjs pilot.wav
```

## Independent review of the integrated candidate

I compared the first seven browser frames of rainy Leknes final at 100 ms simulation intervals, the three Helle departure pairs, both four-second audio controls and the underlying traces. Positions, speeds and timestamps match across the approach. The camera response and upstream touch layout changed, so the comparison controls aircraft pose and input, while screen pixels can move. At column 740 in the 960 × 480 captures, searching downward from row 20 for the first mean RGB below 95 locates the top of the arch. Its rows changed from 64, 64, 62, 58, 51, 45, 39 to 64, 65, 65, 65, 65, 65, 65. That is a reduction in apparent movement of the cockpit against the seated eye from 25 px to 1 px through a pitch correction. The runway stays visible.

Both audio controls still sound predominantly like a sustained propeller buzz, with a short low thump near two seconds. Independent stereo PCM analysis confirms side RMS of zero and 0.00212 respectively. The comparison used mono listening copies and the original stereo files for numerical checks. I reran the seat, visibility, water and terrain-warning contracts. No sustained hardware frame-rate or real-pilot handling claim follows from these results.

| Area | Candidate /10 | Evidence and remaining check |
|---|---:|---|
| Photorealism | 3 | The aircraft nose remains flat white against the dark instrument panel at 189 ft. Verify diffuse falloff on the actual cowl. |
| Visual fidelity | 4 | HUD figures are clear. The three analog dial scales remain indistinct at 960 × 480. Test anisotropic filtering on those faces. |
| Lighting | 4 | At 2 kt a nearly white patch still dominates the right runway edge. Check sky and panel luminance at that same heading. |
| Materials/Textures | 4 | The wet runway has a more varied reflection. The plain blue arch still reads like a uniform plastic tube. Check roughness under side light. |
| Environmental detail | 4 | Identical gable shapes and sparse ground contact remain on final. Check shadows under near buildings against the terrain. |
| VFX | 4 | The 164–165 simulated beads are subtle at this resolution. These seven samples precede the sweep. Check clearing and droplet visibility separately. |
| Animation | 5 | Cockpit drift fell to 1 px. Contact response varies with sink. This sample gives no evidence of improved live character acting. |
| Physics | 6 | The same 73–76 kt approach and measured sink inputs are preserved. A camera spring cannot validate actual landing-gear dynamics. |
| Sound design | 4 | Measured stereo width and distinct impact strengths improve the response. Compare prop and wind spectra against a real cabin before raising this. |
| Immersion | 5 | The panel stays attached to the aircraft and the gauges remain visible. The scene still lacks cabin reflections and convincing ground activity. |
| Gameplay feel | 5 | Moving the flap button off the airspeed dial helps. The grouped touch controls need a physical device test during a crosswind correction. |
| Art direction consistency | 6 | Gray coastal light is coherent. The bright arc left of the runway draws attention away from the threshold. Confirm solar angle and visibility. |
| Performance/stability | 4 | The first three runway draws used 134/134/134 calls before and 133/134/134 after. Six warm approach samples give median JS frame submission of 175 and 87 ms, while median PNG capture rose from 25.1 to 26.7 s on the loaded software renderer. Repeat on isolated hardware. |
| Overall wow factor | 4 | Camera stability is convincing in motion, but simple terrain edges, repetitive buildings and a thin motor sound still dominate the impression. |

### Independent slow-film regression

With Chromium 143, I intercepted local requests to the standalone offline-film fixture and delayed the approved MP4 response by 17.2 seconds. I opened the player by touch and tapped Pause after 350 ms while readyState was 0. After another 15.4 seconds the original player had closed, cleared its source and emitted an error despite the pause. The revised player remained paused with the source attached and zero completion events. I waited another 2.05 seconds, tapped Play and observed playback past 0.20 seconds, readyState 4, duration 11.861111 seconds and no spurious completion. This exercises a slow start in the player, separately from campaign save and caption tests. The original MP4 already places its metadata at byte 36 before media data at byte 13460, so no re-encode or lower-quality substitute was needed.
