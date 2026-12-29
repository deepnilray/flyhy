// Run from aster-coast-source. Only this private Vite server installs the
// test driver. The shipped bundle has no test clock or control override.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const dir=path.resolve(process.argv[2]||'campaign-results');
fs.mkdirSync(dir,{recursive:true});
const result={errors:[],checks:[],legs:[],screenshots:[]};
const log=(...args)=>console.log(new Date().toISOString(),...args);
const account=msg=>{result.checks.push(msg);log(msg)};
const write=()=>fs.writeFileSync(path.join(dir,'playthrough.json'),JSON.stringify(result,null,2));
const ids=['letters-1','cooler-1','classroom-1','catch-1','ferry-1','repair-1','harbour-1','harbour-2'];
const key='flyhy-island-link-campaign-v2-scale100';
result.run=process.env.INTERACTIONS?'controls':process.env.QUICK?'campaign':'combined';
result.aircraft=process.env.ALL_JET?'jet':'recommended';
const driver=`
 window.testFly=()=>{
  const status=window.engineRebuildStatus();
  window.testControl=pilot(flight.airfields,view.surfaceHeight,status.mission.departure,state.aircraft);
 };
 window.testAdvance=(seconds,paint=true)=>{
  // Fit each increment within the normal 250ms catch-up window. No state,
  // position, landing samples, collision tests or completion flags are set.
  const ticks=clock.tick+Math.round(seconds*60),before=state.phase;
  while(running&&!paused&&clock.tick<ticks){
   view.prepareSafety?.(state,.05);
   clock.advance(clock.last+Math.min(250,(ticks-clock.tick)*1000/60+.00001));
   if(state.phase!==before)break;
  }
  if(running&&paint){dirty=true;frame(clock.last,true)}
  return {phase:state.phase,time:state.time,tick:clock.tick,x:state.x,z:state.z,y:state.y,
   speed:state.speed,near:state.near,throttle:state.throttle,warning:state.warning,
   paused,running,info:window.testControl?.info?.(),landing:state.landingSample};
 };
`;
const plugin={name:'campaign-test-only',enforce:'pre',transform(code,id){
 if(!id.endsWith('/src/core/session.js'))return;
 for(const needle of ['pilotCommand(input.read())','function frame(ms){','if(!presentationSuspended)raf=requestAnimationFrame(frame);','return Object.freeze({'])assert(code.includes(needle),needle);
 return "import {pilot} from '/tests/campaign-pilot.mjs';\n"+code
  .replace('pilotCommand(input.read())','pilotCommand(window.testControl?window.testControl(state):input.read())')
  .replace('function frame(ms){','function frame(ms,manual=false){if(!manual&&running&&!paused){raf=requestAnimationFrame(frame);return}')
  .replace('if(!presentationSuspended)raf=requestAnimationFrame(frame);','if(!manual&&!presentationSuspended)raf=requestAnimationFrame(frame);')
  .replace('return Object.freeze({',driver+'\n return Object.freeze({');
}};
(async()=>{
 let server,browser,p;
 try{
  const {createServer}=await import('vite');
  server=await createServer({plugins:[plugin],server:{host:'127.0.0.1',port:0,hmr:false},logLevel:'error'});
  await server.listen();
  const base='http://127.0.0.1:'+server.httpServer.address().port;
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_BINARY,headless:true,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage','--num-raster-threads=1']});
  result.browser=browser.version();
  const ctx=await browser.newContext({viewport:{width:1000,height:480},hasTouch:true,isMobile:true,deviceScaleFactor:0.55,reducedMotion:'reduce'});
  await ctx.addInitScript(()=>{
   Object.defineProperty(navigator,'deviceMemory',{get:()=>4});
   Object.defineProperty(navigator,'hardwareConcurrency',{get:()=>4});
  });
  p=await ctx.newPage();p.setDefaultTimeout(90000);
  p.on('pageerror',e=>{result.errors.push(e.message);log(e.message)});
  p.on('console',m=>{if(m.type()==='error')log('console',m.text().slice(0,250))});
  const snap=()=>p.evaluate(()=>{
   const s=engineRebuildStatus(),f=s.state;
   return {scene:s.storyScene.phase,movie:s.storyScene.film,history:s.storyHistory,
    lock:s.storyLock,active:s.active,running:s.running,paused:s.paused,frozen:s.presentationSuspended,
    mission:s.mission.id,weather:s.mission.weather,aircraft:f.aircraft,model:f.fdmModel,
    phase:f.phase,mode:f.physicsMode??document.getElementById('flight-mode').value,tick:s.clock.tick,throttle:f.throttle,campaign:s.campaign,
    start:document.getElementById('start').textContent,nav:document.getElementById('story-cue-route').textContent};
  });
  const tap=async sel=>{if(!sel.startsWith('.offline-'))log('tap',sel);await p.locator(sel).first().tap()};
  const wait=fn=>p.waitForFunction(fn,null,{polling:100,timeout:260000});
  const image=async name=>{
   if(process.env.ALL_JET&&['title','navigation'].includes(name))return;
   await p.screenshot({scale:'css',path:path.join(dir,name+'.png'),timeout:180000});
   result.screenshots.push(name);write();
  };
  const boot=async reload=>{
   log(reload?'reload':'boot',base);
   if(reload)await p.reload({waitUntil:'domcontentloaded'});else await p.goto(base+'/?quality=low&play=story',{waitUntil:'domcontentloaded'});
   await wait(()=>typeof engineRebuildStatus==='function'||document.body.innerText.includes('LOAD INTERRUPTED'));
   assert(await p.evaluate(()=>!!window.testAdvance),await p.locator('body').innerText());
   const s=await snap();assert(s.frozen&&!s.running&&!s.lock);
   result.quality=await p.evaluate(()=>engineRebuildStatus().renderer.qualityPolicy);
   log('menu',s.mission,s.start,s.campaign.completed.length);
  };
  const start=async phase=>{
   await tap('#start');
   if(phase==='flight')await wait(()=>engineRebuildStatus().running);
   else await p.waitForFunction(phase=>engineRebuildStatus().storyScene.phase===phase,phase);
  };
  const dialogue=async phase=>{
   let lines=0;
   for(;lines<30;lines++){
    const s=await snap();if(s.scene!==phase)break;
    assert(s.frozen&&!s.running&&s.lock,phase+' live world or missing lease');
    if(await p.locator('.offline-choices').isVisible())await tap('.offline-choice');
    else if(await p.locator('.offline-next').textContent()==='Watch reunion'){
     await tap('.offline-next');
     await wait(()=>engineRebuildStatus().storyScene.film.time>.15||!!engineRebuildStatus().storyHistory.films.epilogue);
     const movie=(await snap()).movie;
     if(movie.active){
      await tap('.aster-film-pause');await image('reunion');
      await tap('.aster-film-cc');await tap('.aster-film-cc');await tap('.aster-film-mute');await tap('.aster-film-mute');
      await tap('.aster-film-pause');
      await wait(()=>!engineRebuildStatus().storyScene.film.active);
     }
     result.movie=(await snap()).history.films.epilogue;log('movie',result.movie);
    }else await tap('.offline-next');
   }
   assert(lines>0&&lines<30,phase+' dialogue stalled');
  };
  const advance=(seconds,draw)=>p.evaluate(([t,paint])=>window.testAdvance(t,paint),[seconds,draw]);
  await boot(false);await image('title');
  if(!process.env.QUICK){
   await start('opening');await image('opening');await tap('.offline-back');
   assert(!(await snap()).lock);await start('opening');await tap('.offline-skip');
   await wait(()=>engineRebuildStatus().running);
   await advance(.25,true);
   await tap('[data-control="flaps"]');await advance(.25,true);
   assert(await p.evaluate(()=>engineRebuildStatus().state.flaps>0));
   const box=await p.locator('[data-throttle]').boundingBox();
   await p.touchscreen.tap(box.x+box.width/2,box.y+box.height*.04);
   assert((await advance(.25,true)).throttle>.7);
   await tap('#pause');assert((await snap()).paused);
   await tap('#pause');await tap('.flight-secondary summary');await tap('#reset');await wait(()=>engineRebuildStatus().running&&engineRebuildStatus().clock.tick===0);
   await advance(.25,true);await tap('#story-return');assert(!(await snap()).lock);
   account('Opening Back, skip, real touch power, pause, resume, reset and menu');
   await tap('#free-mode');await p.selectOption('#aircraft','concorde');await tap('#story-mode');
   assert.equal(await p.inputValue('#aircraft'),'prop');assert(await p.isEnabled('#flight-mode'));
   await start('opening');await tap('.offline-skip');await wait(()=>engineRebuildStatus().running);
   await p.evaluate(()=>{window.testControl=()=>({throttleSet:1,rudder:1,roll:1,pitch:-1})});
   for(let n=0;n<12&&(await snap()).running;n++)await advance(10,false);
   let s=await snap();assert.equal(s.campaign.status,'failed');assert.equal(s.campaign.completed.length,0);
   await image('retry');await start('flight');await advance(.25,true);
   assert.equal((await snap()).campaign.retries,s.campaign.retries+1);
   await boot(true);assert((await snap()).campaign.resumeNotice);
   account('Free/Concorde switch, rejected departure, retry, interrupted live sortie and reload');
  }
  if(process.env.INTERACTIONS){
   assert.deepEqual(result.errors,[]);result.pass=true;return;
  }
  for(const [i,id] of ids.entries()){
   await p.evaluate(()=>{window.testControl=null});
   let s=await snap();assert.equal(s.mission,id);assert.equal(s.campaign.completed.length,i);
   if(process.env.ALL_JET)await p.selectOption('#aircraft','jet');
   await start('opening');await dialogue('opening');await wait(()=>engineRebuildStatus().running);
   s=await snap();assert(s.lock&&s.active&&!s.paused);assert.equal(s.mode,'accessible');
   log('flight',id,s.aircraft,s.weather);
   await p.evaluate(()=>window.testFly());
   let t=await advance(.25,i===0||!process.env.ALL_JET);const trace=[];
   assert((await snap()).nav.startsWith(i%2?'ENSH':'ENLK'));
   if(i===0){
    assert(await p.locator('[data-control="flaps"]').isVisible()||s.aircraft==='jet');
    await tap('[aria-label="Open flight chart"]');await tap('[aria-label="Change map range"]');
    assert.match(await p.getAttribute('.flight-chart canvas','aria-label'),/Kabelvåg/);
    await image('navigation');await tap('[aria-label="Close flight chart"]');
   }
   let air=false,final=false,landed=false;
   for(let n=0;n<240&&t.running;n++){
    assert(!t.paused,'unexpected pause');
    const time=t.time,near=t.info?.phase==='approach'||t.info?.phase==='nav'&&t.near<260&&t.time>380;
    t=await advance(near?3:60,false);
    if(!t.running)break;
    assert(t.time>time,'clock stopped');
    trace.push(t);
    if(n%5===0)log(id,t.phase,Math.round(t.time),Math.round(t.y),t.info);
    const firstAir=t.phase==='airborne'&&!air;
    const onFinal=!final&&t.phase==='airborne'&&t.info?.phase==='approach'&&t.near<80;
    const touchdown=t.phase==='landed'&&!landed;
    if(onFinal||(!process.env.ALL_JET&&(firstAir||touchdown))){
     await advance(0,true);
     await image(id+'-'+(firstAir?'airborne':onFinal?'approach':'rollout'));
    }
    air||=firstAir;final||=onFinal;landed||=touchdown;
   }
   s=await snap();
   const receipt=s.campaign.completed.at(-1);
   result.legs.push({id,weather:s.weather,aircraft:s.aircraft,model:s.model,trace,end:t,status:s.campaign.status,reason:s.campaign.reason,receipt});write();
   log('end',id,t.phase,t.time,t.warning,s.campaign.status,s.campaign.reason,receipt);
   assert.equal(s.campaign.completed.length,i+1);assert.equal(receipt.id,id);assert(air&&landed&&t.speed<=.65&&t.throttle<=.08);
   assert.equal(s.scene,'arrival');assert.equal(s.campaign.pendingArrival,id);
   assert.equal(s.campaign.status,i===7?'finished':i===6?'leg-complete':'day-complete');
   assert.equal(receipt.to,i%2?'airport':'leknes');
   assert.equal(receipt.aircraft,s.aircraft);
   assert.equal(s.weather,['maritime','overcast','maritime','snow','rain','overcast','maritime','clear'][i]);
   assert.equal(await p.evaluate(key=>JSON.parse(localStorage.getItem(key)).pendingArrival,key),id);
   await image(id+'-arrival');
   // Preserve the browser's actual, unedited store for reproduction.
   await ctx.storageState({path:path.join(dir,id+'-checkpoint.json')});
   if(i===0||i===7){
    await tap('.offline-back');assert.equal((await snap()).start,'RESUME HANDOVER');
    if(i===0&&(!process.env.QUICK||process.env.ALL_JET))await boot(true);
    await start('arrival');account(id+' interrupted handover resumed');
   }
   await dialogue('arrival');s=await snap();
   if(i===7){
    assert.equal(s.scene,'epilogue');await tap('.offline-back');assert.equal((await snap()).start,'RESUME EPILOGUE');
    await start('epilogue');await dialogue('epilogue');s=await snap();assert.equal(s.history.epilogue,'complete');
    assert.equal(Object.keys(s.history.choices).length,8);
    assert.equal(s.start,'RESTART STORY');assert(!s.lock);await image('ending');result.ending=s;
   }else{
    assert.equal(s.start,i===6?'NEXT LEG':'NEXT DAY');assert(!s.campaign.pendingArrival&&!s.lock);
    await tap('#start');await wait(()=>engineRebuildStatus().campaign.status==='ready');
   }
   write();
  }
  await tap('#start');assert.equal((await snap()).campaign.completed.length,8);
  await tap('#start');await wait(()=>engineRebuildStatus().campaign.completed.length===0);
  const fresh=await snap();assert.equal(fresh.mission,ids[0]);assert.deepEqual(fresh.history.choices,{});
  assert.equal(fresh.history.epilogue,'unseen');assert.equal(fresh.campaign.attempts,0);assert(!fresh.lock);
  account('Eight credited legs, seven day briefings, eight choices, final handover, epilogue and confirmed restart');
  assert.deepEqual(result.errors,[]);result.pass=true;write();
 }catch(e){
  result.failure=e.stack;console.error(e);process.exitCode=1;
  if(p&&!p.isClosed()){
   try{await p.screenshot({scale:'css',path:path.join(dir,'failure.png'),timeout:10000});result.last=await p.evaluate(()=>window.engineRebuildStatus?.().campaign)}catch{}
  }
 }finally{write();await browser?.close();await server?.close()}
})();
