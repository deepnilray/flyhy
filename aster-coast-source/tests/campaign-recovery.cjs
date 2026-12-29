// Isolated menu/controller regression, independent of the input pilot. Use
// real Chromium storage, Web Locks, scripts, buttons, scene logic and events.
// A parked-aircraft fixture and inert presentation replace world rendering.
// No simulated air time or deliveries are attributed to this suite.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{
 let server,b;
 try{
  const {createServer}=await import('vite');
  const {makeFlightRelease}=await import('../src/adapters/flight-release.js');
  const {createCampaignEngine}=await import('../src/story/campaign-engine.js');
  const {CAMPAIGN_KEY}=await import('../src/adapters/release-physics/world-units.js');
  const engine=createCampaignEngine(makeFlightRelease().campaignWorld());
  const receipts=engine.legs.map(l=>engine.validateCompletedRecord({id:l.id,day:l.day,leg:l.leg,from:l.legData.from,to:l.legData.to,aircraft:l.legData.aircraft,time:1900,airborneTime:1800,distance:70000,mapScale:1,sinkRate:1},l));
  assert(receipts.every(Boolean));
  const fixture=`
    import './style.css';
    import {createPlayController} from './story/play-controller.js';
    import {makeFlightRelease} from './adapters/flight-release.js';
    const f=makeFlightRelease(),w=f.campaignWorld();
    const spawn=o=>{
     if(window.rejectSpawn)throw Error('Fixture launch failure');
     const a=f.airfields.find(a=>a.id===o.departure);
     return {phase:'parked',aircraft:o.aircraft,x:a.x,z:a.z,y:w.surfaceElevation(a.x,a.z),speed:0,landings:0,crashes:0,time:0,dist:0};
    };
    const play=createPlayController({flight:{...f,spawnAc07:spawn,spawn}});
    let running=false;
    play.attachSession({
     async prepareAircraft(){if(window.delay)await new Promise(r=>window.unblock=r)},
     suspendPresentation:()=>!running,stop(){running=false},reset(){},start(){running=true;document.getElementById('reset').disabled=false},setEnvironment(){}
    });
    document.getElementById('loading').hidden=true;
    document.getElementById('start').disabled=false;
    window.inspectStory=()=>({...play.snapshot(),running});
  `;
  server=await createServer({server:{host:'127.0.0.1',hmr:false},logLevel:'error',plugins:[{name:'recovery-tests',enforce:'pre',transform(code,id){if(id.endsWith('/src/main.js'))return fixture}}]});
  await server.listen();
  const url='http://127.0.0.1:'+server.httpServer.address().port+'/?play=story';
  b=await chromium.launch({executablePath:process.env.CHROMIUM_BINARY,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  const ctx=await b.newContext({hasTouch:true,isMobile:true,viewport:{width:924,height:366}}),errors=[];
  const boot=async p=>{if(!p){p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));await p.goto(url)}else await p.reload();
   await p.waitForFunction(()=>window.inspectStory);return p};
  const inspect=p=>p.evaluate(()=>inspectStory());
  const click=(p,selector)=>p.locator(selector).first().tap();
  const start=p=>click(p,'#start');
  const scene=(p,phase)=>p.waitForFunction(k=>inspectStory().storyScene.phase===k,phase);
  const a=await boot(),other=await boot();
  await start(a);await scene(a,'opening');await start(other);
  await other.waitForFunction(()=>document.querySelector('#story-save-notice').textContent.includes('another tab'));
  assert(!(await inspect(other)).storyLock);await click(a,'.offline-back');await other.close();
  console.log('PASS competing tab cannot change the opening');
  await a.evaluate(()=>window.rejectSpawn=true);
  await start(a);await scene(a,'opening');await click(a,'.offline-skip');
  await a.waitForFunction(()=>document.getElementById('story-save-notice').textContent.includes('Fixture launch failure'));
  let state=await inspect(a);assert(!state.running&&!state.storyLock);assert.equal(state.campaign.attempts,0);
  await a.evaluate(()=>{window.rejectSpawn=false;window.delay=true});
  await start(a);await a.waitForFunction(()=>window.unblock);await click(a,'#free-mode');
  await a.evaluate(()=>window.unblock());await a.waitForFunction(()=>!inspectStory().storyLock);
  state=await inspect(a);assert(!state.running);assert.equal(state.campaign.status,'ready');
  await a.evaluate(()=>{window.delay=false});await click(a,'#story-mode');
  await start(a);await scene(a,'opening');await click(a,'.offline-skip');
  await a.waitForFunction(()=>inspectStory().running);
  await a.evaluate(()=>document.getElementById('reset').click());
  await a.waitForFunction(()=>inspectStory().running&&inspectStory().campaign.attempts===2);
  assert(!((await a.locator('#story-save-notice').textContent()).includes('Fixture launch failure')));
  await boot(a);state=await inspect(a);assert.equal(state.campaign.status,'ready');assert(state.campaign.resumeNotice);
  console.log('PASS failed aircraft load, switched mode during load, interrupted sortie policy and reset');
  for(const [i,l] of engine.legs.entries()){
   const seed={version:1,day:l.day,leg:l.leg,status:i===7?'finished':i===6?'leg-complete':'day-complete',pendingArrival:l.id,completed:receipts.slice(0,i+1)};
   await a.evaluate(([k,v])=>localStorage.setItem(k,v),[CAMPAIGN_KEY,JSON.stringify(seed)]);
   await boot(a);assert.equal(await a.locator('#start').textContent(),'RESUME HANDOVER');
   await start(a);await scene(a,'arrival');await click(a,'.offline-back');assert(!(await inspect(a)).storyLock);
   await start(a);await scene(a,'arrival');await boot(a);
   assert.equal((await inspect(a)).campaign.pendingArrival,l.id);
   await start(a);await scene(a,'arrival');await click(a,'.offline-skip');
   if(i===7){
    await scene(a,'epilogue');await boot(a);assert.equal(await a.locator('#start').textContent(),'RESUME EPILOGUE');
    await start(a);await scene(a,'epilogue');await click(a,'.offline-skip');
    assert.equal((await inspect(a)).storyHistory.epilogue,'complete');
    await start(a);assert.equal((await inspect(a)).campaign.completed.length,8);await start(a);
    await a.waitForFunction(()=>inspectStory().campaign.completed.length===0);
   }else{
    assert.equal(await a.locator('#start').textContent(),i===6?'NEXT LEG':'NEXT DAY');
    await start(a);await a.waitForFunction(()=>inspectStory().campaign.status==='ready');
    assert.equal((await inspect(a)).mission.id,engine.legs[i+1].id);
   }
   console.log('PASS handover Back, reload, skip and continue',l.id);
  }
  assert.deepEqual(errors,[]);
 }finally{await b?.close();await server?.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
