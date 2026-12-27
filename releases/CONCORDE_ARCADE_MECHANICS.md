# V19 Concorde civilian arcade flight profile

Original game design. No third-party simulator flight logic, tuning tables, code or sound assets copied.

## Scope and data

The selected existing Concorde exterior is a civil aircraft, with measured glTF model bounds from the independently verified source asset: X −12.322402…+12.319844 m, Y −2.01755…+7.48930 m, Z −31.70722…+30.06188 m. Nose points −Z. Length 61.7691 m, span 24.642246 m. Actual source wing tips and exhaust anchors inform 11 conservative, transformed airframe ground/terrain collision samples; this is not a landing gear model. No simulated local runway takeoff or landing: real Lofoten airports are short regional airfields. No operational flight or historical Mach-2 performance claims.

AIRCRAFT.concorde.airborneOnly = true. Airport/Leknes selection passed directly to freshFlight redirects to scenic airborne, `departureAdjusted=true`, `spawnMode='coast'`. Other starts:
- Coast/scenic: 200 m/s TAS, 1800 m, nominal Mach 0.600
- High: 245 m/s TAS, 5400 m, Mach 0.768
- Cruise: 295 m/s TAS, 6850 m, Mach 0.943

Game envelope max TAS350 m/s, altitude7200 m (map-compatible arcade limits). No attempt to represent Concorde's real supersonic operating envelope. Original profile has a distinct physical spool lag from lever command, damped controls, IAS-proxy-like density cue, speed/AoA stall state, bounded bank/pitch, terrain lookahead. Aircraft model dimensions determine contact samples; no terrain alteration.

## Application integration contract

- `freshFlight(departure,'concorde')`: airborne only, no prop fallback in mechanics, `gear=0`.
- `flightInstruments(f)`: TAS (m/s and knots), IAS **proxy** (density-derived equivalent airspeed, m/s & knots; not calibrated pitot/compressibility correction), Mach, density, speedOfSound. Concorde also records `f.ias`, `f.tas`, `f.mach`.
- `f.engineSpool`: actual normalized engine spool 0–1, separate commanded `f.throttle`. Existing other aircraft simulation unchanged.
- `concordeBoundaryCue(f)`: projected region margin and forward-ray time-to-boundary, cue earlier at higher speeds. At map limit last valid pose retained, `phase='boundary'`, `boundaryEnded=true`, no collision/no crash increment. UI must treat phase as flight-ended/retry and silence loop; no impact audio. No teleport or wall sliding.
- Existing prop/Citation valid touchdowns now record frozen `f.landingSample` with time, position, actual TAS/sink/attitude, runway, threshold distance and lateral offset **before** old landing reset. No changed flight outcome, no automatic copied landing score. Audio/UI may use it independently.

## Verification

`node tests-concorde.mjs` passed deterministic checks: all 8 starts airborne, exact source bounds, 30s neutral unchanged altitude/speed for coast/high/cruise, throttle spool tracks later, speed response, both banks/neutral recovery and pitch differential, stall caution/recovery behavior, derived IAS/Mach, map/altitude envelope, safe boundary stop, no local accepted landing, old immutable landing samples. In 250 ms bank response around 0.021 rad, 2s reaches bounded 48° bank, neutral returns ~0.013 rad; no exaggerated stunt controller.

`node tests-aircraft.mjs` passed unchanged existing suite: prop takeoff22.38s and jet15.27s, landing/braking, two-direction bank/pitch/throttle, neutral cruise. Existing jet coast neutral 0.05 m/s speed/1.64m altitude shift over30s; cruise0.96m/s/23.81m. Legacy model/gear/trails tests retained. Existing touchdown sink sampled prior to reset: jet3.295m/s, prop2.381m/s in deterministic cases, immutable records.

This is an arcade-only project-specific simulation. It is not a certified performance, training or operational flight model.
