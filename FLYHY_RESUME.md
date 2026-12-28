# Resume
Current verified live V47 main merge c66d344c955ae00c2ae4921e4cab580d12ab33e0. Exact public camera split/app/wrapper and actual airborne WebGL2 954 tiles, center clear and 300 config hits; combined actual 3D 667×320/844×390 and required split module retry verified locally.
V47 FLY-010 rollout verified live: 88 cases, exact 23 public files, full versioned terrain pack, actual 954/954 known land tiles and zero page errors. V48 FLY-007 true scale1 integrated: strict migration/journal, actual 954-tile WebGL2, 8 campaign stale-save and 10 numerical suites pass; public verification pending. FLY-017 angular body-to-Euler error reproduced and under isolated repair; FLY-018 permanent DEM screen frustum candidate; FLY-016 CitationX airframe/flight identity audit; FLY-011 old tagline removal; FLY-008 portable source/closure scaffold; FLY-006 actual optional new gait, exact V31 source blocked. User wants repo-first MSFS standard and silence until complete or direct question. Physical Android FPS and full mission completion unverified.

## Flight reliability candidate R1
Branch `engineering/flight-reliability-r1` follows `engine/rebuild` 9b4aa40. The V48 entry and runtime are immutable comparison fixtures. The branch root selects runtime-v48-r1. Work below is development evidence only. The historical public checks above belong to earlier releases.

- FLY-020 — Restore only known settings at startup verified after `9b0f1713`. Next check trim clicks between physics steps.

- FLY-021 — Apply queued trim on the next physics tick verified after `4ba69dc2`. Next check gamepad axes independently.

- FLY-022 — Keep gamepad yaw and pitch dead zones independent verified after `89d5230c`. Next verify the campaign runway footprint.

- FLY-023 — Fit both runway thresholds in the Story route chart verified after `4505f1da`. Next verify optional Story waypoints.

- FLY-024 — Mark unvisited optional Story beacons on both charts verified after `0152e7f6`. Next check Full body rotation.

- FLY-017 — Apply full-mode angular rates in aircraft axes verified after `872c770f`. Next check the ±π interpolation seam.

- FLY-025 — Interpolate bank through the short arc verified after `6af1b6f9`. Next check which landing gear actually supports first contact.

- FLY-026 — Reject unsupported jet nose-wheel touchdowns verified after `136dea6c`. Next remove spurious early contact on graded pavement.

- FLY-027 — Use projected contacts on graded runways in Accessible mode verified after `0992aad1`. Next keep airport names clear of the strip on final.

- FLY-028 — Place airport labels clear of runway and aircraft symbols verified after `536ec07f`. Next verify the Story camera contract and interruption handling.

- FLY-029 — Recover flight inputs from interrupted pointer capture verified after `4ee448eb`. Next verify the Story camera policy against the gameplay state.

- FLY-031 — Resolve shared terrain and pavement assets in suffixed runtimes verified after `ef8ad11e`. Recheck the cockpit in WebKitGTK.

- FLY-030 — Keep primary readouts visible in the pilot view verified after `5a2a6c36`. Test the Story camera and restore free camera controls on exit.
