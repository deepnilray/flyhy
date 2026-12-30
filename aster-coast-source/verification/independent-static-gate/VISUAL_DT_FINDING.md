# Separate visual-time detail (not implemented in static gate)
Actual candidate createSession, deterministic mocked RAF; 10 seconds, 300 draws at each 30/60/90/120/144Hz. Physics tick counts 598/599/599/599/599 (timestamps start at zero). Summed dt supplied to the view:
| Refresh | Draws | Integrated view seconds |
|---:|---:|---:|
|30|300|9.9667|
|60|300|4.9833|
|90|300|3.3222|
|120|300|2.4917|
|144|300|2.0764|
The renderer receives elapsed time since prior RAF instead of elapsed time since prior draw. Camera smoothing/FOV and procedural visual dynamics can therefore vary with display refresh despite identical 30Hz presentation and 60Hz authoritative physics. A focused future candidate should use elapsed draw time with bounded pause/stall handling, preserving physics clock, immediate forced draws and no catch-up renders. Require deterministic 30/60/90/120/144 tests and fixed camera/motion video comparison. Do not alter static candidate or claim motion improvement before testing.
