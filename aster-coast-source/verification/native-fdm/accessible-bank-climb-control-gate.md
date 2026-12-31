# Native Accessible manual bank and climb correction

Base 5888f333 (exact AC-07 source hash ec54643140bd6ea1c08ec7af1e3bab04a013aed7). Current measured terrain and native JSBSim WASM; no rendering, no GPS/course autopilot, no physical device measurement. Independent cleanroom control gate recreates original law in memory, compares exact ground trajectories and then 40 simulated seconds after liftoff. Commands: 65% positive pitch following 55kt, neutral bank/rudder, full power; normal maritime weather or explicit zero wind. Bank integral acts only in Accessible native airborne control. Existing ground assistance exactly preserved. Full unassisted native raw contact dynamics remain unchanged.

| Airport / weather | Old neutral lateral displacement | New | Old→new climb gain | Old→new residual bank |
|---|---:|---:|---:|---:|
| Helle clear | -131.5m | -17.5m | 138→148m | 2.4→0.02° |
| Helle maritime | -71.3m | +34.5m | 142→152m | 2.4→0.02° |
| Leknes clear | -127.0m | -14.1m | 139→149m | 2.4→0.02° |
| Leknes maritime | -108.2m | +7.8m | 142→151m | 2.5→0.02° |

All ground maxima and exact liftoff pose identical; bank command left/right, sustained reversal, rudder direct, neutral coast and stall-recovery tested. No terrain following, throttle override or flight path target. Maximum manual climb request increases from 8° to 10° with existing energy margin and low-speed protection retained; not a claim of real-aircraft flight performance. Native Full neutral uncorrected tailwheel yaw still drifts off paved runway even in zero wind; four local yaw-rate damping-only coefficients tested and failed, so no Full change shipped. FlightGear's documented prop torque and tailwheel characteristics explain why the raw model differs from the older custom engine; https://wiki.flightgear.org/Understanding_Propeller_Torque_and_P-Factor. The JSBSim prop version 1.01 sign correction was also tested separately but did not materially improve drift and is excluded. Legacy v47 custom solver has zero neutral ground drift and 0.6 physical map scale; old altitude readout scaled by 0.6 while vertical-speed text did not, making raw comparison misleading. User-specific precise device inputs are unavailable.
