# Ordered engineering work (new full audit)
1. Verified dependability: FLY-001 startup, FLY-002 loader, FLY-003 save, FLY-004 chart obstruction, FLY-009 exact navigation, FLY-012 full visual composition. Continue real user-visible screen checks; latest HUD passes but aircraft/framing/renderer not yet MSFS reference quality.
2. Camera framing FLY-013 and renderer clarity FLY-014, then full-world render/terrain/water/weather audit against reference and GPU budgets.
3. FLY-005 approach warnings verified; FLY-010 landed rollout and FLY-007 coherent 1:1 migration after candidate rebase and all revised numerical/legacy tests. Aircraft calibration and operational physics.
4. FLY-006 exact approved walking recover source; character rig/body movement, airport interactions, story; FLY-011 remove premature tagline. Original cinematic first-person runway pass and title, audio after playability.
5. FLY-008 reproducible clean-source architecture, repo-backed component audit, automated QA from one simulator clock, complete public mission testing and physical device where available.
Max quality target is Microsoft Flight Simulator, not a claim of equivalence. Preserve live versions, use tested licensed upstream components only when appropriate. One separately reviewed issue per integration commit, no blindly copied assets. See register, dependency ledger and resume.

## R2 checkpoint
FLY-011, 017, 018, 019, 020–034 are implemented in the versioned releases. Validate no-WebGL cost, high-resolution ridge coverage and actual low-memory hardware next. Keep the homepage and earlier versioned links stable during comparison. See FLYHY_RESUME.md.

## R3 checkpoint
FLY-035 to 037 shipped. Compare R3 on real low-memory hardware with the same coastal route, log browser frame times, animation cadence, process memory and displayed quality. Investigate presentation and map invalidation before further reducing scene resolution. Compare the separate Aster Coast source line before proposing any shared modules.
