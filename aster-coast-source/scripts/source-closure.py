'''List exact local ESM source closure for current engine harness, tests and app.
No archive duplicate, dist, node_modules or historical reports unless cited.'''
from pathlib import Path
import re,json,hashlib
root=Path('.').resolve()
starts=['src/main.js','src/data/fdt2.js','tests/native-landing-contact.mjs','tests/core-contracts.mjs','tests/parallel-sun-contracts.mjs','tests/two-tone-lighting-contracts.mjs','tests/warm-shade-contracts.mjs','tests/solar-height-contracts.mjs','tests/absolute-throttle-contract.mjs','tests/sh-cache-contracts.mjs','tests/forward-terrain-cull.mjs','tests/adaptive-render-quality.mjs','tests/stick-settings.mjs','tests/android-controls-contracts.mjs','tests/android-controls-production.py','tests/android-input-browser.py','tests/attitude-production.py','tests/mobile-terrain-compat.mjs','tests/runway-view-contract.mjs','tests/terrain-warning-audio.mjs','tests/ground-story-contract.mjs','tests/last-light-contracts.mjs','tests/offline-story-browser.cjs','tests/offline-story-ui-browser.cjs','tests/offline-story-ui-fixture.html','tests/offline-film-browser.cjs','tests/offline-film-fixture.html','tests/reunion-film-browser.cjs','tests/reunion-production-browser.cjs','tests/story-ground-browser.cjs','tests/terrain-warning-regression.mjs','tests/story-flight-regression.mjs','tests/terrain-parity.mjs','tests/browser-smoke.cjs','tests/pilot-command.mjs','tests/camera-contracts.mjs','tests/camera-visibility.mjs','tests/accessible-controller-contracts.mjs','tests/departure-advisory.mjs','tests/input-regression.cjs','source-v19/test-flight-audio.mjs']
starts += ['tests/day1-film-browser.cjs','tests/day1-legacy-skipped-browser.cjs','tests/day1-qa-static.cjs','tests/perf-ab-browser.cjs','tests/session-cadence.mjs','tests/suspended-audio-work.mjs','tests/staged-flight-ownership.mjs','tests/static-world-transforms.mjs','tests/nearby-lamp-index.mjs','tests/shared-terrain-decode.mjs']
starts += ['tests/exact-city-attributes.mjs','tests/launch-readiness.mjs']
starts += ['tests/osm-source-lifecycle.mjs','tests/geojson-decode-exact.mjs','tests/launch-readiness-browser.cjs']
starts += ['tests/gamepad-rearm.mjs']
starts += ['tests/asset-registry-parser-retention.mjs','tests/gltf-parser-retention-browser.cjs']
starts += ['tests/chart-orientation.mjs']
starts += ['tests/terrain-morph-width.mjs']
starts += ['tests/geo-attribute-prune.mjs','tests/immutable-geo-backing.mjs','tests/geo-memory-combined.mjs','tests/visual-base64-decode.mjs']
starts += ['tests/control-cancellation-focus.mjs','tests/hud-labels.mjs','tests/analog-airspeed-prop-sound.mjs','tests/takeoff-presentation.mjs']
starts += ['tests/campaign-narrative-transaction.mjs','tests/campaign-narrative-controller.mjs','tests/campaign-handover-browser.cjs','verification/campaign-actual-solver-results.json']
starts += ['tests/water-local-recenter.mjs','tests/water-ray-basis.mjs','tests/panel-runway-visibility.mjs']
starts += ['tests/free-field-native-gate.mjs','verification/native-fdm/accessible-bank-climb-control-gate.mjs','tests/flight-pause-menu.mjs','tests/flight-pause-menu-browser.cjs']
starts += ['tests/free-flight-assist.mjs','tests/jet-cruise-assist.mjs']
starts += ['tests/intro-departure-neutral.mjs']
starts += ['src/landing-tutorial.js','verification/native-fdm/landing-tutorial-audit.mjs','tests/landing-practice-session.mjs','tests/landing-practice-binary-brake.mjs','tests/player-copy.mjs','tests/afis-voice.mjs']
starts += ['tests/landscape-presentation.mjs','tests/afis-default.mjs','tests/cockpit-rigid-eye.mjs','tests/preview-native-release.mjs','tests/renderer-inputs.mjs']
starts += ['tests/shore-query-exact.mjs','tests/day1-briefing-fallback.mjs','tests/water-broadband-contract.mjs','tests/native-cue-guidance.mjs','tests/road-ribbon-continuity.mjs']
pattern=re.compile(r'''(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s*)['"]([.][^'"]+)['"]''')
seen=set();pending=[root/x for x in starts]
while pending:
 p=pending.pop().resolve()
 if p in seen:continue
 if not p.is_file():raise FileNotFoundError(p)
 seen.add(p)
 if p.suffix in ['.js','.mjs','.cjs']:
  s=p.read_text()
  for ref in pattern.findall(s):
   q=(p.parent/ref).resolve()
   if q.is_file():pending.append(q)
   else:raise FileNotFoundError((str(p),ref))
# Build metadata, explicit data pack references and model provenance;
# current terrain payload and model binary required by browser runtime.
extra=['scripts/build-afis-voice.py','scripts/build-afis-guidance.py','scripts/pack_lossless_webp.py','scripts/pack-photo-materials.py','source-v19/assets/materials/PROVENANCE.json','index.html','package.json','package-lock.json','vite.config.js','vite.landing.config.js','landing-tutorial.html','src/ui/landing-tutorial.css','README.md','scripts/source-closure.py','scripts/extract-current-terrain.mjs','scripts/externalize-assets.py','public/lofoten10m.fdtpack','public/loading-v38.css','public/loading-relief-v38.webp','public/loading-cinema-bridge.js','public/assets/fonts/Tektur-variable.woff','public/assets/fonts/Tektur-OFL.txt','public/assets/fonts/B612-Bold.woff2','public/assets/fonts/B612Mono-Bold.woff2','public/assets/fonts/B612-OFL.txt','public/assets/fonts/B612-PROVENANCE.txt','public/data/FULL_TERRAIN_PROVENANCE.md','public/data/full-terrain-manifest.json','public/data/full-terrain-errors.json','public/data/ridge-residual-manifest.json','public/data/ridge-residual.gz']
for name in extra:
 p=root/name
 if p.is_file():seen.add(p.resolve())
# Every GLB manifest entry that AssetRegistry attempts to preload.
for name,marker,end in [('flyhy-assets.js','export const assetManifest=',';\nexport const jetManifest='),('environment-asset-manifest.js','export const environmentAssetManifest=',';')]:
 s=(root/'source-v19'/name).read_text();i=s.index(marker)+len(marker);j=s.index(end,i)
 for asset in json.loads(s[i:j]).values():
  p=root/'public'/asset['url']
  assert hashlib.sha256(p.read_bytes()).hexdigest()==asset['sha256']
  seen.add(p.resolve())
# Preserve third-party license, corresponding aircraft source and notices, and
# asset source/provenance records (not required for execution but needed legally).
for base in ['public/assets/aircraft','src/adapters/release-physics/licenses','src/data/coast-assets','public/assets/scenery','public/assets/afis-voice']:
 for p in (root/base).rglob('*'):
  if p.is_file() and p.suffix.lower()!='.glb':seen.add(p.resolve())
for p in (root/'source-v19/vendor').rglob('*'):
 if p.is_file() and ('license' in p.name.lower() or 'upstream' in p.name.lower() or p.name in ['README.md']):seen.add(p.resolve())
for name in ['public/assets/README.md','public/assets/scenery/SOURCE_MANIFEST.json','public/assets/scenery/CONVERSION_MANIFEST.json','public/assets/scenery/RENDER_MANIFEST.json','source-v19/DEM_PROVENANCE.md','source-v19/DTM_DETAIL_PROVENANCE.md','source-v19/REGION_PROVENANCE.md','source-v19/CAST_PROVENANCE.md','source-v19/CMU_MOTION_NOTICE.md','source-v19/CELESTIAL_PROVENANCE.md','source-v19/OSM_PROVENANCE.md','source-v19/IMAGERY_PROVENANCE.md','source-v19/CONCORDE_LIVE_COCKPIT_REPORT.md','source-v19/ASSET_REGISTRY.md']:
 p=root/name
 if p.is_file():seen.add(p.resolve())
for p in (root/'public/cinematics').rglob('*'):
 if p.is_file():seen.add(p.resolve())
for p in (root/'public/fdm').rglob('*'):
 if p.is_file():seen.add(p.resolve())
manifest=[{'path':str(p.relative_to(root)),'bytes':p.stat().st_size,'sha256':hashlib.sha256(p.read_bytes()).hexdigest()} for p in sorted(seen)]
Path('SOURCE_CLOSURE.json').write_text(json.dumps(manifest,indent=2)+'\n')
print(json.dumps({'files':len(manifest),'bytes':sum(x['bytes'] for x in manifest),'large':[x for x in manifest if x['bytes']>4000000]},indent=2))
