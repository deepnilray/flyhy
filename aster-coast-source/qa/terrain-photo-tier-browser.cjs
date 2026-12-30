// QA-only fixed pose test. Run on qa/terrain-photo-tier-browser branch; never publish that branch.
const {chromium}=require('playwright'),fs=require('fs'),assert=require('assert/strict');
const out=process.argv[2],url=process.env.TEST_URL||'http://127.0.0.1:4193/';
fs.mkdirSync(out,{recursive:true});
const report={scenario:'Aster Coast, High renderer held fixed; old Low photo bitmap vs renewed native High photo, same actual scene/camera',errors:[],captures:[]};
const save=()=>fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));
(async()=>{let browser;try{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_BINARY,headless:true,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage','--enable-precise-memory-info']});
 const context=await browser.newContext({viewport:{width:1280,height:720},deviceScaleFactor:1,reducedMotion:'reduce'});
 await context.addInitScript(()=>{
   const logs=window.__photoQAEvents={fetch:[],decode:[],close:[]};const originalFetch=window.fetch,originalBitmap=window.createImageBitmap,oldClose=ImageBitmap.prototype.close;const tracked=new WeakMap();let seq=0;
   window.fetch=function(input,...args){const url=typeof input==='string'?input:(input instanceof Request?input.url:input.href);if(/(?:leknes-sentinel2-10m|reine-sentinel2-relief)/.test(url))logs.fetch.push(url);return originalFetch.call(this,input,...args)};
   window.createImageBitmap=async function(input,...arg){const image=await originalBitmap.call(this,input,...arg);if(input instanceof Blob&&[800,1200,1600,2400].includes(image.width)&&image.height===image.width){const rec={id:++seq,bytes:input.size,type:input.type,width:image.width,height:image.height};tracked.set(image,rec);logs.decode.push(rec);}return image;};
   ImageBitmap.prototype.close=function(){const rec=tracked.get(this);if(rec)logs.close.push({...rec});return oldClose.call(this);};
 });
 const page=await context.newPage();page.on('pageerror',e=>report.errors.push(e.message));page.on('console',m=>{if(m.type()==='error')report.errors.push(m.text())});
 await page.goto(url+'?qaPhotoTier=1&quality=low&play=free&departure=approach-leknes&aircraft=prop&mode=accessible&weather=clear&light=day',{waitUntil:'domcontentloaded',timeout:120000});
 await page.waitForFunction(()=>typeof engineRebuildStatus==='function'&&!!window.__qaPhotoTier,null,{timeout:240000});
 await page.evaluate(()=>{window.__qaPhotoTier.fixedPose({east:440000,north:7556500,altitude:550,heading:.4,pitch:-.10});window.__qaPhotoTier.setRenderTier('high');});
 const p0=await page.evaluate(()=>window.__qaPhotoTier.photoInfo());assert.equal(p0.photoRegion,'leknes');assert.deepEqual(p0.photoTier,[800,800]);report.startPhoto=p0;
 // Warm full geometry while frozen: no controls or sim state advance. No photographic update until explicitly asked.
 let settled=false;for(let i=0;i<50;i++){const r=await page.evaluate(()=>window.__qaPhotoTier.warm(8));if(!r.pending&&!r.job&&!r.morphs){settled=true;break;}}assert(settled,'High terrain must settle before comparison');
 const snap=async label=>{
   await page.evaluate(()=>window.__qaPhotoTier.timedDraw());
   const t=[];for(let i=0;i<3;i++)t.push(await page.evaluate(()=>window.__qaPhotoTier.timedDraw()));
   const result=await page.evaluate(()=>({capture:window.__qaPhotoTier.draw(),info:window.__qaPhotoTier.info(),events:structuredClone(window.__photoQAEvents)}));
   fs.writeFileSync(out+'/'+label+'.png',Buffer.from(result.capture.frame.split(',')[1],'base64'));
   delete result.capture.frame;report.captures.push({label,...result,timingsMs:t});save();return result;
 };
 const before=await snap('before-high-stale-low-photo');
 await page.evaluate(()=>window.__qaPhotoTier.setPhotoTier('high'));
 await page.waitForFunction(()=>{const i=window.__qaPhotoTier.photoInfo();return !i.photoLoading&&i.photoTier[0]===2400;},null,{timeout:120000});
 const after=await snap('after-high-native-photo');
 assert.deepEqual(before.info.camera,after.info.camera,'same exact camera/projection');
 assert.deepEqual(before.info.terrain,after.info.terrain,'same terrain mesh and LOD counters');assert.equal(before.info.renderTier,'high');assert.equal(after.info.renderTier,'high');
 assert.equal(before.info.render.triangles,after.info.render.triangles);assert.equal(before.info.render.calls,after.info.render.calls);
 assert.equal(after.events.fetch.length,before.events.fetch.length,'same-region tier must not refetch');
 const high=after.events.decode.findLast(x=>x.width===2400&&x.height===2400&&x.type==='image/jpeg');assert(high,'actual high bitmap must be decoded');const low=before.events.decode.findLast(x=>x.width===800&&x.height===800&&x.type==='image/jpeg'&&x.bytes===high.bytes);assert(low,'same actual source bytes');assert(after.events.close.some(x=>x.id===low.id),'old real low bitmap closes');assert(!after.events.close.some(x=>x.id===high.id),'active high bitmap remains live');
 assert.equal(after.info.memory.textures,before.info.memory.textures,'same actual renderer texture object count');
 await page.evaluate(()=>window.__qaPhotoTier.setPhotoTier('low'));await page.waitForFunction(()=>{const i=window.__qaPhotoTier.photoInfo();return !i.photoLoading&&i.photoTier[0]===800;},null,{timeout:120000});
 const reverted=await snap('returned-low-photo-same-high-renderer');assert(reverted.events.close.some(x=>x.id===high.id),'old real high bitmap closes');assert.equal(reverted.events.fetch.length,before.events.fetch.length);assert.equal(reverted.info.memory.textures,before.info.memory.textures);assert.deepEqual(reverted.info.camera,before.info.camera);assert.deepEqual(reverted.info.terrain,before.info.terrain);assert.equal(reverted.info.render.calls,before.info.render.calls);assert.equal(reverted.info.render.triangles,before.info.render.triangles);
 report.pass=true;save();console.log('PASS fixed-camera native terrain photo tier A/B',JSON.stringify({before:before.info.photo.photoTier,after:after.info.photo.photoTier,returned:reverted.info.photo.photoTier,fetches:reverted.events.fetch,closed:reverted.events.close,textureCount:after.info.memory.textures}));
}catch(e){report.error=e.stack;save();console.error(e);process.exitCode=1}finally{await browser?.close()}})();
