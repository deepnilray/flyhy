// QA-only exact current-game coarse terrain runtime comparison.
// Usage: node qa/coarse-terrain-ranges-browser.cjs off|on URL OUTPUT
const {chromium}=require('playwright'),fs=require('fs'),assert=require('assert/strict');
const mode=process.argv[2],url=process.argv[3],out=process.argv[4];assert(['off','on'].includes(mode));fs.mkdirSync(out,{recursive:true});
const report={mode,fixture:{east:486288,north:7569949,altitude:550,heading:-.9,pitch:-.12},errors:[]};const save=()=>fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));
(async()=>{let browser;try{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_BINARY,headless:true,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage','--enable-precise-memory-info']});
 const context=await browser.newContext({viewport:{width:1280,height:720},deviceScaleFactor:1,reducedMotion:'reduce'});
 await context.addInitScript(()=>{
  const stats=window.__coarseGL={data:{},subData:{}};
  window.__resetCoarseGL=()=>{stats.data={};stats.subData={};};
  const p=WebGL2RenderingContext.prototype,oldData=p.bufferData,oldSub=p.bufferSubData;
  const payload=(d,o=0,n)=>typeof d==='number'?d:d?.byteLength==null?0:(d.BYTES_PER_ELEMENT??1)*(n==null||n===0?(d.length??d.byteLength)-o:n);
  function record(bucket,target,bytes){const r=bucket[target]??={calls:0,bytes:0};r.calls++;r.bytes+=bytes;}
  p.bufferData=function(target,d,usage,offset,length){record(stats.data,target,payload(d,offset,length));return oldData.apply(this,arguments);};
  p.bufferSubData=function(target,dst,d,offset,length){record(stats.subData,target,payload(d,offset,length));return oldSub.apply(this,arguments);};
 });
 const page=await context.newPage();page.on('pageerror',e=>report.errors.push(e.message));page.on('console',m=>{if(m.type()==='error')report.errors.push(m.text())});
 await page.goto(url+'?qaCoarseTerrain=1&quality=low&play=free&departure=airport&aircraft=prop&mode=accessible&weather=clear&light=day&coarseAttributeViews='+mode+'&coarseIndexRanges='+mode,{waitUntil:'domcontentloaded',timeout:120000});
 await page.waitForFunction(()=>typeof engineRebuildStatus==='function'&&!!window.__qaCoarseTerrain,null,{timeout:240000});await page.evaluate(f=>window.__qaCoarseTerrain.fixedPose(f),report.fixture);
 let settled=false;for(let i=0;i<60;i++){const r=await page.evaluate(()=>window.__qaCoarseTerrain.warm(8));if(!r.pending&&!r.job&&!r.morphs){settled=true;break;}}assert(settled,'all fixed-pose geometry must settle');
 const snap=async(label,warm=20)=>{await page.evaluate(n=>{for(let i=0;i<n;i++)window.__qaCoarseTerrain.timedDraw();},warm);const d=await page.evaluate(()=>({capture:window.__qaCoarseTerrain.draw(),info:window.__qaCoarseTerrain.info(),coarse:window.__qaCoarseTerrain.coarseInfo()}));fs.writeFileSync(out+'/'+label+'.png',Buffer.from(d.capture.frame.split(',')[1],'base64'));delete d.capture.frame;return d;};
 report.before=await snap('before');assert.equal(report.before.coarse.landTiles,954);assert.equal(report.before.coarse.sectors,140);assert.equal(report.before.coarse.indexRanges,mode==='on');save();
 await page.evaluate(()=>window.__resetCoarseGL());
 report.trial=await page.evaluate(()=>window.__qaCoarseTerrain.coarseIndexTrial(8));
 report.gl=await page.evaluate(()=>structuredClone(window.__coarseGL));assert(report.trial.submissions>0,'must exercise actual index updates');assert(report.gl.subData[34963]?.bytes>0,'actual WebGL ELEMENT_ARRAY_BUFFER subData');
 report.after=await snap('after',6);assert.deepEqual(report.before.info.camera,report.after.info.camera);assert.deepEqual(report.before.info.terrain,report.after.info.terrain);assert.deepEqual(report.before.info.render,report.after.info.render);
 assert.equal(report.before.coarse.backingBytes,report.after.coarse.backingBytes);assert.deepEqual(report.errors,[]);report.pass=true;save();console.log('PASS',mode,JSON.stringify({backing:report.before.coarse.backingBytes,trial:report.trial,gl:report.gl,rangeStats:report.after.coarse.indexStats}));
}catch(e){report.error=e.stack;save();console.error(e);process.exitCode=1}finally{await browser?.close()}})();
