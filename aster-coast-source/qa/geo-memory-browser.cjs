// QA-only same-source four-way geographic memory A/B. No user deployment.
// Run: QA_TIER=low node qa/geo-memory-browser.cjs http://127.0.0.1:PORT/aster-coast/ out-dir
const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),assert=require('assert/strict'),crypto=require('crypto');
const [url,out]=process.argv.slice(2);fs.mkdirSync(out,{recursive:true});
const modes=[['base','off','off'],['prune','on','off'],['sparse','off','on'],['both','on','on']];
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const quant=v=>{const a=v.slice().sort((x,y)=>x-y),q=p=>a[Math.floor((a.length-1)*p)];return {n:a.length,p50:q(.5),p95:q(.95),max:q(1)};};
const pss=async b=>{const c=await b.newBrowserCDPSession(),v=await c.send('SystemInfo.getProcessInfo');await c.detach();const rows=v.processInfo.map(p=>{try{const raw=fs.readFileSync('/proc/'+p.id+'/smaps_rollup','utf8'),f=n=>Number(raw.match(new RegExp('^'+n+':\\s+(\\d+) kB','m'))?.[1]||0);return{id:p.id,type:p.type,pssKiB:f('Pss'),rssKiB:f('Rss'),swapPssKiB:f('SwapPss')}}catch(e){return{id:p.id,type:p.type,error:e.message}}});return {rows,allReadable:rows.every(r=>!r.error),totalPssKiB:rows.reduce((s,r)=>s+(r.pssKiB||0),0)}};
const fixtures=[
 {name:'helle-close-day',east:486288,north:7569949,altitude:120,heading:-.9,pitch:-.12,light:'day'},
 {name:'central-night-far',east:438000,north:7560000,altitude:400,heading:.2,pitch:-.12,light:'night'},
 {name:'reine-day-close',east:421000,north:7539000,altitude:80,heading:1.2,pitch:-.10,light:'day'}
];
async function one(tier,[mode,prune,sparse],rep){let b;const r={tier,mode,rep,prune,sparse,errors:[],frames:[],captures:[],context:null},prefix=path.join(out,[tier,mode,rep].join('-')),save=()=>fs.writeFileSync(prefix+'.json',JSON.stringify(r,null,2));
try{b=await chromium.launch({executablePath:process.env.CHROMIUM_BINARY,headless:true,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage','--enable-precise-memory-info']});
const mobile=tier==='low',ctx=await b.newContext({viewport:mobile?{width:844,height:390}:{width:1280,height:720},hasTouch:mobile,isMobile:mobile,deviceScaleFactor:1,reducedMotion:'reduce'});
await ctx.addInitScript(mobile=>{if(mobile){Object.defineProperty(navigator,'deviceMemory',{get:()=>4});Object.defineProperty(navigator,'hardwareConcurrency',{get:()=>4});}
 const p=WebGL2RenderingContext.prototype,oldData=p.bufferData,oldSub=p.bufferSubData,oldParam=p.getParameter;if(mobile)p.getParameter=function(q){const v=oldParam.call(this,q);return q===this.MAX_TEXTURE_IMAGE_UNITS?Math.min(16,v):v};
 const make=()=>({data:{},subData:{}});window.__geoGL=make();window.__resetGeoGL=()=>{window.__geoGL=make()};const bytes=(a,o=0,n)=>typeof a==='number'?a:!a?.byteLength?0:(a.BYTES_PER_ELEMENT??1)*(n==null||n===0?(a.length??a.byteLength)-o:n);
 function add(bucket,target,n){const q=bucket[target]??={calls:0,bytes:0};q.calls++;q.bytes+=n;}
 p.bufferData=function(target,a,u,offset,length){add(window.__geoGL.data,target,bytes(a,offset,length));return oldData.apply(this,arguments)};
 p.bufferSubData=function(target,dst,a,offset,length){add(window.__geoGL.subData,target,bytes(a,offset,length));return oldSub.apply(this,arguments)};
},mobile);
const page=await ctx.newPage(),cdp=await ctx.newCDPSession(page);
page.on('pageerror',e=>{r.errors.push(e.message);console.log('PAGEERROR',e.message)});page.on('requestfailed',q=>console.log('FAILED',q.url(),q.failure()));page.on('console',m=>{if(m.type()==='error'){r.errors.push(m.text());console.log('CONSOLE ERROR',m.text())}});
await page.goto(url+(url.includes('?')?'&':'?')+'qaGeoMemory=1&geoAttributePrune='+prune+'&geoSparseBacking='+sparse+'&quality='+tier+'&play=free&departure=airport&aircraft=prop&mode=full&fdm=jsbsim&weather=clear&light=day',{waitUntil:'domcontentloaded',timeout:120000});
console.log('DOM ready',mode);const timer=setInterval(async()=>{try{console.log('startup',await page.evaluate(()=>({engine:typeof engineRebuildStatus,hook:!!window.__qaGeoMemory,loading:document.querySelector('#loading')?.hidden,disabled:document.querySelector('#start')?.disabled,text:document.querySelector('#loading')?.innerText.slice(0,400)})))}catch(e){console.log(e.message)}},10000);try{await page.waitForFunction(()=>typeof engineRebuildStatus==='function'&&window.__qaGeoMemory&&document.querySelector('#loading').hidden&&!document.querySelector('#start').disabled,null,{timeout:90000});}finally{clearInterval(timer)}console.log('APP ready',mode);
const sample=async label=>{await cdp.send('HeapProfiler.collectGarbage');const x={label,heap:await cdp.send('Runtime.getHeapUsage'),pss:await pss(b)};assert(x.pss.allReadable,JSON.stringify(x.pss.rows));return x;};
r.menu=await sample('menu');
const resetGL=()=>page.evaluate(()=>window.__resetGeoGL()),gpu=()=>page.evaluate(()=>structuredClone(window.__geoGL));
async function warm(){for(let i=0;i<60;i++){const a=await page.evaluate(()=>window.__qaGeoMemory.warm(8));if(!a.terrain.pending&&!a.terrain.job&&!a.terrain.morphs){for(let j=0;j<4;j++)await page.evaluate(()=>window.__qaGeoMemory.warm(8));return a;}}throw Error('Terrain did not settle');}
const draw=()=>page.evaluate(()=>window.__qaGeoMemory.timedDraw()),capture=async label=>{const d=await page.evaluate(()=>window.__qaGeoMemory.capture()),bin=Buffer.from(d.png.split(',')[1],'base64');delete d.png;d.label=label;d.sha=sha(bin);fs.writeFileSync(prefix+'-'+label+'.png',bin);r.captures.push(d);save();return d;};
for(const f of (process.env.QA_SHORT==='1'?fixtures.slice(0,1):fixtures)){const pose=await page.evaluate(f=>window.__qaGeoMemory.fixedPose(f),f);await warm();await resetGL();const first=await draw(),initialUpload=await gpu();for(let i=0;i<(process.env.QA_SHORT==='1'?8:16);i++)await draw();const a=await capture(f.name),b=await capture(f.name+'-repeat');await resetGL();const steady=[];for(let i=0;i<(process.env.QA_SHORT==='1'?8:12);i++)steady.push(await draw());r.frames.push({fixture:f.name,pose,first,initialUpload,steady:quant(steady.map(x=>x.ms)),backing:steady.at(-1).backing,steadyUploads:await gpu(),selfExact:a.sha===b.sha});save();}
r.settled=await sample('settled');
if((mode==='sparse'||mode==='both'||process.env.QA_CONTEXT_ALL==='1')&&process.env.QA_CONTEXT!=='0'){
 const before=r.captures.at(-1),snapshot=await page.evaluate(()=>window.__qaGeoMemory.info()),terrainBefore=process.env.QA_CONTEXT_SETTLED==='1'?await page.evaluate(()=>window.__qaGeoMemory.terrainDigest()):null;await resetGL();r.context=await page.evaluate(()=>window.__qaGeoMemory.ctxCycle());save();
 if(r.context.supported){assert(r.context.restored&&!r.context.lost);
 if(process.env.QA_CONTEXT_SETTLED==='1'){
  r.context.terrainBefore=terrainBefore;r.context.settled=[];
  let warmCount=0;for(const target of [128,192,256]){
   while(warmCount<target){await page.evaluate(()=>window.__qaGeoMemory.warm(8));warmCount+=8;}
   const state=await page.evaluate(()=>window.__qaGeoMemory.info());assert(!state.terrain.pending&&!state.terrain.job&&!state.terrain.morphs,'post-context terrain must be settled');
   for(let i=0;i<8;i++)await draw();const first=await capture('context-restored-'+target),repeat=await capture('context-restored-'+target+'-repeat'),terrain=await page.evaluate(()=>window.__qaGeoMemory.terrainDigest());
   r.context.settled.push({warmCount:target,first,repeat,terrain,selfExact:first.sha===repeat.sha});r.context.after=repeat;save();
  }
 }else{await warm();for(let i=0;i<(process.env.QA_SHORT==='1'?10:20);i++)await draw();r.context.after=await capture('context-restored');}
 r.context.uploads=await gpu();r.context.sameCamera=JSON.stringify(before.camera)===JSON.stringify(r.context.after.camera);r.context.sameRender=JSON.stringify(before.render)===JSON.stringify(r.context.after.render);r.context.samePNG=before.sha===r.context.after.sha;r.context.backingBefore=snapshot.scenery.backing;r.context.backingAfter=r.context.after.scenery.backing;if(sparse==='on'){assert(r.context.backingAfter?.expandedBytes===0);assert(r.context.backingAfter?.failOpen===0);}}
}
r.pass=r.errors.length===0;assert(r.pass,JSON.stringify(r.errors));save();console.log(mode,tier,rep,JSON.stringify({PSS:r.settled.pss.totalPssKiB,frames:r.frames.map(x=>({fixture:x.fixture,steady:x.steady,GL:x.initialUpload,exact:x.selfExact,backing:x.backing?.savedBytes})),context:r.context?.samePNG}));
}catch(e){r.error=e.stack;save();throw e;}finally{await b?.close()}}
(async()=>{for(const tier of process.env.QA_TIER?[process.env.QA_TIER]:['low','high'])for(let rep=0;rep<Number(process.env.QA_REPS||1);rep++)for(const m of (rep%2?[...modes].reverse():modes))if(!process.env.QA_MODE||process.env.QA_MODE===m[0])await one(tier,m,rep);})().catch(e=>{console.error(e);process.exitCode=1});
