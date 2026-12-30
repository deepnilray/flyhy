// Run only against a locally served production dist with HTTP Range support.
// Actual browser test: verify new readiness overlay, no simulation during it,
// real flight entry and visibility pause. Slow model response is QA only.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const url=process.argv[2],out=process.argv[3];fs.mkdirSync(out,{recursive:true});
(async()=>{let browser;const report={errors:[],checks:[],stages:[]};try{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_BINARY||'/usr/bin/chromium',headless:true,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
 const ctx=await browser.newContext({viewport:{width:844,height:390},hasTouch:true,isMobile:true,deviceScaleFactor:1,reducedMotion:'reduce'});
 await ctx.addInitScript(()=>{Object.defineProperty(navigator,'deviceMemory',{get:()=>4});Object.defineProperty(navigator,'hardwareConcurrency',{get:()=>4});const p=WebGL2RenderingContext.prototype,g=p.getParameter;p.getParameter=function(q){const v=g.call(this,q);return q===this.MAX_TEXTURE_IMAGE_UNITS?Math.min(16,v):v}});
 const p=await ctx.newPage();p.on('pageerror',e=>report.errors.push(e.message));
 const boot=async query=>{await p.goto(url+'?quality=low&'+query,{waitUntil:'domcontentloaded',timeout:120000});await p.waitForFunction(()=>typeof engineRebuildStatus==='function',null,{timeout:240000});assert(await p.evaluate(()=>engineRebuildStatus().presentationSuspended))};
 const wait=(f,t=120000)=>p.waitForFunction(f,null,{timeout:t});
 const stat=()=>p.evaluate(()=>{const s=engineRebuildStatus();return{time:performance.now(),running:s.running,paused:s.paused,tick:s.clock.tick,frames:s.presentationFrames,callbacks:s.frameCallbacks,frozen:s.presentationSuspended,native:s.state.fdmModel,film:s.openingFilm?.active,story:s.storyScene?.phase,mode:s.playMode,aircraft:s.state.aircraft}});
 async function monitor(){
  await p.evaluate(()=>{window.__readinessEvents=[];let prev='';const observe=()=>{const el=document.querySelector('#loading');const s=engineRebuildStatus();const row={at:performance.now(),visible:!!el&&!el.hidden&&el.dataset.sortieReadiness==='true',text:el?.querySelector('#loading-text')?.textContent??'',tick:s.clock.tick,running:s.running,film:s.openingFilm?.active??false,story:s.storyScene?.phase,callbacks:s.frameCallbacks,frozen:s.presentationSuspended};const key=JSON.stringify([row.visible,row.text,row.running]);if(key!==prev){window.__readinessEvents.push(row);prev=key}};new MutationObserver(observe).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden','data-running','data-sortie-readiness'],characterData:true});observe()});
 }
 async function takeResult(label){
  await wait(()=>engineRebuildStatus().running&&engineRebuildStatus().clock.tick>0);
  const rows=await p.evaluate(()=>window.__readinessEvents),live=await stat(),visible=rows.filter(x=>x.visible);
  assert(visible.length>0,'readiness overlay never shown');
  assert(visible.every(x=>x.tick===0&&!x.running&&!x.film&&x.story==='idle'&&x.frozen),'readiness overlapped video, simulation or normal RAF');
  assert(visible.every(x=>x.callbacks===visible[0].callbacks),'normal RAF ran during preparation');
  assert(!await p.locator('#loading[data-sortie-readiness=true]').count(),'overlay not released after launch');
  report.stages.push({label,rows,live});
 }
 await boot('play=story');await monitor();await p.locator('#start').tap({timeout:60000});
 await wait(()=>engineRebuildStatus().openingFilm.active);await p.locator('.aster-film-skip').tap();
 await wait(()=>engineRebuildStatus().storyScene.phase==='opening');
 const story=p.locator('.offline-story:not([hidden])');if(await story.locator('.offline-choice:first-child').isVisible())await story.locator('.offline-choice:first-child').tap();
 for(let i=0;i<15&&(await stat()).story!=='idle';i++)await story.locator('.offline-next').tap();
 await takeResult('Day1 native story');assert.equal((await stat()).native,'ac07-jsbsim');
 report.checks.push('Native story film/choice closed before preparation; zero physics/normal RAF until ready');
 await p.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});document.dispatchEvent(new Event('visibilitychange'))});
 await wait(()=>engineRebuildStatus().paused);const pa=await stat();await p.waitForTimeout(350);assert.equal((await stat()).tick,pa.tick);
 await p.evaluate(()=>{delete document.hidden;document.dispatchEvent(new Event('visibilitychange'))});assert((await stat()).paused);
 report.checks.push('Tab hidden pauses flight; return leaves paused until pilot resumes');
 await boot('play=free&departure=airport&aircraft=prop&mode=full');await monitor();
 // Real assets still load; QA adds delay only to model network responses.
 await p.route('**/*-webp.glb',async r=>{await new Promise(res=>setTimeout(res,500));await r.continue()});
 await p.locator('#aircraft').selectOption('concorde');await p.locator('#start').tap({timeout:60000});
 await wait(()=>document.querySelector('#loading[data-sortie-readiness=true]:not([hidden])'),60000);
 await p.screenshot({path:path.join(out,'actual-readiness-overlay.png'),timeout:120000});
 await takeResult('Free flight model change');assert.equal((await stat()).aircraft,'concorde');
 report.checks.push('Actual aircraft load with readiness status; overlay removed and selected aircraft starts');
 assert.deepEqual(report.errors,[]);report.pass=true;console.log('PASS',report.checks.join('; '));
}catch(e){report.error=e.stack??String(e);console.error(e);process.exitCode=1}finally{fs.writeFileSync(path.join(out,'launch-readiness-report.json'),JSON.stringify(report,null,2));await browser?.close()}})()
