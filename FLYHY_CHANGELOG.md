# Engineering changelog
- V37 baseline `67e84c0`, [PR #2](https://github.com/deepnilray/flyhy/pull/2) merged and verified on Pages; [V37](releases/RELEASE_V37.md).
- FLY-001: startup dependency error recovery, commit `7a4006e728cf31391385bbd87fe028375853d64a`, [PR #3](https://github.com/deepnilray/flyhy/pull/3), merge `77bb4bf8a4310764dd25939360adf0f1a9efc7d7`. Verified live with injected failure and successful retry. No flight changes.
- FLY-002: V38 measured terrain title and loading redesign tested, independent review PASS. [PR #4](https://github.com/deepnilray/flyhy/pull/4) merged `5e2feb75b6f57489170116bd2bb535eb7b480c02`; actual public V38 startup verified WebGL2, parked, 954 tiles.
- FLY-003: V39 campaign save ownership, stale write guard, cross-tab sync. [PR #5](https://github.com/deepnilray/flyhy/pull/5) merged `13ed63eb2378d6d2af142d00dd4e9bc6d4b25742`; eight integrated regression cases passed, exact app and actual public 3D startup verified.
- FLY-004: V40 geometry-based chart dock; independently reviewed 15 actual viewport/mode cases; [PR #6](https://github.com/deepnilray/flyhy/pull/6) merged `90da6e187dfdb21200ab2d1c6e39a2d7f2369f5d`, exact public 3D 275 control samples passed.
- FLY-009: V41 exact named target, adaptive route chart, LOCAL context. [PR #7](https://github.com/deepnilray/flyhy/pull/7) merged `15a302925ebbf924719a844088cda49831dd5c6f`; integrated save and campaign chart, actual public 3D route and LOCAL verified.
- FLY-005: V42 valid approach terrain warning correction, independently approved; [PR #8](https://github.com/deepnilray/flyhy/pull/8) merged `dea12c813436fa6a36459def70c3c7792ebfe3b6`; 114 integrated safety cases and actual public WebGL2 startup verified.
- FLY-012: V43 clear central flight composition and edge-mounted Full controls; [PR #9](https://github.com/deepnilray/flyhy/pull/9) merged `8681ac4707fc841366aaf556a69aeb6eb0e7afa7`; integrated and live real 3D center/configuration pass.
- FLY-014: V44 bounded explicit Low resolution floor, pure wrapper preserving Auto, Medium, High. [PR #10](https://github.com/deepnilray/flyhy/pull/10) merged `c74cb85112ecb000058a0a02e801e1539751c595`; exact served app+wrapper+visual and public WebGL2 506×234 at CSS844×390 verified.
- FLY-015: V45 required 3D dynamic module failure recovery, [PR #11](https://github.com/deepnilray/flyhy/pull/11) merged `7cf25f7e612f7a6eaa30c9d2ea8a2f1da95bc038`; exact entry/loader/app and actual public interrupted→Retry→WebGL2 verified.
- FLY-013: V46 whole-model chase camera fit, split static visual assets without altering data, [PR #12](https://github.com/deepnilray/flyhy/pull/12) merge 65cb9cde8293c0acf45479bdb81a8229e10bd90f, exact public modules and airborne full HUD check PASS.
- FLY-010: V47 landed-state intent latch, independent and integrated regression PASS; [PR #13](https://github.com/deepnilray/flyhy/pull/13), merge c66d344c955ae00c2ae4921e4cab580d12ab33e0; exact 23 served files, full versioned terrain pack and actual WebGL2 verified.
- FLY-007: V48 coherent 1:1 source/physical metres, exact chart and boundary, strict legacy save migration; 10 numerical suites, 8 migration and 8 stale-save browser cases and independently tested cross-version locks/2,400 boundary steps passed. Actual local full WebGL2, 954/954 land tiles; public verification pending.

## V48 R1 · flight reliability
[Play R1](https://deepnilray.github.io/flyhy/aster-v48-r1.html) · [Pages release](https://github.com/deepnilray/flyhy/commit/8ac168d9d6559847c89d181f428b5cb9c028d61f). Separate versioned entry, based on the 1:1 V48 development build. V47 remains available at the homepage.

|Issue|Change|Source|
|---|---|---|
|FLY-020|Restore only known settings at startup|[`4ba69dc2`](https://github.com/deepnilray/flyhy/commit/4ba69dc24a02aed3bcdb347d8c76abbe2b95b82e)|
|FLY-021|Apply queued trim on the next physics tick|[`89d5230c`](https://github.com/deepnilray/flyhy/commit/89d5230cdf847e56361afeaa1350ab0a4b648068)|
|FLY-022|Keep gamepad yaw and pitch dead zones independent|[`4505f1da`](https://github.com/deepnilray/flyhy/commit/4505f1dae916d852ddc80a04ca1add48cefbf4a0)|
|FLY-023|Fit both runway thresholds in the Story route chart|[`0152e7f6`](https://github.com/deepnilray/flyhy/commit/0152e7f618cb795f92ca334bdf953b6dbe38675d)|
|FLY-024|Mark unvisited optional Story beacons on both charts|[`872c770f`](https://github.com/deepnilray/flyhy/commit/872c770ff58eee498ff94000d2fb257a80bf5a7b)|
|FLY-017|Apply full-mode angular rates in aircraft axes|[`6af1b6f9`](https://github.com/deepnilray/flyhy/commit/6af1b6f909e60fe502d68ab63db50e00bc7e1505)|
|FLY-025|Interpolate bank through the short arc|[`136dea6c`](https://github.com/deepnilray/flyhy/commit/136dea6cf8fed41ae87ba79adff13fa2c2f3b0d0)|
|FLY-026|Reject unsupported jet nose-wheel touchdowns|[`0992aad1`](https://github.com/deepnilray/flyhy/commit/0992aad1f504334de8ed23a28fd733bb357d0e6d)|
|FLY-027|Use projected contacts on graded runways in Accessible mode|[`536ec07f`](https://github.com/deepnilray/flyhy/commit/536ec07fe0e01a974643d214c5d582859e4c9b1a)|
|FLY-028|Place airport labels clear of runway and aircraft symbols|[`4ee448eb`](https://github.com/deepnilray/flyhy/commit/4ee448eb0fa9680977888fd3eb840b1ea27e919c)|
|FLY-029|Recover flight inputs from interrupted pointer capture|[`ef8ad11e`](https://github.com/deepnilray/flyhy/commit/ef8ad11e3e040df1c967d121947557a6c1bffd7c)|
|FLY-031|Resolve shared terrain and pavement assets in suffixed runtimes|[`5a2a6c36`](https://github.com/deepnilray/flyhy/commit/5a2a6c3665e41f5a033c5b5a5e62428f08618545)|
|FLY-030|Keep primary readouts visible in the pilot view|[`d1e97afe`](https://github.com/deepnilray/flyhy/commit/d1e97afe237fe8f6af44acd8b463f9c33b619e16)|

## V48 R2 · rendering and Story
[Play R2 with live counters](https://deepnilray.github.io/flyhy/aster-v48-r2.html?budget=4gb&stats=1&departure=coast&quality=low&weather=clear&light=day&route=free&aircraft=jet) · [Pages release](https://github.com/deepnilray/flyhy/commit/3b5a66596ea35c97f52a34a666bb175e6d0df94e). Preserves the original R1 files. Use Free Flight for the coastal air start.

|Issue|Change|Source|
|---|---|---|
|FLY-018|Cull terrain inside each sector against the current camera|[`5079f085`](https://github.com/deepnilray/flyhy/commit/5079f085c7193483778d033efa65ab92e5d2d624)|
|FLY-032|Reject distant terrain hidden by a continuous mountain ridge|[`230bf0e5`](https://github.com/deepnilray/flyhy/commit/230bf0e5a21a31b2fa3fd270bfa15265d3d6cee2)|
|FLY-033|Cap 3D buffer cost and retain full-resolution instruments on low-memory systems|[`fb4f9cee`](https://github.com/deepnilray/flyhy/commit/fb4f9cee710c435bc558afdf1de6dbbd06d9cf74)|
|FLY-034|Show current terrain savings and draw counts in flight|[`5af9705d`](https://github.com/deepnilray/flyhy/commit/5af9705de53cb383e0e554fd0d0eae2d948320b3)|
|FLY-019|Start Story at the pilot eye and restore the Free Flight camera on exit|[`0fa55d7c`](https://github.com/deepnilray/flyhy/commit/0fa55d7c258db981cd310950ef56dc9186e46056)|
|FLY-011|Remove the old campaign slogan from the intro|[`6c12b09d`](https://github.com/deepnilray/flyhy/commit/6c12b09d6c68b818876714a174d2498782c52018)|

## V48 R3 · streamed terrain and CPU drawing
[Open coastal flight with the monitor](https://deepnilray.github.io/flyhy/aster-v48-r3.html?budget=4gb&stats=1&departure=coast&quality=low&weather=clear&light=day&route=free&aircraft=jet) · [Pages release](https://github.com/deepnilray/flyhy/commit/555e9702155529c5385956aa7dadb77f69874441). The release adds a versioned entry and its runtime. All 1,046 prior tree entries, including the root and independent Aster Coast build, retain their original Git objects.

|Issue|Change|Source|
|---|---|---|
|FLY-035|Clip the Canvas terrain before elevation and colour lookup|[`c1471922`](https://github.com/deepnilray/flyhy/commit/c14719223bee963046f86095470f4a56d568d0ec)|
|FLY-036|Cull streamed terrain strips and large gaps inside indexed batches|[`4561ab9d`](https://github.com/deepnilray/flyhy/commit/4561ab9d80fdd58bb7f05f99cb94beffdabbf2ec)|
|FLY-037|Keep unchanged flight readouts and units in the DOM|[`b128fd37`](https://github.com/deepnilray/flyhy/commit/b128fd37b89f9a53a07a7fd990075aa477e76d2d)|
