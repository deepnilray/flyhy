// QA-only actual topology off/on fixed camera; no production hook.
const {chromium}=require('playwright'),assert=require('assert/strict'),fs=require('fs');
const mode=process.argv[2],url=process.argv[3],out=process.argv[4];assert(['off','on'].includes(mode));fs.mkdirSync(out,{recursive:true});
const report={mode,fixture:{east:486288,north:7569949,altitude:550,heading:-.9,pitch:-.12},errors:[]};const save=()=>fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));
(async()=>{let browser;try{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_BINARY,headless:true,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage','--enable-precise-memory-info','--js-flags=--expose-gc']});
 const c=await browser.newContext({viewport:{width:1280,height:720},deviceScaleFactor:1,reducedMotion:'reduce'}),p=await c.newPage();
 p.on('pageerror',e=>report.errors.push(e.message));p.on('console',m=>{if(m.type()==='error')report.errors.push(m.text())});
 await p.goto(url+'?qaGridTopology=1&quality=low&play=free&departure=airport&aircraft=prop&mode=accessible&weather=clear&light=day&terrainTopologyCache='+mode,{waitUntil:'domcontentloaded',timeout:120000});
 await p.waitForFunction(()=>typeof engineRebuildStatus==='function'&&!!window.__qaGridTopology,null,{timeout:240000});
 await p.evaluate(f=>window.__qaGridTopology.fixedPose(f),report.fixture);
 let done=false;for(let i=0;i<60;i++){const r=await p.evaluate(()=>window.__qaGridTopology.warm(8));if(!r.pending&&!r.job&&!r.morphs){done=true;break;}}assert(done);
 await p.evaluate(()=>{for(let i=0;i<20;i++)window.__qaGridTopology.timedDraw();});
 const d=await p.evaluate(()=>({capture:window.__qaGridTopology.draw(),info:window.__qaGridTopology.info(),topology:window.__qaGridTopology.topologyInfo()}));
 fs.writeFileSync(out+'/frame.png',Buffer.from(d.capture.frame.split(',')[1],'base64'));delete d.capture.frame;report.capture=d;save();
 report.postGCHeap=await p.evaluate(()=>{window.gc?.();window.gc?.();return performance.memory?.usedJSHeapSize??null;});
 assert.equal(d.topology.enabled,mode==='on');assert.equal(d.topology.landTiles,954);assert.equal(d.topology.indexAttributes,954);if(mode==='off')assert.equal(d.topology.indexBackings,954);else assert(d.topology.indexBackings<10);assert.deepEqual(report.errors,[]);report.pass=true;save();console.log('PASS',mode,JSON.stringify({topology:d.topology,postGCHeap:report.postGCHeap}));
}catch(e){report.error=e.stack;save();console.error(e);process.exitCode=1}finally{await browser?.close()}})();
