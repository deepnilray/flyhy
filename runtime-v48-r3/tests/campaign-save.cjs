// Real V37 browser regression, using deployed HTML and app bundle.
// Run: node runtime-v37/tests/campaign-save.cjs
// Optional PLAYWRIGHT_MODULE, CHROMIUM_MODULE and CAMPAIGN_TEST_PORT.
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const key='flyhy-island-link-campaign-v2-scale100';
const ids=['letters-1','cooler-1','classroom-1','catch-1','ferry-1','repair-1','harbour-1','harbour-2'];
const completed=ids.map((id,i)=>({id,day:Math.min(i+1,7),leg:i===7?1:0,from:i%2?'leknes':'airport',to:i%2?'airport':'leknes',aircraft:'prop',mapScale:1,time:2000,distance:50000,airborneTime:1900,sinkRate:2.5,optionalWaypoints:[]}));
const fixture=(n=1)=>({version:1,day:Math.min(n,7),leg:n===8?1:0,status:n===8?'finished':'day-complete',attempts:n,attemptsThisLeg:1,retries:0,completed:completed.slice(0,n),reason:''});
const port=Number(process.env.CAMPAIGN_TEST_PORT||8793);
const root=process.env.CAMPAIGN_TEST_ROOT || path.resolve(__dirname,'../..');
const url='http://127.0.0.1:'+port+'/index.html?compat=1';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const server=spawn('python',['-m','http.server',String(port),'--bind','127.0.0.1'],{cwd:root,stdio:'ignore'});
 let browser;
 try{
  await sleep(500);
  const options=process.env.CHROMIUM_MODULE? await (async()=>{const p=(await import(process.env.CHROMIUM_MODULE)).default;return {executablePath:await p.executablePath(),args:p.args.filter(a=>a!=="--single-process")}})():{headless:true};
  browser=await chromium.launch(options);
  const context=await browser.newContext({viewport:{width:1400,height:900}});
  const open=async()=>{const p=await context.newPage();p.on('pageerror',e=>console.error('PAGE ERROR',e.message));await p.goto(url);await p.waitForFunction(()=>typeof window.asterFlightStatus==='function',null,{timeout:90000});return p};
  const state=p=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
  const camp=p=>p.evaluate(()=>window.asterFlightStatus().campaign);
  const set=(p,n)=>p.evaluate(([k,v])=>localStorage.setItem(k,JSON.stringify(v)),[key,fixture(n)]);
  const start=p=>p.locator('#campaignSlot .campaign-action').click({force:true});
  const a=await open();assert.equal((await camp(a)).completedLegs,0);
  // Same-tab synthetic write reproduces historical stale tab even without a
  // storage event; independently validated by loading real second tab.
  await set(a,1);const b=await open();assert.equal((await camp(b)).completedLegs,1);
  await a.bringToFront();await start(a);
  assert.equal((await state(a)).completed.length,1);
  assert.equal((await camp(a)).status,'day-complete');
  assert.match(await a.locator('#campaignSlot .campaign-action').textContent(),/CONTINUE STORY/);
  console.log('PASS stale START cannot erase accepted first delivery; menu synchronizes');
  await start(a);await a.waitForFunction(()=>window.asterFlightStatus().campaign.status==='active');
  assert.equal((await state(a)).completed.length,1);assert.equal((await state(a)).day,2);
  console.log('PASS continued story advances to day 2 with prior delivery retained');
  // Actual other tab must not start a competing sortie while lock is held.
  await b.bringToFront();await b.waitForFunction(()=>window.asterFlightStatus().campaign.day===2);
  const before=await state(b);await start(b);
  await b.waitForFunction(()=>document.querySelector('#saveWarning').textContent.includes('active in another tab'));
  assert.deepEqual(await state(b),before);assert.notEqual((await camp(b)).status,'active');
  console.log('PASS competing tab blocked by exclusive story lock');
  // The non-owner's actual free-flight/preflight BACK is not a campaign exit.
  const exactRaw=await b.evaluate(k=>localStorage.getItem(k),key);
  await b.locator('#introSettings').click({force:true});
  await b.locator('#backMenu').waitFor({state:'visible'});
  await b.locator('#backMenu').click();
  await b.locator('#pause').waitFor({state:'hidden'});
  assert.equal(await b.evaluate(k=>localStorage.getItem(k),key),exactRaw);
  await b.locator('#start').click({force:true});
  await b.waitForFunction(()=>document.body.dataset.campaign!=='active'&&!document.body.classList.contains('intro'));
  await b.locator('#settings').click({force:true});
  await b.locator('#pause').waitFor({state:'visible'});
  await b.locator('#resume').click({force:true});
  await b.locator('#pause').waitFor({state:'hidden'});
  assert.equal(await b.evaluate(k=>localStorage.getItem(k),key),exactRaw);
  assert.equal((await camp(b)).mode,'free');
  console.log('PASS non-owner free-flight BACK and pause/resume preserve exact campaign record');
  // Simulate a newer, valid second delivery from a legacy client. Active
  // campaign must pause and must not overwrite it even when leaving the sortie.
  await set(b,2);await a.bringToFront();
  await a.waitForFunction(()=>document.querySelector('#saveWarning').textContent.includes('will not overwrite'));
  assert.equal((await state(a)).completed.length,2);
  await a.waitForFunction(()=>!window.asterFlightStatus().cinematic.active,null,{timeout:90000});
  await a.locator('#backMenu').click({force:true});
  await a.waitForFunction(()=>window.asterFlightStatus().campaign.status==='day-complete');
  assert.equal((await state(a)).completed.length,2);
  console.log('PASS active conflict pauses and returning to menu preserves latest delivery');
  // An accepted failed second leg resumes through the actual RETRY STORY UI.
  const failed={...fixture(2),day:3,leg:0,status:'failed',attempts:3,retries:1,reason:'Interrupted'};
  await b.evaluate(([k,v])=>localStorage.setItem(k,JSON.stringify(v)),[key,failed]);
  await a.waitForFunction(()=>window.asterFlightStatus().campaign.status==='failed');
  assert.match(await a.locator('#campaignSlot .campaign-action').textContent(),/RETRY STORY/);
  await start(a);await a.waitForFunction(()=>window.asterFlightStatus().campaign.status==='active');
  const retry=await state(a);assert.equal(retry.completed.length,2);assert.equal(retry.day,3);
  assert.equal(retry.attempts,4);assert.equal(retry.retries,2);
  await a.waitForFunction(()=>!window.asterFlightStatus().cinematic.active,null,{timeout:90000});
  // Pause menu's BACK TO MENU performs the normal interrupted-sortie save.
  await a.keyboard.press('Escape');
  await a.locator('#backMenu').click({force:true});
  await a.waitForFunction(()=>window.asterFlightStatus().campaign.status==='ready');
  assert.equal((await state(a)).completed.length,2);
  console.log('PASS normal failed-leg retry and interrupted-sortie return keep previous deliveries');
  // Fresh finished save is accepted by real app; intentional restart still works.
  await set(b,8);await a.waitForFunction(()=>window.asterFlightStatus().campaign.status==='finished');
  assert.equal((await camp(a)).completedLegs,8);
  await start(a);await a.waitForFunction(()=>window.asterFlightStatus().campaign.status==='active');
  assert.equal((await state(a)).completed.length,0);assert.equal((await state(a)).day,1);
  console.log('PASS explicit finished-story restart works');
  await a.close();await b.close();await context.close();
  const blocked=await browser.newContext({viewport:{width:1400,height:900}});
  await blocked.addInitScript(k=>{for(const op of ['getItem','setItem']){const orig=Storage.prototype[op];Storage.prototype[op]=function(key,...args){if(key===k)throw new DOMException('Blocked','SecurityError');return orig.call(this,key,...args)}}},key);
  const p=await blocked.newPage();await p.goto(url);await p.waitForFunction(()=>typeof window.asterFlightStatus==='function',null,{timeout:90000});
  await start(p);await p.waitForFunction(()=>window.asterFlightStatus().campaign.status==='active');
  assert.match(await p.locator('#saveWarning').textContent(),/could not be saved/);
  console.log('PASS blocked storage preserves playable in-memory story and warning');
 }finally{await browser?.close();server.kill()}
})().catch(e=>{console.error(e);process.exitCode=1});
