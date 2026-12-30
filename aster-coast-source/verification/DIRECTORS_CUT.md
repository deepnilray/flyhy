# The Last Light • voiced cutscenes

## Run the story

Serve the repository root on localhost. Open / for the original Flyhy page or /aster-coast/ for the rebuilt campaign. Choose Story. The original page loads the story modules from aster-coast-source and the films from aster-coast/cinematics. Keep both paths available. Free Flight bypasses story films.

In Aster Coast, the first launch plays the approved Ingrid briefing alone. Skipping it or losing the file leads directly to its story summary. Pencil is reserved for repeat departures and the original Flyhy homepage.

The runtime uses local H.264/AAC files and needs no generation service. Interactive dialogue panels stay text-based. Each new film has English open captions. The separate reunion has a switchable English track. A failed transfer in Aster Coast shows the transcript. A failed transfer on the original page returns to its camera briefing.

## Audit

The original homepage invoked its camera sequence only on the first attempt. It could continue straight to the aircraft when the renderer or camera was unavailable. The Aster Coast code gated each leg on a conversation, but the standalone opening was disabled. The only registered movie was the final reunion. The day-four call and day-five exchange were separate work prints.

The review revision starts a local film on every story departure including retries. The two interfaces then return to their own briefings. The Aster Coast dialogue retains the eight choices, associated callbacks and old saves. A movie download error there reveals the new lines in text before the interactive scene. On the legacy homepage, a video error returns to the legacy camera briefing. Skip and Back remain available. The arrival films play at handover. The hall and reunion stay after the final return.

| Leg | Departure | Arrival |
|---|---|---|
| letters-1 | Ingrid briefing on first launch, 01 Pencil on retries | 02 The post |
| cooler-1 | 03 Yellow tape | 04 Two cups |
| classroom-1 | 05 Two seats | 06 Yellow wings |
| catch-1 | 07 The buyer | 08 The cost, including the earlier phone call |
| ferry-1 | 09 The watch | 10 On the record, including the earlier Elias exchange |
| repair-1 | 11 Forty-seven | 12 The line |
| harbour-1 | 13 The list | 14 Outside arrivals |
| harbour-2 | 15 The return | 16 The signature |

17 A light above the door leads to the existing seat choice and recorded reunion. The 4m44s review reel shows the films in sequence. Interactive dialogue and flying are only in the game.

## Story and performance

Trygve still has to own the report he signed. His father still gets to decide how to receive him. The blank roster, the fast clock in Signe’s office and the carbon copy show three different ways people keep time and keep records. The pen comes back just before the roster is signed in ink. Leave the final coffee conversation unscored. The sound of the cup is enough.

One further suggestion for a later recording session is to have Anders start to correct the time on Signe’s clock, then put his hand back in his pocket. Save that gesture for after the player has learned who set the clock. No line needs to explain it.


## What is voiced

The 17 films add 55 synthesized lines across 11 speaking roles. The dialogue in the interactive panels between films remains text. Three earlier recordings remain in the cut, with four lines on the day-four call, five in the day-five exchange and four over coffee. Their voices differ slightly from the new cast. The score ducks under speech. The telephone cuts are band-limited.

The renderer uses the original skinned characters. It matches donor geometry, skin weights, indices, normals and UVs before adding the native mouth shapes. The 46 on-camera lines use 14 speech shapes driven by timed English phonemes and recording levels. Nine lines come from off camera. The visible character listens in those shots. The final held reaction in On the record is silent. Brows, gaze, blinks, head angle, shoulders and smiles have separate cues for each shot. The new material runs at 24 fps. The game retains the reunion at 36 fps, with the original audio stream and 226 frames of restored mouth animation.

## Verification

Run npm ci, npm test and npm run build from aster-coast-source. The browser checks below also require playwright-core in the Node resolution path and an H.264-capable Chromium executable in CHROMIUM_BINARY. Run the Vite dev server at localhost port 8112, and serve the repository root separately at port 8045. Use a clean browser profile for each test.

    node tests/day1-film-browser.cjs http://127.0.0.1:8045/aster-coast/ day1.json
    node tests/directors-cut-ui.cjs http://127.0.0.1:8112/tests/offline-story-ui-fixture.html ui.json
    node tests/reunion-film-browser.cjs http://127.0.0.1:8112/tests/offline-story-ui-fixture.html reunion.json
    node tests/legacy-directors-cut.cjs http://127.0.0.1:8045/
    node tests/directors-cut.cjs http://127.0.0.1:8045/aster-coast/ flight

The checks use saved campaign states, accelerated playback and mobile touch emulation. The media tests establish decoding and sequencing. They cannot establish subjective voice continuity, precise lip motion in every frame, device-specific GPU performance or completion of eight full flights.
