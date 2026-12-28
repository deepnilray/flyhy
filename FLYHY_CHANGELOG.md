# Engineering changelog
- V37 baseline `67e84c0`, [PR #2](https://github.com/deepnilray/flyhy/pull/2) merged and verified on Pages; [V37](releases/RELEASE_V37.md).
- FLY-001: startup dependency error recovery, commit `7a4006e728cf31391385bbd87fe028375853d64a`, [PR #3](https://github.com/deepnilray/flyhy/pull/3), merge `77bb4bf8a4310764dd25939360adf0f1a9efc7d7`. Verified live with injected failure and successful retry. No flight changes.
- FLY-002: V38 measured terrain title and loading redesign tested, independent review PASS. [PR #4](https://github.com/deepnilray/flyhy/pull/4) merged `5e2feb75b6f57489170116bd2bb535eb7b480c02`; actual public V38 startup verified WebGL2, parked, 954 tiles.
- FLY-003: V39 campaign save ownership, stale write guard, cross-tab sync. Independently reviewed; pending deployment verification.
