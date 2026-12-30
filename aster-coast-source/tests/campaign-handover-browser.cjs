const {chromium}=require('playwright'),fs=require('fs');
const url=process.argv[2],out=process.argv[3],assert=(v,m)=>{if(!v)throw Error(m)},report={errors:[],checks:[],pass:false};
(async()=>{let b,ctx;try{
 const {makeFlightRelease}=await import('../src/adapters/flight-release.js'),{createCampaignEngine}=await import('../src/story/campaign-engine.js');
 const engine=createCampaignEngine(makeFlightRelease().campaignWorld()),receipts=JSON.parse(fs.readFileSync(require('path').join(__dirname,'../verification/campaign-actual-solver-results.json'),'utf8')).story.completed;
 assert(receipts.every((r,i)=>engine.validateCompletedRecord(r,engine.legs[i])),'Prior accepted receipts invalid');
 const key='flyhy-island-link-campaign-v2-scale100',legacyHistory='aster-coast-last-light-dialogue-v1';
 const seed=JSON.stringify({version:1,day:5,leg:0,status:'day-complete',attempts:5,completed:receipts.slice(0,5)});
 b=await chromium.launch({executablePath:process.env.CHROMIUM_BINARY,headless:true,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage','--num-raster-threads=1']});
 ctx=await b.newContext({viewport:{width:924,height:366},deviceScaleFactor:1,isMobile:true,hasTouch:true,reducedMotion:'reduce'});
 await ctx.addInitScript(({key,seed,legacyHistory})=>{Object.defineProperty(navigator,'deviceMemory',{get:()=>4});Object.defineProperty(navigator,'hardwareConcurrency',{get:()=>4});if(!localStorage.getItem(key)){localStorage.setItem(key,seed);localStorage.setItem(legacyHistory,JSON.stringify({version:1,choices:{'d4-home':'struggle'},films:{},epilogue:'unseen'}))}},{key,seed,legacyHistory});
 const boot=async()=>{const p=await ctx.newPage();p.on('pageerror',e=>report.errors.push(e.message));await p.goto(url+(url.includes('?')?'&':'?')+'quality=low',{waitUntil:'domcontentloaded',timeout:120000});await p.waitForFunction(()=>typeof engineRebuildStatus==='function'&&engineRebuildStatus().presentationSuspended&&!document.querySelector('#loading')?.matches(':not([hidden])'),null,{timeout:120000,polling:250});return p};
 const snap=p=>p.evaluate(()=>{const s=engineRebuildStatus();return {status:s.campaign.status,day:s.campaign.day,receipts:s.campaign.completed.length,phase:s.storyScene.phase,mission:s.storyScene.mission,history:s.storyHistory,lock:s.storyLock,pending:s.pendingHandover,frozen:s.presentationSuspended,running:s.running,tick:s.clock.tick,frames:s.presentationFrames}});
 const wait=(p,fn)=>p.waitForFunction(fn,null,{timeout:120000,polling:150});
 const click=async(p,s)=>p.locator(s).tap();
 const p=await boot(),a=await snap(p);assert(a.status==='day-complete'&&a.receipts===5&&a.pending?.missionId==='ferry-1'&&a.frozen,'Legacy receipt did not recover pending Day5');assert((await p.locator('#start').textContent())==='RESUME HANDOVER','No pending handover label');report.checks.push('legacy current receipt recovered without rewriting flight data');
 await click(p,'#start');await wait(p,()=>engineRebuildStatus().storyScene.phase==='arrival');let s=await snap(p);assert(s.lock&&s.mission==='ferry-1'&&s.frozen,'Arrival lacks lease/frozen world');report.checks.push('actual offline arrival UI uses lease');
 // Test real browser Web Locks without another world allocation.
 const p2=await ctx.newPage();await p2.goto(new URL('loading-v38.css',url).href,{waitUntil:'domcontentloaded',timeout:120000}); // same origin; stop immediately after document starts
 const blocked=await p2.evaluate(async()=>{let held=false;await navigator.locks.request('flyhy-island-link-campaign-v2-scale060',{ifAvailable:true},lock=>{held=!!lock});return !held});assert(blocked,'Second tab obtained owned campaign lease');
 for(let i=0;i<25;i++){s=await snap(p);if(s.phase==='idle')throw Error('Arrival ended before choice');if(await p.locator('.offline-choices').isVisible())break;await click(p,'.offline-next')}
 assert((await p.locator('.offline-choice[data-choice=protected]').count())===1,'Day5 choice unavailable');await click(p,'.offline-choice[data-choice=protected]');s=await snap(p);assert(s.history.choices['d5-account']==='protected','Choice not persisted');
 // A noncooperative legacy/manual storage write from a real second page
 // should close the owned modal immediately, retain receipt and choice,
 // and never overwrite the new canonical data.
 const external=await p2.evaluate(key=>{const r=JSON.parse(localStorage.getItem(key));r.attempts+=1;const serialized=JSON.stringify(r);localStorage.setItem(key,serialized);return serialized},key);
 await wait(p,()=>engineRebuildStatus().storyScene.phase==='idle');s=await snap(p);assert(!s.lock&&s.pending?.missionId==='ferry-1'&&s.history.choices['d5-account']==='protected','External overwrite retained stale scene or lost choice');assert(await p.evaluate(key=>localStorage.getItem(key),key)===external,'External ledger overwritten');await p2.close();report.checks.push('real cross-tab storage event closes stale modal without overwriting receipt or choice');
 await click(p,'#start');await wait(p,()=>engineRebuildStatus().storyScene.phase==='arrival');
 await click(p,'.offline-back');await wait(p,()=>engineRebuildStatus().storyScene.phase==='idle');s=await snap(p);assert(!s.lock&&s.pending?.missionId==='ferry-1'&&s.receipts===5,'Back lost handover or lease');
 await p.reload({waitUntil:'domcontentloaded',timeout:120000});await wait(p,()=>typeof engineRebuildStatus==='function'&&engineRebuildStatus().presentationSuspended&&!document.querySelector('#loading')?.matches(':not([hidden])'));s=await snap(p);assert(s.pending?.missionId==='ferry-1'&&s.history.choices['d5-account']==='protected','Reload lost Day5 choice/pending');
 await click(p,'#start');await wait(p,()=>engineRebuildStatus().storyScene.phase==='arrival');for(let i=0;i<30;i++){s=await snap(p);if(s.phase==='idle')break;assert(!(await p.locator('.offline-choices').isVisible()),'Committed choice prompted twice');await click(p,'.offline-next')}
 s=await snap(p);assert(s.phase==='idle'&&!s.lock&&!s.pending&&s.receipts===5,'Completed handover still pending');assert((await p.locator('#start').textContent())==='NEXT DAY','Next Day label missing');report.checks.push('actual Back/reload resumes same receipt and immutable choice; handover completion releases lock');
 await click(p,'#start');await wait(p,()=>engineRebuildStatus().campaign.day===6&&engineRebuildStatus().campaign.status==='ready');s=await snap(p);assert(!s.running&&!s.lock&&s.receipts===5&&s.phase==='idle','Next Day launched flight or duplicated');report.checks.push('distinct Next Day progression; no auto flight');
 report.final=s;assert(!report.errors.length,'Page errors: '+report.errors.join(';'));report.pass=true;
 }catch(e){report.errors.push(String(e.stack||e));console.error(e.message);process.exitCode=1}finally{fs.writeFileSync(out,JSON.stringify(report,null,2));await ctx?.close();await b?.close()}})();
