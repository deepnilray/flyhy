# Flyhy V23 — First Light

Review branch based on V21 commit 237a9208. Run `python3 -m http.server 8080 --bind 127.0.0.1` in the repository and open the root page. V21 remains available at `aster-v21.html`. Keep both runtime directories. V23 references existing shared Three.js, asset manifest and map modules inside runtime-v21. The new geo modules hold immutable, content-addressed portions of the packed data.

## Where to look

* Select **First Light** for a clear golden winter pass on the west face of Higravtind. It uses free flight, keeps the aircraft and flight controls, and leaves the standard High ridge start available. The Higravtind start is also in the departure menu. A menu preset is available through `?look=first-light`.
* Select the Helle airport start and **Airport briefing** at Medium or above for the full airport rigs. Low and distant characters retain their simplified representations. The opening loading loop uses the corrected V22 radio sequence (frames 37–82). It is a film. Airport and story characters use real-time animation.
* Terrain stays on the existing Flyhy elevation dataset. The regional 10 m dataset has a finer, roughly 5 m summit patch. The 2 m normal texture affects shading only. Medium and capable higher tiers use surveyed normals for winter relief. Snow retention combines slope, wind, shelter and rock detail. The materials, atmospheric colour, water and mist are artistic approximations.
* The updated rigs use shoulder and spine counter-motion, hand articulation, directed gaze, stance weighting and timed turns. The three walking roles use a fitted stride, ankle targets and sole samples. Rig-specific facial animation depends on the source mesh. Existing story, camera choices, aircraft models and cockpit assets remain in place.

## Checks

Run `python3 releases/v23/check.py` from the repository and open its printed loopback address. This adds named exports to a test-only response from the shipped visual module. Updating the bundle may require remapping those exports. It does not edit production files.

[Motion results](motion.json) cover 211 samples per cast member at 30 Hz, eight rigs, 12 arm and leg joints each. The test switches from listening to speaking after 4.35 s. Arm ranges are maximum angular excursions from the initial orientation. The largest single sample change was 15.70 degrees at the traveler's left calf. The maximum straight planted-ankle drift between consecutive samples was below 0.001 m. Drift excludes turns and is not a visual guarantee of every shoe contact. [Radio measurements](radio.json) come from the V22 rendered checkpoint.

The flight regression reproduced nine accessible baseline trajectories. Six 20 s no-input runs across three airframes and both physics settings stayed airborne with a minimum sampled clearance of 103.5 game metres. The self-contained HTML launched the Higravtind flight using Chromium software WebGL2 at Medium without external asset requests. This is functional testing. Real-phone speed, every possible camera and dialogue combination, and parity with the reference footage or a commercial shooter remain unverified. The [V21 effect audit](../Flyhy_V21_413_Effect_Audit.csv) is historical.

## Data

Kartverket NHM DTM, CC BY 4.0, as adapted for Flyhy. See [terrain provenance](../FULL_TERRAIN_PROVENANCE.md), [native normals](../../winter-assets/HIGRAVTIND_NATIVE_NORMALS.json), [CMU walk notice](../CMU_Apron_Walk_Notice.md), and [character credits](../../assets/characters/). No commercial shooter code, animation clips or assets were added. This is a civilian game. Do not use it for navigation.
