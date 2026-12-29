# Control validation
- V37 PR #2 independent pitch/rudder, both gamepad sticks, ground speed label and map scales. Existing control/flight/map/runway suites preserved.
- V40 FLY-004, 15 actual mobile viewport/mode cases, 20,625 rectangular hit samples; public actual WebGL expanded 275 button hits passed.
- V41 FLY-009, exact named target auto-fit; 160 route +152 local fixtures, 5,200 candidate mobile hit samples; integrated legacy eight browser save and public route/local/restore.
- V43 FLY-012, protected center x30–70%, y24–70%; edge configuration disclosure, real gear/flap/trim, camera/cockpit and pause; independent narrow 568 ground expanded five chart states fixed overflow; integrated portable 13,100 touch hits incl keyboard/disclosure/saved defaults. Actual Pages WebGL airborne clear center, 300/300 configuration hits. Run `node runtime-v43/tests/hud-layout.cjs` with Playwright; `HUD_TEST_WEBGL=1` real rendering where hardware permits.
- Remaining: physical multi-touch devices, nonstandard gamepads, left-handed option, keyboard remapping, interruptions, complete mission end-to-end.

### R1 controller checks
Run from `runtime-v48-r1`. Node VM harnesses evaluate the shipped controllers and input loop. They do not measure physical touch latency.
- `node trim-test.mjs` replays one positive one-degree trim tap at each frame phase of one second at 15, 24, 30, 45, 60, 90, 120 and 144 Hz. V48 dropped 0, 0, 0, 0, 0, 30, 60 and 84 respectively. R1 dropped none. Held trim, two taps, reset before next tick and flaps checked.
- `node gamepad-test.mjs` sweeps each stick in two directions against five noise values on its partner axis. Before, a yaw of 0.95 with 0.12 drift commanded −0.119 pitch. After, pitch stays neutral. Trigger, bumper, disconnect, pitch inversion, non-standard mapping, NaN and simultaneous axes checked. The 0.13 dead zone is an existing game setting, not a measured hardware calibration.
- `node tests/campaign-runways.mjs` and `node tests/campaign-beacons.mjs` use the actual mission, chart and Canvas calls with a synthetic text metric and terrain shading. They verify positions, collision avoidance, primary target retention, scale and accessible labelling. Actual font fit still needs a phone check.
- `node tests/pointer-recovery.mjs` exercises cancellation between pointerdown and capture, immediate reuse, pause reset, four simultaneous inputs, window pointerup, cancellation and lost capture. Tests use event doubles. A real Android device is still needed for gesture and operating-system cancellation behavior.

### R2 launch and motion
- The compatibility browser run reproduced the old Story Chase start, then launched in Cockpit and retained it through C, Photo and pause. Exit to Free Flight restored Chase, Cockpit and Cinema. `tests/story-view.mjs` also covers both supported aircraft and ten start/continue states.
- The independent harness covers the actual settings options, 20,000 seeded gamepad inputs, and 20,000 attitude round trips. `tests/gear-matrix.mjs` adds 384 touchdown checks with 176 unsupported nose arrivals and 208 valid landings. No physical controller or phone results are inferred from replay.

### R3 HUD
Run `node runtime-v48-r3/tests/hud-readouts.mjs` from a full checkout. A scripted DOM replay of 288 Free Flight states compared values, units, titles and indicators with R2 across all aircraft and six flight phases. Keeping the same state for one additional update avoided 5,256 child writes in aggregate. This does not measure browser paint time.
