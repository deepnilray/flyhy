# Aster Coast film-first recovery checkpoint
Base: exact public ecd8807a07977bdf50e4a5691de9f90a24688376, only aster-coast-source. Apply with `python patch.py PATH_TO_EXACT_BASE` (SHA256 guards; no overwrite of modified base). All eight leg openings/arrivals, eight persistent choices, epilogue, and original narrative spine reconstructed. Story uses offline HTML transcript, local pre-rendered media manifest only, no runtime ground actors. Menu & story frozen via session suspendPresentation; flight resumes after opening. Opening player recovered from approved movement checkpoint but actual final film not included/approved; empty manifest is honest. No room stills installed (pending corrected actor/object contact). No publishing; browser QA pending at archive creation. `npm test` and `npm run test:flight`, `npm run build`, `python scripts/source-closure.py`, actual production test `node tests/offline-story-browser.cjs URL evidence.json` using CHROMIUM_BINARY. Terrain independent patch omitted, no physics alterations. No Far from Gangtok edits.

## Verified recovery
- `npm test` and `npm run test:flight` exit zero.
- Actual Android-sized 924×366 portable16 browser froze title/story session at 0 render frames, 0 RAF callbacks, 0 physics ticks; no asset or cinematic request during text-only story. Actual touch interaction selected opening response, resumed the cockpit at tick25 with no WebGL/console errors. Native/procedural ground cast remained unloaded.
- Real touch UI traversed 16 scenes and 8 immutable persistent story decisions with no DOM errors.
- Recovered test movement sample actual unmuted playback, captions toggle, skip, genuine ended event and deliberate missing-film fallback passed. This QA sample is not shipped or registered in media manifest.
- Final revised opening and corrected room films still pending; this archive is the qualified offline architecture, not a completed film-led campaign.

**MEDIA NOT REGISTERED:** this checkpoint is the approved architecture, not approved film assets or a live release. No stills or movies are installed.
