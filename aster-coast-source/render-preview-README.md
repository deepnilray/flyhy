# High-altitude rendering preview
Independent camera exploration page, based on current approved main 5888f333. It uses the established civilian Concorde exterior and actual Aster Coast renderer/terrain pipeline. Virtual travel, vertical rate and view pitch position a display-only pose; no flight dynamics step, native runtime, campaign, persistence or autopilot is used. The page is clearly labelled non-physical.

- Start 2,400 m ASL; presets 5,200 / 11,000 / 20,000 m.
- Virtual travel 0–3,000 m/s; vertical camera rate ±1,200 m/s. A 100 km numerical safety guard prevents runaway coordinates, not a normal flight ceiling.
- Horizontal exploration remains inside measured Lofoten coverage; edge status is explicit. Beyond the renderer draw range the ground naturally disappears. No invented geographic coverage.
- Pause, preset changes, reset, weather and Low/Medium/High selection; visibility loss pauses.
- Separate game-directory document `aster-coast/render-preview.html` reuses verified public terrain/aircraft assets at their actual `location.href`-relative URLs. Convenience route `aster-coast-render-preview/index.html` forwards here without entering the normal game. The production `aster-coast/index.html` remains unchanged. Only new hashed preview chunks are added to the existing assets directory; no game entry, campaign/media, legacy archive or controls test edit.
- Build: `npx --no-install vite build --config vite.render-preview.config.js`. CPU tests: `node tests/render-probe.mjs`.
- CPU and build gates passed; actual browser high-altitude render gate pending as cloud renderer is assigned to another task. Do not represent this as verified physical flight or hardware FPS.
