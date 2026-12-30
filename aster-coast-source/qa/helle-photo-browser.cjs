// QA-only baseline and Helle candidate runner; never ship the exposed renderer hook.
// Usage node qa/helle-photo-browser.cjs baseline|candidate http://127.0.0.1:4195/ path/to/evidence
const {chromium}=require('playwright'),fs=require('fs'),assert=require('assert/strict');
const mode=process.argv[2],url=process.argv[3],out=process.argv[4];assert(['baseline','candidate'].includes(mode));fs.mkdirSync(out,{recursive:true});
const report={mode,fixture:{east:486288,north:7569949,altitude:550,heading:-.9,pitch:-.12},captures:[],errors:[]};
const save=()=>fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));
(async()=>{let browser;try{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_BINARY,headless:true,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage','--enable-precise-memory-info']});
 const c=await browser.newContext({viewport:{width:1280,height:720},deviceScaleFactor:1,reducedMotion:'reduce'});
 await c.addInitScript(()=>{
  const logs=window.__photoQAEvents={fetch:[],decode:[],close:[]},original=window.fetch,decode=window.createImageBitmap,close=ImageBitmap.prototype.close;const tracked=new WeakMap();let seq=0;
  window.fetch=function(input,...args){const u=typeof input==='string'?input:(input instanceof Request?input.url:input.href);if(/(?:leknes-sentinel2-10m|reine-sentinel2-relief|helle-sentinel2-relief)/.test(u))logs.fetch.push(u);return original.call(this,input,...args)};
  window.createImageBitmap=async function(input,...args){const b=await decode.call(this,input,...args);if(input instanceof Blob&&[800,1200,1600,2400].includes(b.width)&&b.width===b.height){const r={id:++seq,bytes:input.size,type:input.type,width:b.width,height:b.height};tracked.set(b,r);logs.decode.push(r);}return b;};
  ImageBitmap.prototype.close=function(){const r=tracked.get(this);if(r)logs.close.push({...r});return close.call(this);};
 });
 const page=await c.newPage();page.on('pageerror',e=>report.errors.push(e.message));page.on('console',m=>{if(m.type()==='error')report.errors.push(m.text())});
 await page.goto(url+'?qaPhotoTier=1&quality=low&play=free&departure=airport&aircraft=prop&mode=accessible&weather=clear&light=day',{waitUntil:'domcontentloaded',timeout:120000});
 await page.waitForFunction(()=>typeof engineRebuildStatus==='function'&&!!window.__qaPhotoTier,null,{timeout:240000});
 await page.evaluate(f=>window.__qaPhotoTier.fixedPose(f),report.fixture);
 report.initial=await page.evaluate(()=>({photo:window.__qaPhotoTier.photoInfo(),events:structuredClone(window.__photoQAEvents)}));assert.equal(report.initial.photo.photoRegion,'leknes');assert.deepEqual(report.initial.photo.photoTier,[800,800]);assert(!report.initial.events.fetch.some(u=>u.includes('helle-sentinel2')));save();
 const settle=async()=>{let settled=false;for(let i=0;i<60;i++){const r=await page.evaluate(()=>window.__qaPhotoTier.warm(8));if(!r.pending&&!r.job&&!r.morphs){settled=true;break;}}assert(settled,'terrain did not settle');};
 const snap=async label=>{
  // Same 20 fixed renders after settled geometry; actual scene shader and
  // temporal post-process have time to stabilize, no flight clock advances.
  await page.evaluate(()=>{for(let i=0;i<20;i++)window.__qaPhotoTier.timedDraw();});
  const timingsMs=[];for(let i=0;i<3;i++)timingsMs.push(await page.evaluate(()=>window.__qaPhotoTier.timedDraw()));
  const d=await page.evaluate(()=>({capture:window.__qaPhotoTier.draw(),info:window.__qaPhotoTier.info(),events:structuredClone(window.__photoQAEvents)}));
  fs.writeFileSync(out+'/'+label+'.png',Buffer.from(d.capture.frame.split(',')[1],'base64'));delete d.capture.frame;report.captures.push({label,...d,timingsMs});save();return d;
 };
 await settle();const low=await snap('low');assert.equal(low.info.photo.photoRegion,'leknes');assert.equal(low.info.renderTier,'low');assert(!low.events.fetch.some(u=>u.includes('helle-sentinel2')));
 await page.evaluate(()=>{window.__qaPhotoTier.setRenderTier('high');window.__qaPhotoTier.setPhotoTier('high');});await settle();
 const goal=mode==='candidate'?{key:'helle',size:1600}:{key:'leknes',size:2400};
 await page.waitForFunction(g=>{const i=window.__qaPhotoTier.photoInfo();return !i.photoLoading&&i.photoRegion===g.key&&i.photoTier[0]===g.size},goal,{timeout:120000});
 const high=await snap('high');assert.equal(high.info.renderTier,'high');assert.equal(high.info.photo.photoRegion,goal.key);assert.equal(high.info.photo.photoTier[0],goal.size);
 const newPhoto=high.events.decode.findLast(d=>d.width===goal.size&&d.type===(mode==='candidate'?'image/webp':'image/jpeg'));assert(newPhoto);if(mode==='candidate'){assert.equal(newPhoto.bytes,856402);assert.equal(high.events.fetch.filter(u=>u.includes('helle-sentinel2')).length,1);}else assert.equal(high.events.fetch.length,low.events.fetch.length);
 assert(high.events.close.some(d=>d.width===800&&d.type==='image/jpeg'));assert(!high.events.close.some(d=>d.id===newPhoto.id));
 assert.deepEqual(report.errors,[]);report.pass=true;save();console.log('PASS Helle '+mode+' fixed Low/High',JSON.stringify({low:low.info,high:high.info,fetch:high.events.fetch}));
}catch(e){report.error=e.stack;save();console.error(e);process.exitCode=1}finally{await browser?.close()}})();
