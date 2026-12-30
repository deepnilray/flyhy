# Actual pinned JSBSim civilian reference comparison

This is a read-only simulator study, not new aircraft assets. The upstream model header says educational and entertainment only, not sold; neither source assets nor derived geometry are shipped. Download these official files separately into `/tmp/flightgear-reference-c172p-study/` to rerun:

* [C172P XML v1.2.4](https://github.com/JSBSim-Team/jsbsim/blob/v1.2.4/aircraft/c172p/c172p.xml) Git blob 979e5fc1f03253732e3d0656ccc0ad0606acbcf9
* [IO320 engine](https://github.com/JSBSim-Team/jsbsim/blob/v1.2.4/engine/eng_io320.xml) Git blob bbfb976f0a592c8b62baa39785f174c7e70c17f3
* [75in prop](https://github.com/JSBSim-Team/jsbsim/blob/v1.2.4/engine/prop_75in2f.xml) Git blob 82925a39e8c4804df9922406a5bb9d1f81a69c4c
* [JSBSim COPYING](https://github.com/JSBSim-Team/jsbsim/blob/v1.2.4/COPYING)

Used actual same native JSBSim 1.2.4 WASM and pinned actual C172P assets, separate SDK instance. Both aircraft initialized in converged native full trim at 92 KIAS, 3,000ft, still air; neutral primary pilot input is physically near equilibrium. The C172P source is a nosewheel, actual configured weight 1,880lb; AC-07 original fictional tailwheel, approx 3,197lb nominal loaded. Input frame matches documented FlightGear convention from its manual and JSBSim example; C172P reference maps direct properties (no game-specific command rate limit), AC-07 through its actual game bridge 3 normalized units/sec. Different inertia, lift and geometry mean exact magnitude equality is neither expected nor desired.

| 1-second pilot input | C172P reference | AC-07 actual native |
|---|---:|---:|
| centred, pitch change | +0.00046° | +0.00048° |
| pull +25%, pitch | +10.54° | +4.69° |
| push −25%, pitch | −9.81° | −4.69° |
| left 25%, bank | −15.49° | −8.60° |
| right 25%, bank | +12.08° | +8.60° |
| left pedal 20%, heading | −3.26° | −4.41° |
| right pedal 20%, heading | +3.27° | +4.42° |

Ground single 4-second taxi at .4 throttle, left/right pedal 20% only on final 2s: actual C172P native nosewheel using documented generic steering sign yields −7.65°/+6.55°, neutral −0.54°. The fictional AC-07 tailwheel yields −8.43°/+8.60° with its actual sign (neutral +0.08°), while blindly applying the generic nosewheel sign would reverse its turns (+8.56°/−8.40°). This actual comparison explains why source conventions must be adapted to modeled gear position and why a neutral airplane is not promised to stay on runway. No FlightGear desktop executable or physical device used; this is actual JSBSim engine and actual project-control reference/model data, not a graphical desktop FlightGear benchmark.