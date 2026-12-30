const {chromium}=require('playwright-core'),assert=require('node:assert/strict'),fs=require('node:fs');
(async()=>{
 const {makeFlightRelease}=await import('../src/adapters/flight-release.js'),{createCampaignEngine}=await import('../src/story/campaign-engine.js');
 const engine=createCampaignEngine(makeFlightRelease().campaignWorld()),legs=engine.legs;
 const receipts=legs.map(t=>engine.validateCompletedRecord({id:t.id,day:t.day,leg:t.leg,from:t.legData.from,to:t.legData.to,aircraft:'prop',time:2000,distance:65000,airborneTime:1900,sinkRate:1,mapScale:1,optionalWaypoints:[]},t));
 assert(receipts.every(Boolean));
 const b=await chromium.launch({executablePath:process.env.CHROMIUM_BINARY,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
 const p=await b.newPage({viewport:{width:844,height:390},hasTouch:true,isMobile:true,deviceScaleFactor:0.5,reducedMotion:"reduce"});
 let errors=[],log=[],req=[];
 p.on('pageerror',e=>{console.log(e.message);errors.push(e.message)});p.on('request',r=>{if(r.url().includes('cinematics/'))req.push(r.url())});
 const wait=fn=>p.waitForFunction(fn,null,{timeout:150000});
 const snap=()=>p.evaluate(()=>{let s=engineRebuildStatus();return [s.mission.id,s.clock.tick,s.presentationSuspended,s.running,s.storyScene.phase,s.storyScene.film.time,s.storyScene.film.source,s.storyScene.choice]});
 const click=sel=>p.locator(sel).click({timeout:180000});
 const save=async i=>{
  const t=legs[Math.min(i,7)],state=engine.deserializeCampaign({version:1,day:t.day,leg:t.leg,status:i===8?'finished':'ready',completed:receipts.slice(0,i),attempts:i});
  assert.equal(state.completed.length,i);
  await p.evaluate(raw=>{const key='flyhy-island-link-campaign-v2-scale100';localStorage.setItem(key,raw);dispatchEvent(new StorageEvent('storage',{key,newValue:raw}))},engine.serializeCampaign(state));
 };
 try{
  // Day 1 first-time playback has its own test. Exercise the repeat briefing here.
  const {openingFilm}=await import('../src/story/offline-media.js');
  await p.addInitScript(key=>localStorage.setItem(key,'watched'),'aster-coast-opening-film-'+openingFilm.sha256);
  await p.goto(process.argv[2]+'?quality=low',{waitUntil:'domcontentloaded',timeout:180000});await p.waitForFunction(()=>typeof engineRebuildStatus==='function',null,{timeout:180000});assert.equal(req.length,0);
  for(let i=Number(process.env.FIRST_LEG||0);i<8;i++){
   await save(i);await click('#start');await wait(()=>engineRebuildStatus().storyScene.film?.time>.1);
   let before=await snap();assert.equal(before[0],legs[i].id);assert(before[6].includes('/'+String(2*i+1).padStart(2,'0')+'-'));
   await p.waitForTimeout(350);let after=await snap();assert(after[2]&&!after[3]&&after[1]===before[1]&&after[5]>before[5]);
   if(!i){await p.screenshot({path:process.argv[3]+'.png'});await click('.aster-film:visible .aster-film-back');assert.equal((await snap())[4],'idle');await click('#start');await wait(()=>engineRebuildStatus().storyScene.film?.time>.1)}
   if(i===1)await click('.aster-film:visible .aster-film-skip');
   else await p.evaluate(()=>document.querySelector('.aster-film:not([hidden]) video').playbackRate=8);
   await wait(()=>!engineRebuildStatus().storyScene.film?.active);
   let lines=0;
   while((await snap())[4]==='opening'&&lines++<20){
    if((await snap())[7])await p.locator('.offline-choice').first().click();else await click('.offline-next');
   }
   await wait(()=>engineRebuildStatus().running&&engineRebuildStatus().clock.tick>0);
   let flight=await snap();assert.equal(flight[0],legs[i].id);assert(!flight[2]);
   log.push({before,after,lines,flight});console.log('PASS',JSON.stringify(log.at(-1)));
   await p.evaluate(()=>document.querySelector('#story-return').click());await wait(()=>!engineRebuildStatus().running);
  }
  await p.route('**/15-the-return.mp4',r=>r.abort());await click('#start');await wait(()=>document.querySelector('.offline-line').textContent.includes('carbon copy'));
  assert(!(await snap())[3]);await click('.offline-back');console.log('PASS retry and missing media fallback');
  await save(8);await click('#start');await wait(()=>engineRebuildStatus().storyScene.film.time>.1);assert.equal((await snap())[4],'epilogue');await click('.aster-film:visible .aster-film-skip');
  for(let i=0;i<20&&(await snap())[4]!=='idle';i++){
   if((await snap())[7])await p.locator('.offline-choice').first().click();
   else if((await snap())[6]){await wait(()=>engineRebuildStatus().storyScene.film.time>.1);await p.evaluate(()=>document.querySelector('.aster-film:not([hidden]) video').playbackRate=8);await wait(()=>!engineRebuildStatus().storyScene.film.active)}
   else await click('.offline-next');
  }
  assert.equal(await p.evaluate(()=>engineRebuildStatus().storyHistory.epilogue),'complete');assert.deepEqual(errors,[]);console.log('PASS final resume + reunion');
 }catch(e){console.log(e,await snap().catch(()=>null),(await p.locator('body').innerText()).slice(-460));process.exitCode=1}
 finally{fs.writeFileSync(process.argv[3]+'.json',JSON.stringify({log,errors,req},null,2));await b.close()}
})()
