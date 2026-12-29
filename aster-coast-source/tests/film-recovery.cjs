// Vite dev server. Hold real MP4 requests across both startup and stall
// deadlines. No replacement video, decoder, playback promises or timers.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM_BINARY,args:['--no-sandbox']});
 const url=new URL('tests/offline-film-fixture.html',process.argv[2]).href;
 async function interrupted(mode){
  const page=await b.newPage({hasTouch:true,viewport:{width:924,height:366}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  let requests=0,release,confirm;
  const retried=new Promise(resolve=>{confirm=resolve});
  const gate=new Promise(resolve=>{release=resolve});
  const snap=()=>page.evaluate(()=>api.snapshot());
  const tap=sel=>page.locator(sel.startsWith('#')?sel:'.aster-film:not([hidden]) .aster-film-'+sel).tap({timeout:5000});
  await page.route('**/cinematics/*.mp4',async r=>{
   requests++;if(requests===2)confirm();
   if((mode==='retry'||mode==='back')&&requests===1)return r.abort('failed');
   if(mode!=='retry')await gate;
   await r.continue().catch(()=>{});
  });
  await page.goto(url);await page.waitForFunction(()=>window.ready);
  const request=page.waitForRequest('**/cinematics/*.mp4');await tap('#play');await request;
  if(mode==='back'){
   await Promise.race([retried,page.waitForTimeout(5000)]);assert.equal(requests,2);
   await tap('back');release();await page.waitForTimeout(600);
   assert.deepEqual(await page.evaluate(()=>api.events),['menu']);assert.equal((await snap()).source,null);
  }else{
   if(mode!=='retry'){
    await page.waitForTimeout(350);
    if(mode==='pause')await tap('pause');
    else await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'))});
    await page.waitForTimeout(15500);
    const s=await snap();assert(s.active&&s.paused&&s.readyState===0);assert.equal(requests,1);
    if(mode==='hide')await page.evaluate(()=>{delete document.hidden;document.dispatchEvent(new Event('visibilitychange'))});
    release();await tap('start');
   }
   await page.waitForFunction(()=>api.snapshot().time>.12,null,{timeout:12000});
   if(mode==='retry')assert.equal(requests,2);
   assert(!(await snap()).muted);await tap('skip');assert.deepEqual(await page.evaluate(()=>api.events),['skip']);
  }
  assert.deepEqual(errors,[]);console.log('PASS',mode,'requests',requests);await page.close();
 }
 try{await Promise.all(['retry','pause','hide','back'].map(interrupted))}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
