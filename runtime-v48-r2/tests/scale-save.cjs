// Actual unforced browser entry (compatibility for migration, WebGL for startup).
const assert=require('node:assert/strict'),{spawn}=require('node:child_process'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const key='flyhy-island-link-campaign-v2-scale100',legacy='flyhy-island-link-campaign-v2-scale060',journal='lofoten-pilot-journal-v2-scale100',oldJournal='lofoten-pilot-journal-v2-scale060';
const routeLength=44979;
const rec={id:'letters-1',day:1,leg:0,from:'airport',to:'leknes',aircraft:'prop',time:650,distance:28000,airborneTime:620,sinkRate:2.5,optionalWaypoints:[]};
const fixture={version:1,day:1,leg:0,status:'day-complete',attempts:1,attemptsThisLeg:1,retries:0,completed:[rec],reason:''};
const oldRaw=JSON.stringify(fixture),oldJournalRaw=JSON.stringify({seen:[0,1],completed:{first:{count:2,best:420,distance:19000}},history:[{route:'first',outcome:'complete',time:420,distance:19000,altitude:300,landings:1,discovered:2}]});
const port=Number(process.env.SCALE_TEST_PORT||8796), root=process.env.CAMPAIGN_TEST_ROOT||path.resolve(__dirname,'../..');
(async()=>{
 const server=spawn('python',['-m','http.server',String(port),'--bind','127.0.0.1'],{cwd:root,stdio:'ignore'});
 let browser;
 try{
  await new Promise(r=>setTimeout(r,350));
  const options=process.env.CHROMIUM_MODULE? await (async()=>{const p=(await import(process.env.CHROMIUM_MODULE)).default;return {executablePath:await p.executablePath(),args:p.args.filter(a=>a!=="--single-process")}})():{headless:true};
  browser=await chromium.launch(options);
  const context=await browser.newContext({viewport:{width:844,height:390}});
  await context.addInitScript(([legacy,oldRaw,oldJournal,oldJournalRaw])=>{
   if(!localStorage.getItem(legacy))localStorage.setItem(legacy,oldRaw);
   if(!localStorage.getItem(oldJournal))localStorage.setItem(oldJournal,oldJournalRaw);
  },[legacy,oldRaw,oldJournal,oldJournalRaw]);
  let p=await context.newPage(), url='http://127.0.0.1:'+port+'/index.html';
  p.on('pageerror',e=>console.error('pageerror',e.message));
  const ready=async (query='?compat=1')=>{await p.goto(url+query);await p.waitForFunction(()=>typeof window.asterFlightStatus==='function',null,{timeout:120000});};
  const status=()=>p.evaluate(()=>window.asterFlightStatus());
  const raws=()=>p.evaluate(keys=>Object.fromEntries(keys.map(k=>[k,localStorage.getItem(k)])),[key,legacy,journal,oldJournal]);
  await ready();let st=await status();assert.equal(st.mapScale,1);assert.equal(st.campaign.completedLegs,1);assert(st.campaign.mission.distance>44000);assert.equal(st.campaign.mission.distance,st.campaign.mission.sourceDistanceMeters);
  assert.deepEqual(await raws(),{[key]:null,[legacy]:oldRaw,[journal]:null,[oldJournal]:oldJournalRaw});
  await p.locator('#introSettings').click({force:true});await p.locator('#journalButton').click({force:true});
  assert.match(await p.locator('#journalFlights').textContent(),/19\.0 km \(legacy 0\.6×\)/);
  assert.match(await p.locator('#journalRoutes').textContent(),/7:00 \(legacy 0\.6×\)/);
  await p.locator('#journalClose').click({force:true});await p.locator('#backMenu').click({force:true});
  assert.equal((await raws())[journal],null);
  console.log('PASS legacy campaign and journal visible, original keys intact, new keys absent (no forced write)');
  await p.locator('#campaignSlot .campaign-action').click({force:true});await p.waitForFunction(()=>window.asterFlightStatus().campaign.status==='active');
  let raw=await raws(),canonical=JSON.parse(raw[key]);
  assert.equal(raw[legacy],oldRaw);assert.equal(canonical.completed.length,1);assert.equal(canonical.completed[0].mapScale,.6);assert.equal(canonical.completed[0].distance,28000);assert.equal(canonical.completed[0].time,650);
  console.log('PASS explicit Continue migrates compressed history without inflating time or distance');
  // Cross-version lock and canonical precedence: an actual same-origin old key
  // mutation is ignored after V48 writes, even if the old record is reset.
  const newRaw=raw[key];await p.evaluate(([k,v])=>localStorage.setItem(k,v),[legacy,JSON.stringify({...fixture,completed:[],day:1,status:'ready'})]);
  assert.equal((await raws())[key],newRaw);
  await p.close();p=await context.newPage();await ready();
  assert.equal((await status()).campaign.completedLegs,1);
  console.log('PASS canonical state survives legacy reset on reload');
  // Same short fictional delivery explicitly marked as full scale is invalid;
  // it must not pass old compressed distance/flight-time floors.
  await p.evaluate(([k,v])=>localStorage.setItem(k,v),[key,JSON.stringify({...fixture,completed:[{...rec,mapScale:1}]})]);await ready();
  assert.equal((await status()).campaign.completedLegs,0);
  console.log('PASS falsely short full-scale completion rejected');
  await p.evaluate(([k,v])=>localStorage.setItem(k,v),[key,JSON.stringify({...fixture,completed:[rec]})]);await ready();
  assert.equal((await status()).campaign.completedLegs,0);
  console.log('PASS markerless canonical completion rejected (legacy default only comes from legacy key)');
  const genuinelyFull={...rec,mapScale:1,time:1200,distance:46000,airborneTime:1100};
  await p.evaluate(([k,v])=>localStorage.setItem(k,v),[key,JSON.stringify({...fixture,completed:[genuinelyFull]})]);await ready();
  assert.equal((await status()).campaign.completedLegs,1);
  console.log('PASS full-scale completion accepted under full-scale thresholds');
  // Enter a real free flight and let the simulation clock run; reload then
  // invokes normal pagehide journal recording. Legacy and new stats must remain
  // separately labelled, preserving original saved history.
  await ready('?compat=1&route=free&departure=airport&sound=off');
  await p.locator('#start').click({force:true});
  await p.waitForFunction(()=>window.asterFlightStatus().started&&window.asterFlightStatus().time>=8.1,null,{timeout:45000});
  await ready('?compat=1&route=free&departure=airport&sound=off');
  raw=await raws();assert.equal(raw[oldJournal],oldJournalRaw);
  const mixed=JSON.parse(raw[journal]);assert.equal(mixed.history[0].mapScale,1);
  assert.equal(mixed.history[1].mapScale,.6);assert.equal(mixed.history[1].distance,19000);assert.equal(mixed.completed.first.best,420);
  console.log('PASS real free-flight journal save preserves old metrics and distinguishes new 1:1 history');
  await context.close();
  const noLock=await browser.newContext({viewport:{width:844,height:390}});
  await noLock.addInitScript(([legacy,oldRaw])=>{
    Object.defineProperty(navigator,'locks',{value:undefined});
    localStorage.setItem(legacy,oldRaw);
  },[legacy,oldRaw]);
  p=await noLock.newPage();await ready();
  assert.equal((await status()).campaign.completedLegs,1);
  await p.locator('#campaignSlot .campaign-action').click({force:true});
  await p.waitForFunction(()=>window.asterFlightStatus().campaign.status==='active');
  raw=await raws();assert.equal(raw[key],null);assert.equal(raw[legacy],oldRaw);
  assert.match(await p.locator('#saveWarning').textContent(),/Safe story saving requires/);
  console.log('PASS lockless browser plays in-memory with explicit warning and cannot mutate legacy/canonical save');
  await noLock.close();
  // Real public-equivalent WebGL entry uses unforced full DTM and actual renderer.
  if(process.env.SKIP_SCALE_WEBGL!=='1'){
   const g=await browser.newContext({viewport:{width:844,height:390},hasTouch:true,isMobile:true,deviceScaleFactor:1});
   p=await g.newPage();p.on('pageerror',e=>console.error('WebGL pageerror',e.message));await ready('?quality=low&weather=clear&light=day&sound=off');
   st=await status();assert.equal(st.mapScale,1);assert.deepEqual(st.sourcePositionMeters,st.physicalPositionMeters);
   assert.equal(st.physicalAltitudeMeters,st.y);assert.equal(st.terrainData.mode,'full');
   console.log('WEBGL',JSON.stringify({terrainData:st.terrainData,mode:st.renderer.mode,terrainCoverage:st.renderer.terrainCoverage}));
   assert.equal(st.renderer.mode,'WebGL2');assert.equal(st.phase,'parked');assert(st.terrainData.complete&&st.terrainData.verified);assert.equal(st.renderer.terrainCoverage.landTiles,954,JSON.stringify(st.renderer.terrainCoverage));
   await p.screenshot({path:process.env.SCALE_SCREENSHOT||'/tmp/flyhy-v48-real-entry.png'});await g.close();
  }
 }finally{await browser?.close();server.kill()}
})().catch(e=>{console.error(e);process.exitCode=1});
