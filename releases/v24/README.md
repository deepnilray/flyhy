# V24 · Helle briefing review

Choose the **Helle airport** departure and select **BRIEFING** before flight. Use Medium or higher to view the skinned actors. This branch extends V23. Shared game bundles and the new [briefing choreography](../../runtime-v23/briefing-motion.js) live in runtime-v23 so the aircraft, physics, environment and map data are reused.

## What's different

The opening camera follows the pilot walking to the instructor. A second view frames the mechanic, followed by an address to the player. Shots use the surveyed apron as the vertical reference. The camera uses existing fallback marks if a proposed position fails the game’s apron and obstruction checks. The camera holds steady within a shot for reduced motion. On narrow screens it prioritizes the speaker.

Cast positions are solved together before gaze targets are calculated. Arriving characters look along their path, then find the other person's face. The instructor follows the pilot and turns her upper body toward the player while the feet keep their stance. Only the designated speaker receives mouth cues. Jaw shape and eyebrow emphasis follow approximate vowel groups and punctuation in the briefing text. There is no recorded dialogue synchronization. Low detail and remote characters retain simplified rigs.

The briefing holds its clock until the four detailed rigs have loaded or failed. Skip remains available. After a 12-second timeout, actors still waiting use their fallback for this playthrough to prevent mid-step swaps. Replay rechecks them. The flight and story controls are unchanged.

## Reproduction

Run `python3 releases/v24/check.py` from the project root, then open the printed local URL. Append `?portrait` for 9:16 camera geometry. The test server exposes the local bundle's internal functions solely on an in-memory diagnostic route. Run the V23 eight-character checks separately with `python3 releases/v23/check.py`.

The integration test checks the briefing at 30 Hz on the actual apron, including actor spacing, stance yaw, minimum sampled sole height, speaker position, mouth response and playback controls. It uses the loaded rigs and a simulated late load. The framing check projects the speaker's head and does not test occlusion. These are software checks and do not establish real-phone performance or production animation parity.
