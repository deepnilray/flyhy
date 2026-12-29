# Creative direction and runtime review

The campaign's distinctive moment is the transition from following a dispatch to lining up a tiny runway within a real sound. Protect runway readability, horizon continuity and input latency first. In the Low cockpit, the largest gap is the transition from a good mountain silhouette to near-ground objects that appear unconnected to the soil. A denser effects layer would not resolve the missing scale cues.

## Evidence and limits

I inspected the Chromium 143 browser captures at 1000 × 480 CSS pixels, forced Low with touch and 4 GB browser signals. The campaign driver advances the actual session clock and controls, painting milestones. The two AC-07 deliveries covered 64.40 and 52.00 km with 1.37 and 0.84 m/s touchdown sink. The five J-12 receipts included maritime, overcast, snow and rain. Day 3 recorded optional waypoint 3. Their sink rates ranged from 1.87 to 2.53 m/s. The first prop run stopped on a driver assertion for a missing explicit jet mode after its second delivery. Its failure screenshot shows a jet rolling at 69 kt, so it cannot establish a failed landing. The separate jet run verified a resumed handover. Touch logs record Back, skip, power, pause, resume, reset and return to menu. These seven receipts cover five distinct legs. This sample alone cannot establish completion of all eight.

A 60 Hz simulation tick is independent of the display rate. The accelerated campaign logs and a browser memory override cannot certify a physical 4 GB device. Existing low-tier terrain work already tests individual tile bounds and caps its scratch buffers. Frustum tests do not establish hidden-surface removal behind a ridge. Reject any visibility scheme that drops an untested silhouette during an abrupt turn.

## Baseline scores

Scores use current high-end simulation as the reference, including on Low. Single-frame evidence has limited weight for motion. A 10 requires an outstanding result demonstrated in motion.

| Category | /10 | Observation and acceptance test |
|---|---:|---|
| Photorealism | 3 | Day 5 Leknes buildings read as colored blocks on a single dark field. Test restrained ground contact and roof-to-wall separation from 1.4 km. |
| Visual fidelity | 4 | Day 1 rollout shows a stair-stepped right pavement edge while HUD text stays crisp. Check edge stability through several approaching frames at the same buffer size. |
| Lighting | 4 | Day 1 glare gives useful heading cues but becomes an almost continuous strip beside the runway. Keep markings legible across wet and dry views. |
| Materials/Textures | 3 | Smooth dark grass, roofs and runway lack convincing differences in surface scale. Test directional paint and asphalt response at the same exposure. |
| Environmental detail | 3 | Day 1 final shows sparse featureless verges and isolated buildings. Compare field boundaries and service paths to the airport reference. |
| VFX | 3 | Day 4 water repeats evenly spaced parallel ridges up to the shore. Break the periodicity with a second wind direction and compare horizon shimmer. |
| Animation | 4 | The AC-07 instrument needles and view change between takeoff and approach. Check continuous movement, wheel contact and rebound before awarding a higher score. |
| Physics | 6 | Touchdowns, rollout and braking are recorded separately. The parked map capture shows 0 kt with −84 ft/min. Verify settling after spawn before judging vertical speed. |
| Sound design | 4 | The four-second prop sample is dominated by a sustained pitched buzz. Compare engine, windscreen and runway transients at fixed RPM and an identical listener pose. |
| Immersion | 4 | Weather and geographic scale support the route, but the Day 1 production transcript interrupts visual continuity. Retain the honest placeholder until film delivery. |
| Gameplay feel | 5 | The rollout cue correctly asks for continued braking. Check touch-to-frame latency during rotation under sustained rendering. |
| Art direction consistency | 6 | The subdued dispatch palette and overcast coast agree. The conspicuous saturated low rainbow over Day 5 draws focus from the destination. Check its placement against sun direction. |
| Performance/stability | 3 | No page errors logged in the seven receipts. The test draws selected frames and cannot establish sustained delivery on weak hardware. Measure frame intervals during final approach with readback disabled. |
| Overall wow factor | 4 | The fjord entrance on Day 4 is the strongest reveal. The repeating water pattern undermines it. Retest that same angle after any change. |

## Comparison references

- [Avinor's Leknes runway photograph, cover](https://om.avinor.no/siteassets/om-avinor/barekraft/pfas-lufthavn-rapporterillustrasjoner/pfas-supplerende-rapporter/2016-leknes-undersokelser-av-pfas-i-jord-vann-og-biota.pdf#page=1) documents grass, agricultural fields, scattered structures and mountains in distinct distance bands. I used the indexed image description for this comparison.
- [Microsoft Flight Simulator 2024 development overview](https://news.xbox.com/en-us/2024/09/19/microsoft-flight-simulator-2024-preview/) sets a useful qualitative target for ground detail that agrees with wheel behavior.
- [Browser rendering performance](https://web.dev/articles/rendering-performance) distinguishes a 16.7 ms display interval at 60 Hz from the amount available to application code.

## Guarded changes

I rejected reducing forecast frequency and caching across ticks. Both can miss narrow obstacles or changes in the active terrain sampler. Instead, the AC-07 reuses the four just-tested airframe heights only for forecast time zero, evaluates each projected bound once, defers runway-local coordinates until near contact and stops on the first decisive hazard. The same seven points and 49 time positions remain available over six seconds. A mild caution continues scanning for more serious hazards. No terrain sample or solver state is shared between flights.

The campaign tick now reads the current leg directly. It builds the full narrative for touchdown and handover, avoiding story formatting during steady flight. Unvisited waypoints still use live terrain heights. All receipt and failure checks remain active.

Run from the candidate source directory with the previous source tree as the argument.

```sh
node verification/council/compare-clearance.mjs /path/to/baseline/aster-coast-source --missions
node tests/campaign-checkpoints.mjs
```

The deterministic comparison substitutes solver outputs at the bridge boundary and checks the complete returned state for equality. All 12,000 samples matched. The test covered 4,615 clear, 2,764 pull-up warnings, 1,431 terrain cautions, 1,000 stall warnings and 2,190 failures across four crash causes. Measured terrain calls fell from 2,001,738 to 1,960,494 (2.06%). An ordinary clear six-second forecast saves four height and four obstacle queries, 347 bounds checks and 196 runway transforms. This is CPU work avoided. No FPS claim follows from these counts. Parallel load made elapsed timings too noisy for a defensible frame-time gain. The checkpoint suite passed all eight route definitions, interrupted saves, invalid starts, rejected false landings, transaction conflicts and high-speed brake mapping.

## Audio comparison

I listened to both four-second 24 kHz stereo browser OfflineAudioContext renders. This fixture moves from 1,500 RPM in rain to touchdown at 2 s and braking at 2.5 s. The updated cabin has slight spatial separation but the sustained engine tone still dominates the transition. The reported side RMS changed from zero to 0.00212 while overall RMS shifted from 0.02926 to 0.02997. I retain 4/10. Check rain transients and rollout in a live session before judging spatial realism.

## Native and late-campaign regression

The optional mission comparison supplies each pair of campaign engines the same live 60 Hz flight stream. I compared every update result and campaign state including touchdown, braking and the credited receipt. Day 2 AC-07 overcast completed in 1,105.47 simulated seconds, 51,948.3 m, sink 0.85 m/s. Day 3 J-12 maritime completed in 870.30 simulated seconds, 72,532.8 m, sink 1.88 m/s with optional beacon 3. The native harness uses the verified measured-height adapter. The browser uses the renderer's surface adapter, so tiny differences between the two independent flights do not imply differences between campaign engines on identical input.

I also inspected the continued browser run's final three J-12 approaches and receipts. Repair, outbound Harbour and return Harbour recorded 1.87, 1.88 and 2.06 m/s respectively. The second Day 7 handover resumed after interruption. The reunion frame shows both characters at the table with the film controls present. Across the two jet runs all eight distinct receipts are accounted for. The return into Helle at 1.7 km exposes straight stair steps on the left shoreline. Check the water mask against the measured coast from that position before increasing water detail. Outbound at 1.3 km, Leknes buildings still have abrupt flat bases. These findings support retaining 3/10 for environmental detail.

## HUD defect and verification

The departure sequence exposed a signed zero on the vertical speed display at 2 kt taxi and a misleading −84 ft/min during initial strut settling at displayed 0 kt parked. The fix is confined to display formatting. It removes signed zero after rounding and suppresses settling only while parked at displayed zero ground speed. It leaves actual vertical velocity, the cockpit instruments, touchdown calculations and alerts untouched.

I reproduced the failing −84 reading in the HUD test before editing. The revised tests pass with frozen inputs. I also loaded both versions of the HUD into Chromium 143 using the game's HTML and fixed telemetry in a DOM-only comparison. In order, parked, taxi, airborne descent and moving rollout displayed `−84 / −0 / −1,234 / 34` before and `0 / 0 / −1,234 / 34` after. The graphic capture started before this last correction.

```sh
node tests/android-controls-contracts.mjs
node tests/core-contracts.mjs
```

## Director re-score after the integration pass

I independently examined the browser recordings as all seven retained frame pairs from the rainy AC-07 approach to Leknes, three matched Helle departure pairs, telemetry, flight and film logs, and the two isolated sound renders. These are shared actual Chromium runs. I did not run a second GPU workload concurrently. The 960 × 480 approach uses Low, touch, 0.75 device scale and a manually advanced presentation clock. Only frames 00–06 are included in this review, covering 0.1 to 0.7 simulated seconds. The scripted wiper command at frame 10 falls outside this sample. The candidate also integrates upstream attitude and touch controls. A whole-frame difference would overstate the change to scenery.

The clearest improvement is the pilot's seating. Every sampled position and speed matches its counterpart. At CSS pixel column 753, scanning downward from the top of each PNG for the first pixel with Pillow grayscale below 100 identifies the top of the windscreen arch. Its row moved through 64, 64, 62, 57, 50, 44, 39 in the baseline and 64, 65, 65, 66, 66, 66, 66 in the candidate. The range fell from 25 to 2 pixels while the ground still moves relative to the pane. The cockpit no longer appears to slide out from under the pilot on this maneuver.

| Category | /10 | Finding and remaining check |
|---|---:|---|
| Photorealism | 3 | The left foreground houses still end on flat green planes in frame 06. Check contact shading against the real approach in the same light. |
| Visual fidelity | 4 | Taxi edge paint breaks into bright steps, most obvious along the left margin. Inspect coverage at grazing angles before adding more detail. |
| Lighting | 4 | A single broad white band still dominates the right runway edge at tick 210. Check wet highlights with the light moved across the runway. |
| Materials/Textures | 3 | Asphalt variation is restrained. Roof and verge response remains nearly uniform across the short approach. Compare highlight width at equal viewing distance. |
| Environmental detail | 3 | Frame 04 shows roads passing rows of buildings with little visible access or service detail. Verify pavement and driveway boundaries against source data. |
| VFX | 3 | 164–165 simulated drops are active, but only a few read distinctly at this resolution. The low rainbow remains stronger than the rain. Check their angular relation to the sun. |
| Animation | 5 | The measured arch stability improves while exterior motion remains legible. Test a crosswind flare and reversal before generalizing to all motion. |
| Physics | 6 | The matched stream agrees on position and speed, and the independent hazard regression matches 12,000 cases. That proves preservation, not independent aircraft calibration. |
| Sound design | 4 | Re-listening to the four-second samples confirms a pronounced continuous propeller buzz with a brief impact near two seconds. Check the transient on quieter approaches. |
| Immersion | 5 | The stable seat keeps the runway visible during rapid pitch change. The transcript-to-film shift still breaks visual continuity. Preserve the approved master. |
| Gameplay feel | 5 | Moving the flap control frees the airspeed dial, and the pitch and brake states are visible. Measure response to combined throttle and stick input at normal playback speed. |
| Art direction consistency | 6 | The coastal palette and use of warm light in the Helle taxi view remain coherent. Inspect rainbow saturation against the comparatively low-contrast terrain. |
| Performance/stability | 3 | No page errors in either paired sample. Very slow software readback and the short interval preclude certifying smooth flight. Repeat uninstrumented on a physical low-memory laptop. |
| Overall wow factor | 4 | The most convincing improvement is motion coherence. The uniform settlement visibly limits the wider view. Prioritize grounding structures over extra screen effects. |

At departure ticks 15, 195 and 210, baseline draws were 134 each. The candidate used 133, 134 and 134. Triangles changed from 191,575 each to 191,319, 191,787 and 191,811. The two later frames cost slightly more triangles. Excluding initial compilation, the median JavaScript frame submission across approach samples 01–06 was 174.95 ms before and 86.70 ms after. Median PNG capture took 25.11 and 26.67 seconds respectively. Contention, asynchronous rendering and screenshot readback dominate. Those numbers cannot establish a speedup or sustained FPS.

### Film reliability review

The approved 1,842,526-byte reunion MP4 already puts its movie metadata at byte 36 before the media payload at byte 13,460. Re-encoding would be unwarranted. The actual ending trace reached natural completion after pause, CC and mute toggles, then confirmed restart. The separate film test covered Back, resume, skip and permanent unavailability. The original player still allowed an outstanding buffering timeout to elapse during an intentional pause. A transient failure could become a saved error and prevent a retry. Acceptance requires an interrupted first request followed by successful playback, a pause longer than the timeout, and a permanently missing source that still reveals the exact dialogue. These scores do not assume those extra cases have passed.
