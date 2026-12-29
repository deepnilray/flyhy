const {chromium}=require('playwright'),fs=require('fs'),result={events:[],errors:[],requests:[]},assert=(v,m)=>{if(!v)throw Error(m)};
(async()=>{let b;try{
 b=await chromium.launch({executablePath:process.env.CHROMIUM_BINARY,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 const ctx=await b.newContext({viewport:{width:924,height:366},hasTouch:true,isMobile:true,reducedMotion:'reduce'}),p=await ctx.newPage();
 p.on('pageerror',e=>result.errors.push(e.message));p.on('request',r=>{if(r.url().includes('/cinematics/'))result.requests.push(r.url())});
 const state=()=>p.evaluate(()=>api.state()),film=()=>p.locator('.aster-film:not([hidden])');
 const touch=async cls=>await p.locator(cls).tap({timeout:15000});
 async function enterFilm(){
  for(let i=0;i<40;i++){
   const s=await state();assert(s.scene.phase!=='idle','epilogue unexpectedly closed');
   if(s.scene.filmPending==='epilogue')return;
   if(await p.locator('.offline-choices').isVisible())await touch('.offline-choice:first-child');else await touch('.offline-next');
  }throw Error('reunion marker missing');
 }
 async function watch(){
  const pre=await state();assert(!pre.scene.film.source,'preloaded movie');await touch('.offline-next');
  await p.waitForFunction(()=>api.state().scene.film?.active&&api.state().scene.film.time>.12,null,{timeout:25000});
  const s=(await state()).scene.film;assert(s.duration>11.8&&s.duration<11.9&&!s.muted&&s.source.includes('reunion-holistic-2dd1f477.mp4'),'wrong approved media or muted');
  assert(s.captions,'approved reunion default captions off');return s;
 }
 await p.goto(process.argv[2]);await p.waitForFunction(()=>window.ready);
 assert(result.requests.length===0,'media fetched on load');assert(await p.evaluate(()=>api.start('harbour-2','arrival')),'arrival did not open');await enterFilm();
 assert(result.requests.length===0,'film fetched during transcript');result.first=await watch();
 await film().locator('.aster-film-back').tap();let s=await state();assert(s.scene.phase==='idle'&&s.history.epilogue==='pending'&&!s.history.films.epilogue&&!s.scene.film.source,'Back did not preserve resumable film state');result.events.push('back');
 assert(await p.evaluate(()=>api.resume()),'epilogue cannot resume');await enterFilm();result.resumed=await watch();
 await film().locator('.aster-film-cc').tap();assert(!(await state()).scene.film.captions,'CC toggle off failed');await film().locator('.aster-film-cc').tap();assert((await state()).scene.film.captions,'CC toggle on failed');
 await film().locator('.aster-film-pause').tap();assert((await state()).scene.film.paused,'pause failed');await film().locator('.aster-film-pause').tap();
 await p.waitForFunction(()=>!api.state().scene.film.active&&api.state().history.films.epilogue==='finished',null,{timeout:25000});
 s=await state();assert(s.scene.phase==='epilogue'&&s.line==='The lamp is on.'&&!s.scene.film.source,'natural end did not continue exactly once');result.events.push('finished');
 await touch('.offline-back');assert(await p.evaluate(()=>api.resume()),'completed film epilogue could not resume');const count=result.requests.length;for(let i=0;i<20&&(await state()).scene.phase!=='idle';i++){assert(!(await state()).scene.film.active,'completed movie replayed');if(await p.locator('.offline-choices').isVisible())await touch('.offline-choice:first-child');else await touch('.offline-next')}
 s=await state();assert(s.history.epilogue==='complete'&&s.history.films.epilogue==='finished'&&result.requests.length===count,'completed film duplicate request or unfinished epilogue');result.events.push('no duplicate');
 await p.evaluate(()=>api.reset());assert(await p.evaluate(()=>api.start('harbour-2','arrival')),'second arrival');await enterFilm();await watch();await film().locator('.aster-film-skip').tap();s=await state();assert(s.line==="You don't have to explain it tonight."&&s.history.films.epilogue==='skip'&&!s.scene.film.source,'skip fallback transcript missing');result.events.push('skip');
 await p.evaluate(()=>api.reset());await p.route('**/cinematics/reunion-holistic-2dd1f477.mp4',r=>r.abort());assert(await p.evaluate(()=>api.start('harbour-2','arrival')),'error arrival');await enterFilm();await touch('.offline-next');await p.waitForFunction(()=>api.state().history.films.epilogue==='error',null,{timeout:20000});s=await state();assert(s.line==="You don't have to explain it tonight."&&!s.scene.film.source,'error fallback failed');result.events.push('error');
 await touch('.offline-back');await p.unroute('**/cinematics/reunion-holistic-2dd1f477.mp4');
 assert(await p.evaluate(()=>api.resume()),'missing movie permanently disabled epilogue');await enterFilm();await watch();
 await film().locator('.aster-film-skip').tap();assert((await state()).history.films.epilogue==='skip','unable to replace recovered error');result.events.push('recovered');
 assert(!result.errors.length,'page errors');result.pass=true;console.log('PASS approved actual movie, mobile touch, lazy media, default CC/toggle, pause, Back/resume, natural end, skip/missing exact transcript, no duplicate playback');
 }catch(e){result.errors.push(e.stack||String(e));console.error(e);process.exitCode=1}finally{fs.writeFileSync(process.argv[3],JSON.stringify(result,null,2));await b?.close()}})();
