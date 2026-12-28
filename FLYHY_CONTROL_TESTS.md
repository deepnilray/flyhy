# Control validation
- V37 PR #2 independent pitch/rudder, both gamepad sticks, ground speed label and map scales. Existing control/flight/map/runway suites preserved.
- V40 FLY-004, 15 actual mobile viewport/mode cases, 20,625 rectangular hit samples; public actual WebGL expanded 275 button hits passed.
- V41 FLY-009, exact named target auto-fit; 160 route +152 local fixtures, 5,200 candidate mobile hit samples; integrated legacy eight browser save and public route/local/restore.
- V43 FLY-012, protected center x30–70%, y24–70%; edge configuration disclosure, real gear/flap/trim, camera/cockpit and pause; independent narrow 568 ground expanded five chart states fixed overflow; integrated portable 13,100 touch hits incl keyboard/disclosure/saved defaults. Actual Pages WebGL airborne clear center, 300/300 configuration hits. Run `node runtime-v43/tests/hud-layout.cjs` with Playwright; `HUD_TEST_WEBGL=1` real rendering where hardware permits.
- Remaining: physical multi-touch devices, nonstandard gamepads, left-handed option, keyboard remapping, interruptions, complete mission end-to-end.
