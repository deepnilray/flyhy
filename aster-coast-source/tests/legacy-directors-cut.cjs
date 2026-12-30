const {chromium}=require('playwright-core'),assert=require('node:assert/strict');
(async()=>{
 const {makeFlightRelease}=await import('../src/adapters/flight-release.js'),{createCampaignEngine}=await import('../src/story/campaign-engine.js');
 const legs=createCampaignEngine(makeFlightRelease().campaignWorld()).legs;
 const receipts=legs.map(t=>({id:t.id,day:t.day,leg:t.leg,from:t.legData.from,to:t.legData.to,aircraft:'prop',time:2000,distance:65000,airborneTime:1900,sinkRate:1,optionalWaypoints:[]}));
 const b=await chromium.launch({executablePath:process.env.CHROMIUM_BINARY,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
 const p=await b.newPage({viewport:{width:780,height:390},hasTouch:true,isMobile:true,deviceScaleFactor:.5});
 p.on('pageerror',e=>console.error(e.message));
 try{
  await p.goto(process.argv[2],{waitUntil:'domcontentloaded',timeout:180000});
  await p.waitForFunction(()=>typeof asterFlightStatus==='function',null,{timeout:180000});
  for(let i=0;i<8;i++){
   const t=legs[i];
   await p.evaluate(save=>{
    const key='flyhy-island-link-campaign-v2-scale060';
    localStorage.setItem(key,JSON.stringify(save));dispatchEvent(new StorageEvent('storage',{key}));
   },{version:1,day:t.day,leg:t.leg,completed:receipts.slice(0,i),attempts:i+1,attemptsThisLeg:i%2,status:'ready'});
   assert.equal(await p.evaluate(()=>asterFlightStatus().campaign.mission.id),t.id);
   await p.locator('#campaignSlot button').first().tap({timeout:90000});
   await p.waitForFunction(()=>asterFlightStatus().cinematic.film?.time>.05,null,{timeout:90000});
   let a=await p.evaluate(()=>[asterFlightStatus().cinematic.film.source,flyhyFlightTelemetry32().time]);
   assert(a[0].includes('/'+String(2*i+1).padStart(2,'0')+'-'));await p.waitForTimeout(250);
   assert.equal(await p.evaluate(()=>flyhyFlightTelemetry32().time),a[1]);
   console.log('PASS',t.id,a[0].split('/').pop(),a[1]);
   await p.locator('.aster-film:visible .aster-film-back').tap({timeout:60000});
   await p.waitForFunction(()=>!asterFlightStatus().cinematic.active);
  }
 }finally{await b.close()}
})();
