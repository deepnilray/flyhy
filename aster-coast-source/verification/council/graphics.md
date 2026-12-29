# Graphics and cinematography review

I reviewed the touch-profile campaign's AC-07 takeoff and rollout, the Citation approach over the fjord, browser traces and the matched sequences below. Grades use a commercial flight simulator and live-action aerial photography as the reference. Ten would require consistently convincing results under changing light, distance, motion and weather. Scores describe the observed sample, not the whole campaign.

## Reference checks

- [Real Lofoten airport imagery](https://www.ufsoo.com/airport/lkn/) shows the runway and apron as a single connected environment, with different paving ages. The game apron and shoulder change colour abruptly. Blend their transitions with the same local-space substrate where they meet.
- The [Airfield Marking Handbook, §4.2.2](https://www.icao.int/sites/default/files/sp-files/SAM/Documents/2012/VISUALAIDS.11/Airfield%20Marking%20Handbook.pdf#page=50) describes rubber concentrated in touchdown zones. Preserve centreline contrast. Use a broken footprint aligned to each threshold, independently from either prevailing view direction.
- [Brent Burley’s measured-material study](https://www.disneyanimation.com/publications/physically-based-shading-at-disney/) informed the decision to vary specular response alongside substrate colour. The coefficients here are artistic approximations. No Lofoten BRDF measurement is available.
- [American Cinematographer’s aerial photography interview](https://theasc.com/article/top-gun-maverick/) highlights close-focus cockpit photography. At this preset the AC-07 dial outlines read better than their markings. Preserve cockpit silhouettes and improve their texture sampling independently of the sky.

## Baseline observations

The maritime AC-07 rollout has an unbroken bright right shoulder, two soft parallel ribbons near the centreline and a shadowless, nearly uniform verge. The equally crisp stripes remain bright through the touchdown area. In the 25 ft lift-off frame the wet runway looks like a sheet of plastic. Red hangars recede without contact shadows. Deep navy cockpit blacks swallow the bezel relief. The windshield specks do not establish glass thickness. The snowy Citation approach at 252 ft shows striped water ridges, an angular shoreline, low-frequency cloud shading and similarly soft mountain and cockpit edges. The sky gradient, restrained haze and the distinct silhouettes of both aircraft are worth preserving.

The supplied baseline browser traces reached day completion twice in the prop and five times in the jet. The AC-07 letters receipt records 1.37 m/s sink and the jet 1.88 m/s. Accelerated control replay verifies the event sequence, not human handling or real-time throughput. The 1000 × 480 captures show readily legible speed and climb data at this touch profile, with some labels lost inside the cockpit.

## Decision

More texture resolution alone would repeat the same tile over the whole strip. A second reflection pass would cost fill rate and leave the rubber overlay sorting separately. Use one airport-local packed history texture for asphalt, markings and shoulders, with material-specific responses and the existing grain normal map. Keep the centreline geometry, contact plane, atmosphere, flight model, camera and film assets intact.

### Initial scorecard

| Category | Baseline /10 | Evidence and action |
|---|---:|---|
| Photorealism | 4 | Broad tonal bands on flat ground. Vary substrate response at metre and runway scales. |
| Visual fidelity | 4 | Visible stair steps on the edge stripe and windshield. Preserve anisotropic filtering at grazing angles. |
| Lighting | 5 | Strong directional cue from the right, yet no interruptions to the bright strip. Couple roughness to drainage. |
| Materials/Textures | 3 | Repetitive clean markings and flat tarmac. Put wear into the material. |
| Environmental detail | 4 | Sparse verge and low contact contrast under the hangar row. Bake footings into the verge. |
| VFX | 4 | Snowy approach water shows parallel bands. Vary crest spacing with a slower nonparallel swell. |
| Animation | 4 | Functional moving instruments, hard-to-read needles at this preset. Improve dial sampling. |
| Physics | 5 | Two distinct sink rates and rolling stops. More touchdown cases under crosswind needed. |
| Sound design | 3 | A dominant sustained motor buzz masks incidental sounds. Improve the separate contact and cabin layers. |
| Immersion | 4 | Strong location silhouette, abrupt transitions from pavement to grass. Restore shared surface breakup. |
| Gameplay feel | 5 | Functional touch controls and clear brake cue. Test pilot limits assessment of stick response. |
| Art direction consistency | 6 | Unified muted palette. Bring cockpit edges closer to the landscape's softer shading. |
| Performance/stability | 4 | Seven completed browser legs, no real-time frame budget established. Reduce overdraw at touchdown. |
| Overall wow factor | 4 | Fjord geography reads at altitude. Foreground runway weakens the reveal. |

## Material regression checks

Both procedural airport assemblies were built from the original and candidate source. Counting mesh nodes before culling gives 15 → 14 at Helle and 13 → 12 at Leknes. The deleted transparent rubber plane rendered over the centre of each strip. At both airports, asphalt, edge shoulder and paint share one 128 × 512 RGBA mask through the existing roughness sampler. The former three shared 128 × 128 roughness tiles are gone. That saves 192 KiB of base textures before mip levels across both airports. It also removes the analytic signed-base power and the two per-fragment noise functions on the asphalt path. The previous signed-base power could be undefined on some drivers.

The red channel models aggregate, green dry roughness, blue rubber, alpha drainage. I verified a common sampler and coordinate scale on the three materials and inspected all 65,536 texels per field. Peak rubber strength 55–130 m beyond the threshold at 1.3–2.1 m lateral offset is 0.88 and 0.90 respectively. Midfield maxima in the same wheel paths are 0.13 and 0.14. Rubber is zero beyond 4 m from centre. The retained-water channel exceeds 0.70 on 9.8% and 11.6% of the asphalt texels. These are shader inputs, not measured physical quantities. The film affects appearance only.


I listened to both four-second controlled motor samples rendered through OfflineAudioContext. A quick pitched rise, falling sustained engine note and a single short bump near halfway carry across both renders. On mono playback the difference is small. The candidate adds measurable stereo energy, but the controlled excerpt cannot establish live spatial response in a bank or a landing. I would keep a score of 3/10 for this sample.

### Reproducing the runway pair

Use the same Chromium executable, fresh profile and Playwright for each checkout. Run from the engine directory. This makes a disposable variation of the campaign runner using its existing private test clock, touch start and feedback pilot. No production overrides are installed. Supply the repository's campaign runner and pilot to the baseline checkout as test fixtures if absent.

```sh
sed '/  await boot(false);await image/,$d' tests/campaign-browser.cjs > .runway-check.cjs
cat >> .runway-check.cjs <<'JS'
 await boot(false)
 await start('opening')
 await tap('.offline-skip')
 await wait(()=>engineRebuildStatus().running)
 await p.evaluate(()=>window.testFly())
 result.graphics=[]
 for(const dt of [.25,3,3]){
   const state=await advance(dt,true)
   const info=await p.evaluate(()=>{
     const {calls,triangles}=engineRebuildStatus().renderer
     return {calls,triangles}
   })
   result.graphics.push({state,info})
   await image('departure-'+(result.graphics.length-1))
 }
 assert.deepEqual(result.errors,[])
 }finally{write();await browser?.close();await server?.close()}
})()
JS
node .runway-check.cjs runway-check
rm .runway-check.cjs
```

The third advance stops early on the switch to taxi. At tick 15 the aircraft is parked, its throttle is zero and its vertical speed reads −84 ft/min. The parking indication and speed disagree during settling. This cockpit detail needs a separate ground-state check. No metric here is a frame-rate measurement.

## Independent candidate review

I examined the shared Chromium output for Day 1 at ticks 15, 195 and 210 and the rainy Leknes approach at each of seven consecutive 100 ms samples from 0.1 to 0.7 s. I also listened to short mono excerpts from the live recorded browser stream and the controlled touchdown pair. This review used the captured browser runs. I did not launch a separate GPU session. These samples predate the parked readout correction. They do not reach the wiper trigger. The candidate includes newer Android controls, trim and attitude indicators, so whole-screen differences include upstream interface changes.

### Measured comparisons

* The paired approach has exactly matching x, y and z at every recorded instant. The camera changes by design. At column 710 in the 960 × 480 captures, the top of the dark blue windshield arch moves through rows 64, 64, 63, 58, 52, 45, 41 in the original, versus row 65 in every candidate sample. To repeat, scan the first 120 rows for the first pixel where red is below 80 and blue exceeds red by over 25 on the 8-bit scale. The new seat-relative view keeps the arch stable while the horizon moves. The earlier framing moved the arch 23 px in 0.6 seconds, enough to distract while sighting the runway.
* All three runway state objects matched. The renderer reported 134, 134, 134 calls and 191,575 triangles each time before. The candidate reported 133, 134, 134 calls and 191,319, 191,787, 191,811 triangles. The wet pane consumes the one draw saved at the runway in the last two samples. The change in runway colour is subtle. In the foreground rectangle x 190–359 and y 337–443 at tick 210, the RGB mean moved from 40.87 to 39.00 on an 8-bit scale. The bright shoulder still reads as a nearly continuous reflection.
* After dropping the first cold frame, median JavaScript frame submission was 175.0 ms before and 86.7 ms after. Median screenshot wall time was 25.11 s and 26.67 s. Six paired intervals on a contended software renderer cannot establish an FPS gain. Both error arrays were empty. Test sustained frame intervals on the intended physical device before making a minimum-spec claim.

### Candidate scorecard

| Category | Candidate /10 | Evidence and corrective test |
|---|---:|---|
| Photorealism | 4 | At 189 ft the standalone houses have little contact contrast. Test small footprint occlusion under the closest row before increasing texture resolution. |
| Visual fidelity | 4 | The right windshield frame edge and dial numbers still alias on Low. Compare a cockpit-only sampling improvement at fixed total pixel cost. |
| Lighting | 5 | Direction remains legible while the right-side reflection still looks uninterrupted. Compare material roughness under a dry and wet low sun. |
| Materials/Textures | 4 | The broad centre bands are less regular in the matched runway pair. Keep the shared field, then check the change from paint to shoulder at walking speed. |
| Environmental detail | 4 | Repeated windows, bare road edges and empty verges dominate the close final. Compare sparse service features against local airport photographs. |
| VFX | 4 | The candidate records 164–165 beads, but only a few resolve at this scale. Check glint visibility against the sky without increasing density or obscuring the strip. |
| Animation | 5 | The measured arch drift is removed. Test head travel through a sustained high-bank recovery. No live acting was assessed in these frames. |
| Physics | 5 | Identical sampled trajectories and runway states preserve the prior handling. Compare crosswind arrivals with independently measured performance before raising the grade. |
| Sound design | 3 | Both browser excerpts are dominated by a pitched drone. Compare the cabin response during an actual throttle cut with stereo monitoring. |
| Immersion | 5 | Holding the dashboard in the seat frame improves pitching transitions. Retest close approaches with the rainbow absent to assess distant contrast independently. |
| Gameplay feel | 5 | The warning and runway remain available throughout the short sequence. Measure touch-to-display delay with continuous presentation. |
| Art direction consistency | 6 | The cold coastal palette is coherent. The rainbow remains prominent on final, so check sun and observer geometry before adjusting its intensity. |
| Performance/stability | 4 | The extra wet pass fits the baseline runway draw count. Readback and sparse sampling prevent a real-time or thermal assessment. |
| Overall wow factor | 4 | The seat view is steadier and the material is more plausible, but the building silhouettes and empty roads still read as a model town. |
