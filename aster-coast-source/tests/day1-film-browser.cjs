const {chromium}=require('playwright-core'),fs=require('fs');
const assert=(v,m)=>{if(!v)throw Error(m)};
const report={errors:[],requests:[],checks:[]};
(async()=>{let browser;try{
 const {openingFilm:expected}=await import('../src/story/offline-media.js');
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_BINARY||'/usr/bin/chromium',headless:true,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
 const ctx=await browser.newContext({viewport:{width:844,height:390},hasTouch:true,isMobile:true,reducedMotion:'reduce',deviceScaleFactor:1});
 await ctx.addInitScript(()=>{Object.defineProperty(navigator,'deviceMemory',{get:()=>4});Object.defineProperty(navigator,'hardwareConcurrency',{get:()=>4});const p=WebGL2RenderingContext.prototype,g=p.getParameter;p.getParameter=function(q){const v=g.call(this,q);return q===this.MAX_TEXTURE_IMAGE_UNITS?Math.min(16,v):v}});
 const p=await ctx.newPage();p.on('pageerror',e=>report.errors.push(e.message));p.on('request',r=>{if(r.url().includes('/cinematics/'))report.requests.push(r.url())});
 const snap=()=>p.evaluate(()=>{const s=engineRebuildStatus();return {tick:s.clock.tick,frames:s.presentationFrames,callbacks:s.frameCallbacks,frozen:s.presentationSuspended,story:s.storyScene,film:s.openingFilm,running:s.running,campaign:s.campaign,mission:s.mission,history:s.storyHistory}});
 const wait=(f,timeout=90000)=>p.waitForFunction(f,null,{timeout});
 const film=()=>p.locator('.aster-film:not([hidden])');const story=()=>p.locator('.offline-story:not([hidden])');
 const tap=async(sel)=>p.locator(sel).tap({timeout:60000});
 const boot=async()=>{await p.goto(process.argv[2]+'?quality=low',{waitUntil:'domcontentloaded',timeout:120000});await wait(()=>typeof engineRebuildStatus==='function',240000);assert((await snap()).frozen,'menu not suspended')};
 await boot();assert(!report.requests.length,'eager media fetch');report.checks.push('no movie on menu');console.log('BOOT OK');
 await tap('#start');await wait(()=>engineRebuildStatus().openingFilm.active);
 if(await film().locator('.aster-film-start').isVisible())await film().locator('.aster-film-start').tap();
 await wait(()=>engineRebuildStatus().openingFilm.time>0.1);const a=await snap();await p.waitForTimeout(700);const b=await snap();assert(a.frozen&&b.frozen&&!a.running&&a.tick===b.tick&&a.frames===b.frames&&a.callbacks===b.callbacks,'film advanced live renderer/clock');assert(!b.film.muted&&Math.abs(b.film.duration-expected.duration)<.02&&b.film.source.endsWith(expected.src)&&b.film.time>a.film.time,'actual movie not playing');report.play=b;report.checks.push('actual unmuted native playback; no background frames/ticks');console.log('MOVIE OK');
 await film().locator('.aster-film-back').tap();assert(!(await snap()).film.active&&!(await snap()).film.source,'movie not released on Back');await tap('#start');await wait(()=>engineRebuildStatus().openingFilm.active&&engineRebuildStatus().openingFilm.time>0.1);report.checks.push('back/resume');
 // Observe a real native end of the approved movie, without spending another 40 seconds.
 await p.evaluate(()=>{const v=document.querySelector('.aster-film:not([hidden]) video');v.currentTime=Math.max(0,v.duration-.35)});
 await wait(()=>engineRebuildStatus().storyScene.phase==='opening');let s=await snap();assert(s.story.choice==='d1-father'&&!s.film.source&&!s.story.film?.active&&!report.requests.some(u=>u.includes('01-pencil')),'completed film repeated dialogue or did not release');await story().locator('.offline-choice:first-child').tap();assert((await snap()).history.choices['d1-father']==='ask','choice not saved');await story().locator('.offline-back').tap();await tap('#start');await wait(()=>engineRebuildStatus().storyScene.phase==='opening');assert(!(await snap()).film.active&&(await snap()).history.choices['d1-father']==='ask','film/choice did not persist on back');for(let i=0;i<15&&(await snap()).story.phase!=='idle';i++)await story().locator('.offline-next').tap();
 await wait(()=>engineRebuildStatus().running&&engineRebuildStatus().clock.tick>0,120000);s=await snap();assert(!s.frozen&&s.mission.id==='letters-1','flight not resumed or ID changed');report.flight=s;report.checks.push('native end → choice persists → flight starts');console.log('FLIGHT OK');
 // Independent new profile for skip and missing-media paths.
 await p.evaluate(()=>localStorage.clear());await boot();await tap('#start');await wait(()=>engineRebuildStatus().openingFilm.active);await film().locator('.aster-film-skip').tap();await wait(()=>engineRebuildStatus().storyScene.phase==='opening');assert(!(await snap()).film.source&&(await story().locator('.offline-line').textContent()).length>10,'skip fallback absent');report.checks.push('skip → detailed transcript');
 await p.evaluate(()=>localStorage.clear());await p.route('**/cinematics/day1-*.mp4',r=>r.abort());await boot();await tap('#start');await wait(()=>engineRebuildStatus().storyScene.phase==='opening');assert(!(await snap()).film.source&&(await story().locator('.offline-line').textContent()).length>10,'missing fallback absent');report.checks.push('failed media → detailed transcript');
 assert(!report.errors.length,'page errors: '+report.errors.join(';'));report.pass=true;console.log('PASS',report.checks.join('; '));
}catch(e){report.errors.push(e.stack||e.message);console.error(e);process.exitCode=1}finally{fs.writeFileSync(process.argv[3],JSON.stringify(report,null,2));await browser?.close()}})();
