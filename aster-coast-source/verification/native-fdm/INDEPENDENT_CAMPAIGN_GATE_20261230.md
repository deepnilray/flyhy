# Independent native campaign gate — 435c9ade

Executed actual native JSBSim WASM SDK with measured terrain pack, original mission state machine and deterministic QA pilot. No manual Android gameplay, production autopilot, or visual rendering was tested. Dedicated checkpoint only. Original files downloaded by pinned SHA after clone stalled. Cloud machine disconnected after tests; this checkpoint records observed output and reconstructs the runner scripts from the exact changes used. Full local run JSON and logs may no longer be recoverable.

## Day 2 | cooler-1 | normal overcast | Full | AC-07 prop
- Consumed existing verified Day 1 campaign receipt via deserializeCampaign + continueDay. Two unsafe controller routes crashed, correctly earning no new receipt: first t=107.8667 s, x=-39111.24163, z=15867.27012, y=136.67746, OFF-RUNWAY CONTACT; second t=293.1 s, x=-34206.21835, z=13976.47801, y=432.30973, AIRFRAME CONTACT. Third route avoids measured terrain and completes.
- Third route: departure Leknes; approach Svolvær/Helle; first touchdown at t=1346.4333 s, support accepted at t=1346.5667 s, x=9.56430582 (lateral offset), z=161.37686609, sink=1.90135727734 m/s. Aircraft landed and brake=true, throttle=0; receipt accepted at t=1360.1499999991 s, final GS=0.6112141526 m/s, x=-4.861111, z=-94.307409. Campaign day-complete, record cooler-1, 64,618m airborne distance, 1311.97s airborne. Actual route including ground distance 65,726.27284m, direct 44,978.49545m. No optional waypoint, no warning on acceptance.
- Re-run from aster-coast-source: node verification/native-fdm/day2-route-audit-v3.mjs

## Day 3 | classroom-1 | normal maritime | Full | allowed AC-07 prop override
- Consumed actual Day 2 receipt and called continueDay. The mission recommends jet, but allows prop; explicit prop selected. Original native route controller completed 1596.90s, 64,887.4m airborne, 1550s airborne, sink1.79m/s, optional beacon3, GS0.6385233m/s. Day-complete. Do not claim recommended jet is native: play-controller missionChoice sets JSBSim only for prop; jet uses custom solver. Day 7 second recommended jet same limitation.
- Re-run from aster-coast-source: MODE=full WEATHER=maritime node verification/native-fdm/day3-prop-route-audit.mjs

## Snow wind gap and isolated candidate patch
- Day 4 catch-1 is snow; native runtime originally lacked snow in winds, and flight-release environmentCommand only passes explicit maritime wind. Baseline snow was bit-identical to clear over 120 actual WASM frames; patch adds one vector using existing custom solver snow coefficients [4,-.1,-2,.8]. Patched clear and maritime each bit-identical to their baseline; patched snow equalled explicit native wind to max abs diff 2.7755575615628914e-17. Same input and airborne initial state. Test actual native solver, not manual flight; no statement about snow runway friction.
- Re-run: node verification/native-fdm/weather-gate.mjs
- Source runtime is patched only on this checkpoint. This branch is NOT built/deployed. Initial Day 4 attempt with the patched runtime and overcast QA pilot produced runway veer at t<~30s, OFF-RUNWAY CONTACT, no receipt. Further native Day 4 full-route validation remains pending.
