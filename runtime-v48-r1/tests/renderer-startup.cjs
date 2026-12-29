// Required renderer module recovery regression against the real served game.
// Run: node runtime-vXX/tests/renderer-startup.cjs
// Optional: PLAYWRIGHT_MODULE, CHROMIUM_MODULE, RENDER_TEST_ROOT,
// RENDER_TEST_PORT, RENDER_TEST_DEPENDENCY, RENDER_TEST_OUTPUT.
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const path=require('node:path');
const fs=require('node:fs');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=process.env.RENDER_TEST_ROOT||path.resolve(__dirname,'../..');
const port=Number(process.env.RENDER_TEST_PORT||8798);
const runtime=fs.readFileSync(path.join(root,'index.html'),'utf8').match(/src="\.\/(runtime-v\d+(?:-r\d+)?)\/app\.js"/)?.[1];
assert(runtime,'Runtime entry not found');
const base='http://127.0.0.1:'+port+'/index.html?quality=low&sound=off&route=free&departure=airport&aircraft=jet&frameLimit=30';
const dependency=process.env.RENDER_TEST_DEPENDENCY||'chunk-FBX3BWZP.js';
const out=process.env.RENDER_TEST_OUTPUT;
if(out)fs.mkdirSync(out,{recursive:true});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const scope='**/'+runtime+'/';
let browser;
async function screenshot(p,name){if(out)try{await p.screenshot({path:path.join(out,name+'.png'),timeout:90000})}catch(error){console.warn('Screenshot not available:',name,error.message)}}
async function page(){const context=await browser.newContext({viewport:{width:667,height:375},isMobile:true,hasTouch:true,deviceScaleFactor:1});return{context,p:await context.newPage()}}
async function failure(p,reason){
 await p.waitForFunction(reason=>document.querySelector('#loadingCinema')?.dataset.progress==='interrupted'&&document.querySelector('#loadingRegion')?.textContent===reason&&!document.querySelector('.loading-retry').hidden,reason,{timeout:90000});
 const info=await p.evaluate(()=>({status:document.querySelector('#loadingRegion').textContent,stage:document.querySelector('.load-stage-label').textContent,label:document.querySelector('.loading-status').textContent,retryHidden:document.querySelector('.loading-retry').hidden,startDisabled:document.querySelector('#start').disabled,settingsDisabled:document.querySelector('#introSettings').disabled,compatHidden:document.querySelector('#compatibility').hidden,appReady:typeof window.asterFlightStatus==='function'}));
 assert.equal(info.status,reason);assert.equal(info.label,reason);assert.equal(info.stage,'LOAD INTERRUPTED');assert.equal(info.retryHidden,false);assert.equal(info.startDisabled,true);assert.equal(info.settingsDisabled,true);assert.equal(info.compatHidden,true);assert.equal(info.appReady,false);return info
}
async function ready(p,mode,compatLabel){
 await p.waitForFunction(()=>typeof window.asterFlightStatus==='function'&&!document.querySelector('#start').disabled&&document.querySelector('#loadingRegion').hidden,null,{timeout:180000});
 const info=await p.evaluate(()=>({mode:asterFlightStatus().renderer.mode,phase:asterFlightStatus().phase,started:asterFlightStatus().started,compatHidden:document.querySelector('#compatibility').hidden,compatLabel:document.querySelector('#compatibility').textContent}));
 assert.equal(info.mode,mode);assert.equal(info.phase,'parked');assert.equal(info.started,false);assert.equal(info.compatHidden,mode==='WebGL2');if(compatLabel)assert.match(info.compatLabel,compatLabel);
 await p.click('#start');await p.waitForFunction(()=>asterFlightStatus().started&&asterFlightStatus().phase==='parked',null,{timeout:30000});return info;
}
(async()=>{const server=spawn('python',['-m','http.server',String(port),'--bind','127.0.0.1'],{cwd:root,stdio:'ignore'});try{
 await sleep(500);
 const options=process.env.CHROMIUM_MODULE?await(async()=>{const m=(await import(process.env.CHROMIUM_MODULE)).default;return{executablePath:await m.executablePath(),args:[...m.args,'--use-angle=swiftshader','--enable-unsafe-swiftshader']}})():{headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']};
 browser=await chromium.launch(options);
 for(const [name,blockedModule] of [['dynamic renderer wrapper','world-render-resolution.js'],['transitive renderer dependency',dependency]]){
  const {context,p}=await page();let blocked=true,attempts=0,assetAborts=0;
  await p.route(scope+blockedModule,route=>{attempts++;return blocked?route.abort('failed'):route.continue()});
  if(name.startsWith('transitive')){
   // Independently preserve the optional original-aircraft fallback while
   // recovering the required module graph.
   await p.route(scope+'flyhy-assets-OPPYZO3G.js',route=>{assetAborts++;return route.abort('failed')});
  }
  await p.goto(base,{waitUntil:'domcontentloaded'});
  const interrupted=await failure(p,'Could not load the 3D renderer. Reload to try again.');
  assert(attempts>0,blockedModule+' was not requested');
  await screenshot(p,name.startsWith('dynamic')?'01-wrapper-interrupted':'03-transitive-interrupted');
  blocked=false;
  await p.locator('.loading-retry').click({force:true});
  const recovered=await ready(p,'WebGL2');
  assert(attempts>=2,'Retry must reload broken module graph');
  await screenshot(p,name.startsWith('dynamic')?'02-wrapper-recovered':'04-transitive-recovered');
  if(name.startsWith('transitive'))assert(assetAborts>0,'optional asset route was not exercised');
  console.log('PASS',name,JSON.stringify({blockedModule,attempts,interrupted,recovered,assetAborts}));
  if(name.startsWith('dynamic')){
   // Actual context loss retains the existing in-flight compatibility path.
   const lost=await p.evaluate(()=>{const gl=document.querySelector('#scene').getContext('webgl2');const ext=gl?.getExtension('WEBGL_lose_context');if(!ext)return false;ext.loseContext();return true});
   assert(lost,'WEBGL_lose_context unavailable in test');
   await p.waitForFunction(()=>asterFlightStatus().renderer.mode==='Canvas2D compatibility',null,{timeout:30000});
   assert.match(await p.locator('#compatibility').textContent(),/context was lost/i);
   console.log('PASS actual WebGL context loss uses truthful in-flight compatibility');
  }
  await context.close();
 }
 for(const [name,body,reason] of [
  ['missing renderer export','export {};','Could not load the 3D renderer. Reload to try again.'],
  ['renderer initialization error','export class WebGLView{constructor(){throw new Error("Injected renderer setup error")}}','Could not initialize the 3D renderer. Reload to try again.']
 ]){
  const {context,p}=await page();await p.route(scope+'world-render-resolution.js',route=>route.fulfill({status:200,contentType:'application/javascript',body}));await p.goto(base,{waitUntil:'domcontentloaded'});const info=await failure(p,reason);console.log('PASS',name,JSON.stringify(info));await context.close();
 }
 {const {context,p}=await page();let requests=0;await p.route(scope+'world-render-resolution.js',route=>{requests++;return route.abort('failed')});await p.goto(base+'&compat=1',{waitUntil:'domcontentloaded'});const info=await ready(p,'Canvas2D compatibility',/Compatibility renderer requested/);assert.equal(requests,0);console.log('PASS explicit compatibility bypasses 3D import',JSON.stringify(info));await context.close()}
 {const {context,p}=await page();await context.addInitScript(()=>{const original=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...args){if(type==='webgl2')return null;return original.call(this,type,...args)}});await p.goto(base,{waitUntil:'domcontentloaded'});const info=await ready(p,'Canvas2D compatibility',/WebGL2 is unavailable/);console.log('PASS genuine WebGL2 context unavailable remains playable',JSON.stringify(info));await context.close()}
}finally{await browser?.close();server.kill()}})().catch(error=>{console.error(error);process.exitCode=1});
