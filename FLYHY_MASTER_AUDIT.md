# Flyhy master engineering audit
Baseline: main `67e84c079d052183091b8c97d20cde7979b77b50`, V37, 2026-12-28.
Scope: owner’s master directive, civilian flight and exploration. Preserve original assets and unrelated work. One fault, one tested repair, one commit. Investigations can run in parallel; integration is serialized and independently reviewed.
## Verified baseline
- Public Pages root and `aster-v37.html` served byte-identical V37 entry and verified runtime. PR #1 and #2 are merged; see [V36](releases/RELEASE_V36.md) and [V37](releases/RELEASE_V37.md).
- Canonical distributed code is `runtime-v37/app.js`, physics/terrain chunk `chunk-Z7LI7W3I.js`, visual bundle and `mobile-cockpit.js`; no unbundled current source/build manifest or tracked build workflow was found. Legacy code and release assets remain available.
- Actual V37 mobile-emulated cockpit and WebGL2 terrain: simulated 16-fragment-sampler cap, terrain 4 samplers, max 9 across linked programs, 954/954 surveyed tiles, no missing known tile. Four landscape sizes tested. Physical Android performance and full campaign end-to-end remain unverified.
- User supplied hardware screenshots showing V34 missing terrain and map overlap; V35–37 fixed the reproduced shader/layout causes. On-screen FPS in user screenshot 28–30 on Low; not a comparable benchmark to software WebGL.
## First confirmed fault register
See [FLYHY_KNOWN_ISSUES](FLYHY_KNOWN_ISSUES.md). Only reproduced faults are marked confirmed; remaining theories are not claims. Current priority: startup deadlock, lost campaign progress, chart input interference, approach warnings, exact approved walking, then physical units and wider world audit.
## Test policy
Use actual named entry and commit; save inputs, environment, before/after, independent review, exact source hash. No production save modification during testing. Standalone browser emulation is not physical-device certification.
