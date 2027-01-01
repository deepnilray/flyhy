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
  await page.goto(new URL(lesson?'landing-tutorial.html?quality=low':'?quality=low',base).href,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>document.querySelector('#loading').hidden&&!document.querySelector('#start').disabled);
  await page.evaluate(()=>document.fonts.ready);
  const buffer=()=>page.evaluate(()=>{const c=document.querySelector('#scene');return [c.width,c.height]});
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
  }
  assert.deepEqual(errors,[]);
  console.log('PASS',lesson?'Landing Practice':'Story and Free Flight','rotation, tap targets, resumed drawing buffer');
 }finally{await page.close()}
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_BINARY,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
 try{for(const lesson of [false,true])await verify(browser,lesson)}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
