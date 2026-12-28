# V36 — PR #1 integrated into the playable release

[PR #1](https://github.com/deepnilray/flyhy/pull/1) is formally merged, bringing wheel-axis friction, wet/dry braking, retained touchdown velocity, runway-relative sink rate, air-relative rotation and weather drift to the older V34 runtime. V36 copies the merged PR physics into the current V35 terrain-compatible cockpit, keeping the four-sampler mobile shader, route/local chart, compact HUD and measurable terrain coverage. The root and aster-v36.html load V36; the V35 entry point remains available.

A broader regression found an immediate false touchdown for 25% pitch at Leknes in storm conditions in the raw PR. The normal accessible jet liftoff margin is now 6% and its positive ground rotation response uses exponent 0.4; the existing 12-degree angle limit, prop, full simulation, and aerobatic controls remain unchanged. This prevents the recontact without increasing engine power. Maritime accessible and full flights use the same evolving wind/wetness input as the environment; the displayed target heading compensates measured drift in flight.

Run:
- node runtime-v36/flight-test.mjs (PR's own ground, wind, landing and turning suite)
- node releases/V36_FLIGHT_REGRESSION.mjs (24 runway departure-to-climb regressions)
- node releases/V36_WIND_REGRESSION.mjs (96 additional weather and delayed-pitch cases)

All suites passed. Actual mobile Chromium Day 1 cockpit start and sustained power/pitch flight through 30 simulated seconds passed without false landing/crash; this is software WebGL mobile emulation, not a physical-phone performance claim. No terrain or scenery data changed.
