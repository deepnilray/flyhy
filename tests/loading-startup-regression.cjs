/* Usage: npm install --no-save playwright && npx playwright install chromium; serve repo with
   python -m http.server 8783; BASE_URL=http://127.0.0.1:8783 ENTRY=aster-v37.html node tests/loading-startup-regression.cjs
   Supply CHROMIUM_EXECUTABLE to use an existing Chromium binary. */
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const base=process.env.BASE_URL||'http://127.0.0.1:8783',entry=process.env.ENTRY||'aster-v37.html',runtime=process.env.RUNTIME||'runtime-v37';
(async()=>{const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE||undefined,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});try{
 const url=base+'/'+entry+'?quality=low&sound=off';
 for(const file of ['app.js','chunk-Z7LI7W3I.js']){
  const p=await browser.newPage({viewport:{width:844,height:390},isMobile:true,hasTouch:true});
  const pattern='**/'+runtime+'/'+file;await p.route(pattern,r=>r.abort());await p.goto(url,{waitUntil:'domcontentloaded',timeout:150000});
  await p.locator('.loading-retry').waitFor({state:'visible',timeout:30000});assert.match(await p.locator('.loading-status').textContent(),/could not|failed|reload/i);
  await p.unroute(pattern);await p.locator('.loading-retry').click();await p.waitForFunction(()=>window.asterFlightStatus&&!document.querySelector('#start').disabled&&!document.querySelector('#loadingCinema'),null,{timeout:180000});
  assert.equal(await p.evaluate(()=>window.asterFlightStatus().phase),'parked');console.log(file,'abort → retry → parked: PASS');await p.close();
 }
 const p=await browser.newPage({viewport:{width:844,height:390},isMobile:true,hasTouch:true});
 const optional=entry.includes('v38')?'**/loading-relief-v38.webp':'**/loading-loop.webm';await p.route(optional,r=>r.abort());await p.goto(url,{waitUntil:'domcontentloaded',timeout:180000});await p.waitForFunction(()=>window.asterFlightStatus&&!document.querySelector('#start').disabled&&!document.querySelector('#loadingCinema'),null,{timeout:180000});assert.equal(await p.evaluate(()=>window.asterFlightStatus().phase),'parked');console.log('optional asset abort → parked: PASS');await p.close();
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
