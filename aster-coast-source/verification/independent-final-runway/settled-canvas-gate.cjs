const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),http=require('http'),assert=require('node:assert/strict'),crypto=require('crypto');
const [baseRoot,candidateRoot,outDir]=process.argv.slice(2); const options=JSON.parse(process.env.QA_OPTIONS||'{}');
if(!baseRoot||!candidateRoot||!outDir)throw Error('Usage: node pareto-gate.cjs BASE_ROOT CANDIDATE_ROOT OUTPUT_DIR');
fs.mkdirSync(outDir,{recursive:true});
const types={'.html':'text/html','.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.json':'application/json','.wasm':'application/wasm','.mp4':'video/mp4','.gz':'application/gzip','.jpg':'image/jpeg','.png':'image/png','.webp':'image/webp','.vtt':'text/vtt'};
function server(root,port){return http.createServer((req,res)=>{const p=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname.replace(/\/$/,'/index.html'));if(!p.startsWith(root+'/')||!fs.existsSync(p)||!fs.statSync(p).isFile()){res.writeHead(404);return res.end()}const s=fs.statSync(p),rg=req.headers.range?.match(/bytes=(\d+)-(\d*)/),start=rg?Number(rg[1]):0,end=rg&&rg[2]?Math.min(Number(rg[2]),s.size-1):s.size-1;res.writeHead(rg?206:200,{'Content-Type':types[path.extname(p)]||'application/octet-stream','Content-Length':end-start+1,'Accept-Ranges':'bytes','Cache-Control':'no-store',...(rg?{'Content-Range':`bytes ${start}-${end}/${s.size}`}:{})});if(req.method==='HEAD')return res.end();fs.createReadStream(p,{start,end}).pipe(res)}).listen(port,'127.0.0.1')}
const ports={baseline:4191,candidate:4192};const servers=[server(path.resolve(baseRoot),ports.baseline),server(path.resolve(candidateRoot),ports.candidate)];
const defaultCases=[
{name:'mobile-helle-day-low',viewport:{width:844,height:390},mobile:true,query:'quality=low&play=free&departure=airport&aircraft=prop&mode=full&weather=clear&light=day'},
{name:'desktop-helle-day-low',viewport:{width:1280,height:720},mobile:false,query:'quality=low&play=free&departure=airport&aircraft=prop&mode=full&weather=clear&light=day'},
{name:'mobile-coast-dusk-low',viewport:{width:844,height:390},mobile:true,query:'quality=low&play=free&departure=coast&aircraft=prop&mode=full&weather=clear&light=dusk'},
{name:'mobile-coast-rain-low',viewport:{width:844,height:390},mobile:true,query:'quality=low&play=free&departure=coast&aircraft=prop&mode=full&weather=rain&light=day'}];
const cases=options.cases||defaultCases, reps=options.reps??3, sampleMs=options.sampleMs??10000, warmMin=options.warmMin??10, warmMax=options.warmMax??20;
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const pct=(a,q)=>{const x=[...a].sort((a,b)=>a-b);return x.length?x[Math.floor((x.length-1)*q)]:null};
function finite(n){return Number.isFinite(n)?n:null}
function summarize(a){return {n:a.length,p50:pct(a,.5),p95:pct(a,.95),p99:pct(a,.99),max:a.length?Math.max(...a):null}}
function installProbe({mobile,instrumentGL}){
 performance.setResourceTimingBufferSize(10000);
 if(mobile){Object.defineProperty(navigator,'deviceMemory',{get:()=>4});Object.defineProperty(navigator,'hardwareConcurrency',{get:()=>4})}
 const p=WebGL2RenderingContext.prototype,g=p.getParameter;
 if(mobile)p.getParameter=function(q){const v=g.call(this,q);return q===this.MAX_TEXTURE_IMAGE_UNITS?Math.min(16,v):v};
 const d={enabled:false,frames:[],gl:{calls:0,triangles:0,bufferUploads:0,bufferBytes:0,texCreates:0,texDeletes:0,texUploads:0,bufferCreates:0,bufferDeletes:0,programCreates:0,programDeletes:0},lost:[],longtasks:[]};
 window.__qa=d;
 const raf=requestAnimationFrame.bind(window);
 window.requestAnimationFrame=function(cb){return raf(ts=>{const start=d.enabled?performance.now():0,before=d.drawSerial||0;try{return cb(ts)}finally{if(d.enabled)d.frames.push({ts,callbackMs:performance.now()-start});if((d.drawSerial||0)>before){if(d.captureNextCanvas){const canvas=document.querySelector('#scene');d.canvasPng=canvas.toDataURL('image/png');d.captureNextCanvas=false}if(d.nextDrawResolve){const resolve=d.nextDrawResolve;d.nextDrawResolve=null;resolve()}}}})};
 try{new PerformanceObserver(l=>{if(d.enabled)for(const e of l.getEntries())d.longtasks.push({start:e.startTime,duration:e.duration})}).observe({entryTypes:['longtask']})}catch{}
 document.addEventListener('webglcontextlost',e=>d.lost.push(e.statusMessage||'context lost'),true);
 if(!instrumentGL)return;
 const wrap=(name,count)=>{const fn=p[name];if(typeof fn==='function')p[name]=function(...a){if(this.canvas?.id==='scene'){if(name.startsWith('draw'))d.drawSerial=(d.drawSerial||0)+1;if(d.enabled)count.call(this,a)}return fn.apply(this,a)}};
 function draws(mode,count,instances=1){d.gl.calls++;if(mode===4)d.gl.triangles+=Math.floor(count/3)*instances;else if(mode===5||mode===6)d.gl.triangles+=Math.max(0,count-2)*instances}
 wrap('drawElements',a=>draws(a[0],a[1]));wrap('drawArrays',a=>draws(a[0],a[2]));wrap('drawElementsInstanced',a=>draws(a[0],a[1],a[4]));wrap('drawArraysInstanced',a=>draws(a[0],a[2],a[3]));
 wrap('bufferData',a=>{d.gl.bufferUploads++;d.gl.bufferBytes+=typeof a[1]==='number'?a[1]:a[1]?.byteLength||0});
 wrap('bufferSubData',a=>{d.gl.bufferUploads++;d.gl.bufferBytes+=a[2]?.byteLength||0});
 for(const [name,key] of [['createTexture','texCreates'],['deleteTexture','texDeletes'],['createBuffer','bufferCreates'],['deleteBuffer','bufferDeletes'],['createProgram','programCreates'],['deleteProgram','programDeletes'],['texImage2D','texUploads'],['texSubImage2D','texUploads'],['texStorage2D','texUploads'],['compressedTexImage2D','texUploads'],['compressedTexSubImage2D','texUploads']])wrap(name,()=>d.gl[key]++);
}
async function runOne(browser,kind,spec,rep,instrumentGL){
 const context=await browser.newContext({viewport:spec.viewport,hasTouch:spec.mobile,isMobile:spec.mobile,deviceScaleFactor:1,reducedMotion:'reduce'});
 await context.addInitScript(installProbe,{mobile:spec.mobile,instrumentGL});
 const page=await context.newPage(), errors=[],requests=[];const cdp=await context.newCDPSession(page);const heap=async force=>{try{if(force)await cdp.send('HeapProfiler.collectGarbage');return await cdp.send('Runtime.getHeapUsage')}catch{return null}};page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>requests.push(r.url()));
 const press=sel=>spec.mobile?page.locator(sel).tap({timeout:60000}):page.locator(sel).click({timeout:60000});const read=()=>page.evaluate(()=>{const s=engineRebuildStatus();return {tick:s.clock.tick,clock:s.clock,frames:s.presentationFrames,callbacks:s.frameCallbacks,renderer:s.renderer,phase:s.state.phase,position:[s.state.x,s.state.y,s.state.z,s.state.heading,s.state.pitch,s.state.roll],speed:s.state.speed,throttle:s.state.throttle,paused:s.paused,warning:s.state.warning,audio:s.audio,frozen:s.presentationSuspended}});
 const prefix=path.join(outDir,spec.name+'-'+kind+'-'+rep+(instrumentGL?'-gl':'-timing'));
 const start=performance.now();
 try{
  const query=kind==='baseline'?(spec.baselineQuery??spec.query):(spec.candidateQuery??spec.query);await page.goto('http://127.0.0.1:'+ports[kind]+'/?'+query,{waitUntil:'domcontentloaded',timeout:120000});
  await page.waitForFunction(()=>typeof engineRebuildStatus==='function',null,{timeout:240000});
  const menu=await read(),coldMs=performance.now()-start,heapMenu=await heap(false);
  const net=await page.evaluate(()=>({resources:performance.getEntriesByType('resource').map(x=>({name:x.name,transfer:x.transferSize,encoded:x.encodedBodySize,decoded:x.decodedBodySize})),navigation:performance.getEntriesByType('navigation')[0]?.toJSON()}));
  assert(menu.frozen&&menu.renderer.mode==='WebGL2');assert(!requests.some(u=>u.includes('/cinematics/')));
  if(options.menuOnly){
   const heapMenuAfterGC=options.heapGC?await heap(true):null;let dom=null;try{dom=await cdp.send('Memory.getDOMCounters')}catch{}
   const report={kind,spec,rep,instrumentGL,coldMs,net,requests,menu,heapMenu,heapMenuAfterGC,dom,errors,passed:errors.length===0};
   fs.writeFileSync(prefix+'.json',JSON.stringify(report,null,2));console.log(JSON.stringify({kind,spec:spec.name,rep,coldMs,bytes:net.resources.reduce((n,e)=>n+e.encoded,0),heapMenu,heapMenuAfterGC,errors}));return report
  }

  await page.evaluate(()=>{const mo=new MutationObserver(()=>{if(document.body.dataset.running==='true'){mo.disconnect();document.querySelector('#pause').click()}});mo.observe(document.body,{attributes:true,attributeFilter:['data-running']})});
  await press('#start');await page.waitForFunction(()=>engineRebuildStatus().running&&engineRebuildStatus().paused,null,{timeout:120000});const pre=await read();assert.equal(pre.tick,0);
  const warm=[]; let stable=0,screenshot;
  const result=await page.evaluate(async ({max,min})=>{
   const d=window.__qa;let receipts=[];let ready=false;
   const draw=async capture=>{d.captureNextCanvas=capture;const promise=new Promise((resolve,reject)=>{const timer=setTimeout(()=>{d.nextDrawResolve=null;reject(Error('No actual WebGL draw within 90s'))},90000);d.nextDrawResolve=()=>{clearTimeout(timer);resolve()}});window.dispatchEvent(new Event('resize'));await promise};
   for(let i=1;i<=max;i++){await draw(false);if(i%5===0){const r=engineRebuildStatus(),t=r.renderer.terrainCoverage,s=r.renderer.terrainEffects.skyline;receipts.push({i,tick:r.clock.tick,terrain:t,skyline:s,calls:r.renderer.calls,triangles:r.renderer.triangles});if(i>=min&&t.pending===0&&t.morphs===0&&r.renderer.streamPending===0&&((s.reason==='ready'&&s.alpha===1)||s.reason==='off'||s.reason==='altitude')){ready=true;break}}}
   await draw(true);const first={raw:d.canvasPng,state:engineRebuildStatus()};
   await draw(true);const second={raw:d.canvasPng,state:engineRebuildStatus()};
   return {receipts,ready,first,second}
  },{max:warmMax,min:warmMin});
  const x=Buffer.from(result.first.raw.split(',')[1],'base64'),y=Buffer.from(result.second.raw.split(',')[1],'base64');
  fs.writeFileSync(prefix+'-canvas-ready-1.png',x);fs.writeFileSync(prefix+'-canvas-ready-2.png',y);
  const firstHash=sha(x),secondHash=sha(y);stable=firstHash===secondHash?1:0;
  screenshot=await page.screenshot({timeout:120000});warm.push({hash:sha(screenshot),canvasHash:secondHash,ready:result.ready,firstHash,secondHash,receipts:result.receipts,renderer:result.second.state.renderer});
  const fixed=await read();assert.equal(fixed.tick,0);fs.writeFileSync(prefix+'-fixed.png',screenshot);
  const fixedHash=sha(screenshot),heapFixed=await heap(false),heapFixedAfterGC=options.heapGC?await heap(true):null;
  // Separate GL-only forced fixed draws from active live timing. Probe hooks in
  // this context are only used for counts; no time comparison to non-GL context.
  let glFixed=null;
  if(instrumentGL){
   const begin=await read();await page.evaluate(()=>{window.__qa.enabled=true});
   for(let i=0;i<5;i++){const before=(await read()).frames;await page.evaluate(()=>window.dispatchEvent(new Event('resize')));await page.waitForFunction(n=>engineRebuildStatus().presentationFrames>n,before,{timeout:60000})}
   glFixed=await page.evaluate(()=>{window.__qa.enabled=false;return window.__qa.gl});const end=await read();glFixed.presentationFrames=end.frames-begin.frames;
  }
  let live=null;
  if(!instrumentGL&&!options.fixedOnly){
   await press('#pause');await page.waitForFunction(()=>engineRebuildStatus().running&&!engineRebuildStatus().paused&&engineRebuildStatus().clock.tick>0,null,{timeout:120000});const first=await read();
   await page.evaluate(()=>{const d=window.__qa;d.frames=[];d.longtasks=[];d.enabled=true});const t0=performance.now();
   await page.waitForTimeout(sampleMs);const elapsed=performance.now()-t0;const probe=await page.evaluate(()=>{const d=window.__qa;d.enabled=false;return {frames:d.frames,longtasks:d.longtasks,lost:d.lost}});const second=await read();
   await press('#pause');await page.waitForFunction(()=>engineRebuildStatus().paused,null,{timeout:60000});const paused=await read();await page.waitForTimeout(750);const pausedAfter=await read();assert.equal(paused.tick,pausedAfter.tick);
   await press('#pause');await page.waitForFunction(t=>!engineRebuildStatus().paused&&engineRebuildStatus().clock.tick>t,paused.tick,{timeout:60000});const resumed=await read();
   const gaps=probe.frames.slice(1).map((x,i)=>x.ts-probe.frames[i].ts);
   live={wallMs:elapsed,frameDelta:second.frames-first.frames,callbackDelta:second.callbacks-first.callbacks,tickDelta:second.tick-first.tick,dropped:second.clock.totalDroppedSeconds-first.clock.totalDroppedSeconds,rafGapMs:summarize(gaps),callbackMs:summarize(probe.frames.map(x=>x.callbackMs)),longtasks:probe.longtasks,lost:probe.lost,first,second,paused,pausedAfter,resumed};
  }
  const report={kind,spec,rep,instrumentGL,coldMs,heapMenu,heapFixed,heapFixedAfterGC,net,requests,menu,pre,warm,settled:stable>=1,fixed,fixedHash,glFixed,live,errors,passed:errors.length===0};
  fs.writeFileSync(prefix+'.json',JSON.stringify(report,null,2));console.log(JSON.stringify({kind,spec:spec.name,rep,instrumentGL,coldMs,settled:report.settled,fixedHash,calls:fixed.renderer.calls,triangles:fixed.renderer.triangles,glFixed,live:live?{wall:live.wallMs,frameDelta:live.frameDelta,tickDelta:live.tickDelta,dropped:live.dropped,p95:live.rafGapMs.p95}:null,errors}));return report;
 }finally{await context.close()}
}
(async()=>{let browser;try{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_BINARY||'/usr/bin/chromium',headless:true,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
 let seed=options.seed||91821;const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 for(const c of cases){
  // GL instruments are independent of live perf measurement, one pair per case.
  const order=random()<.5?['baseline','candidate']:['candidate','baseline'];
  if(options.gl!==false)for(const kind of order)await runOne(browser,kind,c,0,true);
  for(let rep=1;rep<=reps;rep++){
   const pair=rep%2?order:[...order].reverse();
   for(const kind of pair)await runOne(browser,kind,c,rep,false);
  }
 }
}catch(e){console.error(e);process.exitCode=1}finally{await browser?.close();servers.forEach(s=>s.close())}})()
