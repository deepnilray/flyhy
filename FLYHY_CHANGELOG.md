# Engineering changelog
- V37 baseline `67e84c0`, [PR #2](https://github.com/deepnilray/flyhy/pull/2) merged and verified on Pages; [V37](releases/RELEASE_V37.md).
- FLY-001: startup dependency error recovery, commit `7a4006e728cf31391385bbd87fe028375853d64a`, [PR #3](https://github.com/deepnilray/flyhy/pull/3), merge `77bb4bf8a4310764dd25939360adf0f1a9efc7d7`. Verified live with injected failure and successful retry. No flight changes.
- FLY-002: V38 measured terrain title and loading redesign tested, independent review PASS. [PR #4](https://github.com/deepnilray/flyhy/pull/4) merged `5e2feb75b6f57489170116bd2bb535eb7b480c02`; actual public V38 startup verified WebGL2, parked, 954 tiles.
- FLY-003: V39 campaign save ownership, stale write guard, cross-tab sync. [PR #5](https://github.com/deepnilray/flyhy/pull/5) merged `13ed63eb2378d6d2af142d00dd4e9bc6d4b25742`; eight integrated regression cases passed, exact app and actual public 3D startup verified.
- FLY-004: V40 geometry-based chart dock; independently reviewed 15 actual viewport/mode cases; [PR #6](https://github.com/deepnilray/flyhy/pull/6) merged `90da6e187dfdb21200ab2d1c6e39a2d7f2369f5d`, exact public 3D 275 control samples passed.
- FLY-009: V41 exact named target, adaptive route chart, LOCAL context. [PR #7](https://github.com/deepnilray/flyhy/pull/7) merged `15a302925ebbf924719a844088cda49831dd5c6f`; integrated save and campaign chart, actual public 3D route and LOCAL verified.
- FLY-005: V42 valid approach terrain warning correction, independently approved; integrated safety matrix PASS, deployment pending.
