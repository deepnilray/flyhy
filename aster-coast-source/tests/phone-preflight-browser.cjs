// Run with Playwright and a served production build, e.g.
// node tests/phone-preflight-browser.cjs http://127.0.0.1:4173/
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const base=new URL(process.argv[2]);
async function verify(browser,lesson){
 const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
 page.setDefaultTimeout(150000);
 const errors=[];
 page.on('pageerror',err=>errors.push(err.message));
 page.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
 try {
  const lessonURL='landing-tutorial.html?quality=low&aircraft=prop&departure=approach-helle&fdm=jsbsim&mode=full&weather=rain&light=dusk&play=story&unexpected=value';
  await page.goto(new URL(lesson?lessonURL:'?quality=low',base).href,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>document.querySelector('#loading').hidden&&!document.querySelector('#start').disabled);
  await page.evaluate(()=>document.fonts.ready);
  const buffer=()=>page.evaluate(()=>{const c=document.querySelector('#scene');return [c.width,c.height]});
  const setup={aircraft:'prop',departure:'approach-helle',mode:'full',fdm:'jsbsim',weather:'rain',light:'dusk',quality:'low'};
  if(lesson){
   const back=new URL(await page.locator('.tutorial-return').getAttribute('href'),page.url());
   assert.equal(back.pathname,new URL('index.html',base).pathname);
   assert.deepEqual(Object.fromEntries(back.searchParams),{play:'free',...setup});
  }else{
   const set=(id,value)=>page.selectOption('#'+id,value);
   const read=id=>page.locator('#'+id).inputValue();
   const tab=id=>page.locator('#'+id+'-mode').tap();
   const original=await read('aircraft'),originalMode=await read('flight-mode');
   await tab('free');
   const freeAircraft=original==='prop'?'jet':'prop';
   await set('aircraft',freeAircraft);
   await set('flight-mode','full');
   await set('departure','leknes');
   await tab('story');
   assert.equal(await read('aircraft'),original);
   assert.equal(await read('flight-mode'),originalMode);
   await tab('free');
   assert.equal(await read('flight-mode'),'full');
   assert.equal(await read('departure'),'leknes');
   assert.equal(await read('aircraft'),freeAircraft);
   await set('aircraft','prop');
   await set('fdm-engine','jsbsim');
   await set('departure','approach-helle');
   await set('aircraft','concorde');
   await tab('story');await tab('free');
   assert.equal(await read('aircraft'),'concorde');
   assert.equal(await read('departure'),'coast');
   assert.equal(await read('flight-mode'),'accessible');
   await set('aircraft','prop');
   assert.equal(await read('departure'),'approach-helle');
   assert.equal(await read('flight-mode'),'full');
   await set('weather-select','rain');await set('light-select','dusk');
   const entry=new URL(await page.locator('#landing-practice-entry').getAttribute('href'),page.url());
   assert.deepEqual(Object.fromEntries(entry.searchParams),setup);
   await set('weather-select','clear');await set('light-select','day');
   await set('departure','airport');await set('fdm-engine','standard');
   await set('aircraft','jet');await set('flight-mode','accessible');
   await tab('story');
   console.log('PASS independent Story and Free Flight choices and AC-07 approach restoration');
  }
  const initial=await buffer();
  assert(initial[0]>0&&initial[1]>initial[0]);
  for(const [width,height] of [[844,390],[568,320]]){
   await page.setViewportSize({width,height});
   await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
   assert.deepEqual(await buffer(),initial,'rotation cleared the suspended preview');
   for(const mode of lesson?['lesson']:['story','free']){
    if(!lesson)await page.locator('#'+mode+'-mode').click();
    const layout=await page.evaluate(mode=>{
     const card=document.querySelector('.launch');
     const selectors=['#start','#fullscreen',...(mode==='lesson'?['#tutorial-manual','.tutorial-return']:mode==='free'?['#landing-practice-entry']:['.story-detail summary'])];
     return selectors.filter(s=>{
      const n=document.querySelector(s),r=n.getBoundingClientRect();
      const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
      return r.top<0||r.bottom>innerHeight||r.left<0||r.right>innerWidth||r.height<44||!n.contains(hit)||card.scrollWidth>card.clientWidth;
     });
    },mode);
    assert.deepEqual(layout,[],mode+' at '+width);
   }
  }
  await page.locator('#start').click();
  await page.waitForFunction(()=>document.body.dataset.running==='true');
  await page.evaluate(()=>document.querySelector('#pause').click());
  await page.waitForFunction(()=>{const c=document.querySelector('#scene');return c.width>c.height});
  if(lesson){
   assert.equal(await page.locator('#tutorial-phase').textContent(),'MANUAL CONTROL');
   assert(await page.locator('#tutorial-takeover').isDisabled());
  }
  const more=page.locator('.flight-secondary summary');
  const map=page.locator('.flight-chart > button[aria-label="Open flight chart"]');
  const tray=page.locator('.flight-extra');
  const chart=page.locator('.chart-body:not(.afis-panel)');
  await map.click();
  await chart.waitFor({state:'visible'});
  await more.click();
  await tray.waitFor({state:'visible'});
  assert(await chart.isHidden());
  await map.click();
  assert(await tray.isHidden());
  if(!lesson){
   await page.locator('.flight-chart button[aria-label^="Contact"]').click();
   assert(await chart.isHidden());
   await more.click();
   assert(await page.locator('.afis-panel').isHidden());
   await more.click();
  }else{
   await map.click();
  }
  {
   await page.locator(lesson?'#tutorial-menu':'#story-return').tap();
   const menu=page.locator(lesson?'#tutorial-pause-menu':'#flight-pause-menu');
   const cancel=menu.locator(lesson?'#tutorial-cancel':'#cancel-flight-action');
   const tick=()=>page.evaluate(()=>engineRebuildStatus().clock.tick);
   const pausedTick=await tick();
   for(const id of lesson?['#tutorial-restart','#tutorial-exit']:['#restart-flight','#abandon-flight']){
    const action=menu.locator(id),box=await action.boundingBox();
    await action.tap();
    assert(await cancel.isVisible());
    assert(await cancel.evaluate(n=>document.activeElement===n));
    // Replay the second tap at the original coordinates, not on the moved button.
    await page.touchscreen.tap(box.x+box.width/2,box.y+box.height/2);
    assert(await menu.isVisible()&&await cancel.isHidden());
    assert.equal(await tick(),pausedTick);
    await action.tap();
    await page.keyboard.press('Escape');
    assert(await menu.isVisible()&&await cancel.isHidden());
    assert(await action.evaluate(n=>document.activeElement===n));
   }
   await menu.locator(lesson?'#tutorial-resume':'#resume-flight').tap();
   await page.waitForFunction(t=>engineRebuildStatus().clock.tick>t,pausedTick);
   console.log('PASS restart and exit double-tap protection, Escape, focus and resume');
  }
  assert.deepEqual(errors,[]);
  console.log('PASS',lesson?'Landing Practice':'Story and Free Flight','rotation, tap targets, resumed drawing buffer');
 }finally{await page.close()}
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_BINARY,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
 try{for(const lesson of [false,true])await verify(browser,lesson)}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
