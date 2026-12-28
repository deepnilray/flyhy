# Flight physics validation
Baseline V37 inherits V36 and PR #2. Game physics implements a simplified accessible model and force/moment full simulation; neither is a calibrated real-aircraft training model.
- Reference relationships: dynamic pressure, lift/drag, momentum, moment integration and runway-relative contact; documented in [full physics report](releases/FULL_PHYSICS_REPORT.md) and [V36 changes](releases/RELEASE_V36.md).
- [V36 flight regression](releases/V36_FLIGHT_REGRESSION.mjs): 24 departure-to-climb cases. [V36 wind and rotation](releases/V36_WIND_REGRESSION.mjs): 96 more cases. Runtime `runtime-v37/flight-test.mjs`, `runway-test.mjs`: dry/wet stop, touchdown, crosswind, banked turns and contact. All passed before V37 release.
- FLY-007: geographic-to-SI 0.6 scale is deliberate in current build, but inconsistent with user 1:1 aim; separate migration required.
- FLY-005: isolated 24 valid touchdown and 60 unsafe-case candidate in independent review. Do not report live until integrated and verified.
- Remaining: full campaign approaches, energy balance, actual aircraft-specific coefficients and hardware behavior; not established by screenshots or takeoff-only test.
