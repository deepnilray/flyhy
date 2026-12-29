// Mobile HUD/configuration regression against the actual served game.
// Run: node runtime-vXX/tests/hud-layout.cjs
// Optional: PLAYWRIGHT_MODULE, CHROMIUM_MODULE, HUD_TEST_PORT, HUD_TEST_ROOT,
// HUD_TEST_WEBGL=1 (actual 3D rather than low-memory compatibility renderer).
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=process.env.HUD_TEST_ROOT||path.resolve(__dirname,'../..');
const port=Number(process.env.HUD_TEST_PORT||8798);
const webgl=process.env.HUD_TEST_WEBGL==='1';
const base='http://127.0.0.1:'+port+'/index.html?'+(webgl?'':'compat=1&')+'quality=low&sound=off&route=free&aircraft=jet&weather=clear&light=day&frameLimit=30';
let browser;const sleep=ms=>new Promise(r=>setTimeout(r,ms));
function inspect(p){return p.evaluate(()=>{
 const d=asterFlightStatus(),W=innerWidth,H=innerHeight,center=[W*.3,H*.24,W*.7,H*.7];
 const rect=e=>{let r=e.getBoundingClientRect();return [r.left,r.top,r.right,r.bottom]};
 const visible=e=>{let r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>0&&r.height>0&&s.visibility==='visible'&&s.display!=='none'&&+s.opacity>.1};
 const overlap=(a,b)=>Math.min(a[2],b[2])-Math.max(a[0],b[0])>.1&&Math.min(a[3],b[3])-Math.max(a[1],b[1])>.1;
 const nodes=['.hud','.mission','#orientation','#fullFlightControls','#fullFlapGroup','#fullTrimGroup','#toast','#stick','#powerUp','#powerDown','#groundBrake','.flightAxes'];
 const ids=['stick','noseUp','noseDown','rudderLeft','rudderRight','powerUp','powerDown','groundBrake','bankAssist','map','mapToggle','mapScaleToggle','camera','settings','photo','soundToggle','fullGear','fullConfigToggle','fullFlapUp','fullFlapDown','fullTrimUp','fullTrimDown'];
 const hits=ids.map(id=>{const e=document.getElementById(id);if(!e||!visible(e))return null;let r=e.getBoundingClientRect();const n=[.05,.25,.5,.75,.95].flatMap(a=>[.05,.25,.5,.75,.95].map(b=>document.elementFromPoint(r.left+r.width*a,r.top+r.height*b)?.closest('button,#stick,#map')?.id)).filter(x=>x===id).length;return {id,n}}).filter(Boolean);
 return {W,H,model:d.settings.physicsMode,phase:d.phase,cam:d.cam,time:d.time,gear:d.gearTarget,flap:d.flapTarget,trim:d.trimAlpha,
  renderer:document.querySelector('#renderBadge').textContent,config:document.querySelector('#fullConfigToggle').getAttribute('aria-expanded'),
  detailsHidden:document.querySelector('#fullConfigDetails').hidden,summary:document.querySelector('#fullConfigSummary').textContent,
  centerObstructions:nodes.filter(s=>{let e=document.querySelector(s);return e&&visible(e)&&overlap(rect(e),center)}),hits,
  labels:[...document.querySelectorAll('.hud .instrument>span')].map(x=>({full:x.textContent,short:getComputedStyle(x,'::after').content}))};
})}
let samples=0;
function check(m,model,phase,expanded){assert.equal(m.model,model);assert.equal(m.phase,phase);assert.deepEqual(m.centerObstructions,[],[m.W,m.H,m.centerObstructions]);assert.equal(m.config,String(expanded));assert.equal(m.detailsHidden,!expanded);if(webgl)assert.match(m.renderer,/3D/);for(const {id,n} of m.hits){assert.equal(n,id==='stick'?13:25,[m.W,m.H,id,n]);if(id!=='stick')samples+=n}
 if(model==='accessible')assert(!m.hits.some(x=>x.id.startsWith('full')));else{assert(m.hits.some(x=>x.id==='fullGear'));assert.equal(m.hits.some(x=>x.id==='fullFlapUp'),expanded)}
 if(phase==='parked')assert(m.hits.some(x=>x.id==='groundBrake'));
 if(m.W<=700){assert.deepEqual(m.labels.map(x=>x.short),['"SPD"','"ALT"','"V/S"','"THR"']);assert(m.labels.every(x=>x.full.length>=7))}
}
async function tap(p,id){const r=await p.locator('#'+id).boundingBox();assert(r&&r.width>0,id);await p.touchscreen.tap(r.x+r.width/2,r.y+r.height/2)}
async function open(url){const context=await browser.newContext({viewport:{width:568,height:320},isMobile:true,hasTouch:true,deviceScaleFactor:1});const p=await context.newPage();await p.goto(url);await p.waitForFunction(()=>typeof asterFlightStatus==='function'&&!document.querySelector('#start').disabled,null,{timeout:180000});return {context,p}}
async function start(p,phase){await p.click('#start');await p.waitForFunction(phase=>asterFlightStatus().started&&asterFlightStatus().phase===phase,phase,{timeout:30000})}
(async()=>{const server=spawn('python',['-m','http.server',String(port),'--bind','127.0.0.1'],{cwd:root,stdio:'ignore'});try{
 await sleep(500);const opts=process.env.CHROMIUM_MODULE?await(async()=>{const m=(await import(process.env.CHROMIUM_MODULE)).default;return {executablePath:await m.executablePath(),args:m.args}})():{headless:true};browser=await chromium.launch(opts);
 // Fresh Accessible selection, real visible settings control and persisted Full.
 let {p,context}=await open(base+'&departure=airport');assert.equal((await inspect(p)).model,'accessible');await p.click('#introSettings');assert.equal(await p.locator('#physicsMode').inputValue(),'accessible');await p.locator('#physicsMode').selectOption('full');assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('flyhy-lofoten-settings-v1')).physicsMode),'full');await p.reload();await p.waitForFunction(()=>typeof asterFlightStatus==='function'&&!document.querySelector('#start').disabled,null,{timeout:180000});assert.equal((await inspect(p)).model,'full');await start(p,'parked');
 for(const [w,h] of [[568,320],[667,320],[667,375],[844,390]]){
  await p.setViewportSize({width:w,height:h});await p.waitForTimeout(100);check(await inspect(p),'full','parked',false);
  await p.locator('#fullConfigToggle').focus();await p.keyboard.press('Enter');await p.waitForFunction(()=>document.querySelector('#fullConfigToggle').getAttribute('aria-expanded')==='true');check(await inspect(p),'full','parked',true);
  await tap(p,'map');check(await inspect(p),'full','parked',true);await tap(p,'mapToggle');check(await inspect(p),'full','parked',true);await tap(p,'mapToggle');check(await inspect(p),'full','parked',true);
  await p.locator('#fullConfigToggle').focus();await p.keyboard.press('Space');await p.waitForFunction(()=>document.querySelector('#fullConfigToggle').getAttribute('aria-expanded')==='false');check(await inspect(p),'full','parked',false);
 }
 await context.close();
 ({p,context}=await open(base+'&departure=airport'));assert.equal((await inspect(p)).model,'accessible');await start(p,'parked');for(const [w,h] of [[568,320],[667,320],[667,375],[844,390]]){await p.setViewportSize({width:w,height:h});await p.waitForTimeout(100);check(await inspect(p),'accessible','parked',false)}await context.close();
 console.log('PASS responsive mobile Full/Accessible HUD, all chart states, keyboard disclosure, saved model; '+samples+' hit samples');
 }finally{await browser?.close();server.kill()}})().catch(e=>{console.error(e);process.exitCode=1})
