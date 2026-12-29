// Usage from a full development checkout: node runtime-v48-r3/tests/verify.mjs
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
const cwd=fileURLToPath(new URL('../',import.meta.url))
const checks=[
  'controls-test','trim-test','gamepad-test','map-test','map-navigation-test',
  'flight-test','runway-test','FLIGHT-02_REGRESSION','FLIGHT-03_REGRESSION',
  'slope-contact-test','nose-first-test',
  ...['settings-startup','pointer-recovery','campaign-runways','campaign-beacons',
    'chart-labels','camera-split-check','camera-geometry','world-scale','body-attitude',
    'roll-interpolation','bank-replay','texture-locations','cockpit-panel','terrain-frustum',
    'ridge-visibility','detail-frustum','render-budget','render-meter','canvas-terrain','hud-readouts','story-view','story-copy','independent','gear-matrix'].map(n=>'tests/'+n)
].map(n=>[n+'.mjs'])
checks.push(['../tests/render-resolution.mjs','.'],['../engine-next/tests/simulation-clock.test.mjs','./chunk-Z7LI7W3I.js'])
const start=performance.now()
let failures=0
for(const args of checks){
 const result=spawnSync(process.execPath,args,{cwd,encoding:'utf8',timeout:180000})
 if(result.status===0)console.log('PASS',args[0])
 else{
  console.error('FAIL',args[0],result.error||'',(result.stderr||result.stdout||'').slice(-950))
  failures++
 }
}
console.log(checks.length-failures+'/'+checks.length,'passed in',((performance.now()-start)/1000).toFixed(2),'seconds')
process.exitCode=failures?1:0
