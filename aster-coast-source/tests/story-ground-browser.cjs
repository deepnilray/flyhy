const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('fs'),path=require('path');
const out=process.argv[2]||'verification/story-ground-browser',url=process.argv[3]||process.env.QA_URL||'http://127.0.0.1:8795/',binary=process.env.CHROMIUM_BINARY;fs.mkdirSync(out,{recursive:true});
const errors=[],results={errors};
const assert=(x,msg)=>{if(!x)throw new Error(msg)};
(async()=>{
 const b=await chromium.launch({executablePath:binary,headless:true,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
 try {
 const ctx=await b.newContext({viewport:{width:924,height:366},hasTouch:true,reducedMotion:"reduce",isMobile:true,deviceScaleFactor:1,userAgent:'Mozilla/5.0 (Linux; Android 13; Pixel 6) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36'});
 await ctx.addInitScript(()=>{Object.defineProperty(navigator,'deviceMemory',{get:()=>4});Object.defineProperty(navigator,'hardwareConcurrency',{get:()=>4}); const p=WebGL2RenderingContext.prototype,g=p.getParameter; p.getParameter=function(q){const v=g.call(this,q);return q===this.MAX_TEXTURE_IMAGE_UNITS?Math.min(16,v):q===this.MAX_TEXTURE_SIZE?Math.min(4096,v):v}});
 const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error'&&!m.text().includes('favicon'))errors.push(m.text())});
 const snap=()=>p.evaluate(()=>{const s=engineRebuildStatus();return {scene:s.storyScene,running:s.running,paused:s.paused,tick:s.clock.tick,render:s.renderer.campaignApron,view:s.renderer.cameraView,profile:s.renderer.terrainProfile,phase:s.state.phase,power:s.state.throttle}});
 const screenshot=async name=>{if(process.env.QA_SCREENSHOTS==='1')try{await p.screenshot({path:path.join(out,name+'.png'),timeout:45000})}catch(e){(results.captureErrors??=[]).push({name,error:e.message})}};
 await p.goto(new URL('?quality=low',url).href,{waitUntil:'domcontentloaded',timeout:120000});
 await p.waitForFunction(()=>typeof engineRebuildStatus==='function'||!document.querySelector('#retry').hidden,null,{timeout:240000});
 results.boot=await snap();console.log('BOOT',JSON.stringify(results.boot));assert(results.boot.render.available,'ground unavailable');
 await p.locator('#start').tap();
 await p.waitForFunction(()=>engineRebuildStatus().storyScene.phase==='ground'&&engineRebuildStatus().renderer.campaignApron.active,null,{timeout:120000});
 results.initial=await snap();console.log('INITIAL',JSON.stringify(results.initial));assert(results.initial.tick===0&&!results.initial.running,'flight clock advanced during opening');assert(results.initial.render.characters===2&&results.initial.render.cargoVisible,'missing cast or parcels');
 const touch=await ctx.newCDPSession(p),forward=await p.locator('[data-walk=forward]').boundingBox();results.walkControl=forward;assert(forward.width>=44&&forward.height>=44,'undersized movement control');
 const initialPosition=results.initial.scene.position;await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:forward.x+forward.width/2,y:forward.y+forward.height/2}]});
 await p.waitForFunction(a=>{const b=engineRebuildStatus().storyScene.position;return Math.hypot(a.x-b.x,a.z-b.z)>.11},initialPosition,{timeout:90000});await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});results.manual=await snap();console.log('MANUAL',JSON.stringify(results.manual));
 const btn=p.locator('.ground-action');
 for(let i=0;i<3;i++){
  let s=await snap();assert(s.scene.index===i,'unexpected task index');
  if((await btn.textContent()).startsWith('Walk to'))await btn.tap();
  await p.waitForFunction(()=>!document.querySelector('.ground-action').disabled&&!document.querySelector('.ground-action').textContent.startsWith('Walk to')&&document.querySelector('.ground-action').textContent!=='Walking…',null,{timeout:180000});
  await btn.tap();await p.waitForFunction(()=>engineRebuildStatus().storyScene.dialogue===0,null,{timeout:30000});
  const shot=await snap();console.log('interaction',i,JSON.stringify(shot));(results.interactions??=[]).push(shot);
  assert(shot.tick===0&&!shot.running,'flight clock advanced midground');if(i===0){await p.waitForFunction(()=>engineRebuildStatus().renderer.cameraView.verticalFov===44,null,{timeout:90000});await screenshot('02-ingrid');}if(i===1){await p.waitForFunction(()=>{let s=engineRebuildStatus();return s.renderer.cameraView.verticalFov===50&&Math.abs(s.storyScene.position.pitch+.57)<.04},null,{timeout:120000});await screenshot('03-parcels');}if(i===2){await p.waitForFunction(()=>engineRebuildStatus().renderer.cameraView.verticalFov===44,null,{timeout:90000});await screenshot('04-eirik');}
  while((await snap()).scene.index===i){await btn.tap();await p.waitForTimeout(200)}
 }
 await p.waitForFunction(()=>engineRebuildStatus().storyScene.position.collected&&!engineRebuildStatus().renderer.campaignApron.cargoVisible,null,{timeout:90000});const ready=await snap();results.ready=ready;assert(ready.scene.position.collected&&!ready.render.cargoVisible,'cargo was not marked collected');
 await btn.tap();await p.waitForFunction(()=>engineRebuildStatus().running&&engineRebuildStatus().clock.tick>=3,null,{timeout:120000});
 const flight=await snap();results.flight=flight;assert(flight.view.mode==='cockpit'&&!flight.render.active&&!flight.render.cargoVisible,'ground scene leaked into flight');
 await p.evaluate(()=>document.querySelector('#pause').click());await p.waitForFunction(()=>engineRebuildStatus().paused,null,{timeout:90000});
 const throttle=await p.evaluate(()=>{const e=document.querySelector('[data-throttle]'),r=e.getBoundingClientRect(),h=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return{x:r.x,y:r.y,width:r.width,height:r.height,hit:e===h||e.contains(h)}});results.throttleControl=throttle;assert(throttle.width>=44&&throttle.height>=44&&throttle.hit,'throttle control absent or obscured after boarding');await p.evaluate(()=>document.querySelector('#pause').click());await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:throttle.x+throttle.width/2,y:throttle.y+2}]});await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await p.waitForFunction(()=>engineRebuildStatus().state.throttle>.8&&engineRebuildStatus().state.speed>0,null,{timeout:120000});results.throttle=await snap();console.log('THROTTLE',JSON.stringify(results.throttle));await p.evaluate(()=>document.querySelector('#pause').click());await screenshot('06-cockpit');
 assert(!errors.length,'browser errors: '+errors.join(','));
 console.log('PASS actual mobile story walking, two characters, cargo action, zero preflight simulation ticks, boarded cockpit');
 }catch(e){errors.push(e.stack||e.message);console.error(e);process.exitCode=1}finally{fs.writeFileSync(path.join(out,'story-results.json'),JSON.stringify(results,null,2));await b.close()}
})();
