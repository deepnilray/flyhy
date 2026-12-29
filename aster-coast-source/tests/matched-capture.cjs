// Fixed-input comparison for WebGL. Capture timestamps measure the hosting
// machine and PNG readback separately. Never advance by wall time.
const fs=require('node:fs'),{chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{
 const dir=process.argv[2],weather=process.env.SKY||'rain';fs.mkdirSync(dir,{recursive:true});
 const {createServer}=await import('vite');
 const server=await createServer({server:{host:'127.0.0.1',hmr:false},logLevel:'error',plugins:[{
  name:'qa-capture',enforce:'pre',transform(code,id){
   if(id.endsWith('/src/core/session.js'))return code.replace('function frame(ms){','function frame(ms,manual=false){if(!manual&&running&&!paused){raf=requestAnimationFrame(frame);return}')
    .replace('if(!presentationSuspended)raf=', 'if(!manual&&!presentationSuspended)raf=')
    .replace('return Object.freeze({',`window.stepShot=()=>{
     const start=performance.now();clock.advance(clock.last+100);
     const tick=performance.now();frame(clock.last,true);
     return {time:state.time,x:state.x,y:state.y,z:state.z,phase:state.phase,speed:state.speed,simMS:tick-start,frameMS:performance.now()-tick};
    };return Object.freeze({`);
   if(id.endsWith('/source-v19/flight-audio.js'))return code.replace('master.connect(destination);',`master.connect(destination);const tap=ctx.createMediaStreamDestination();master.connect(tap);window.chunks=[];window.rec=new MediaRecorder(tap.stream);window.rec.ondataavailable=e=>chunks.push(e.data);window.rec.start(200);`);
  }}]});
 let b;
 try{
 await server.listen();const url='http://127.0.0.1:'+server.httpServer.address().port;
 b=await chromium.launch({executablePath:process.env.CHROMIUM_BINARY,args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage','--num-raster-threads=1']});
 const p=await b.newPage({viewport:{width:960,height:480},deviceScaleFactor:.75,isMobile:true,hasTouch:true});
 const errors=[];p.on('pageerror',e=>{console.log('error',e);errors.push(e.message)});
 await p.addInitScript(()=>{Object.defineProperty(navigator,'deviceMemory',{get:()=>4});Object.defineProperty(navigator,'hardwareConcurrency',{get:()=>4})});
 p.setDefaultTimeout(360000);
 p.on('console',m=>{if(m.type()==='error'){console.log(m.text().slice(0,900));errors.push(m.text().slice(0,200))}});
 console.log(url);
 await p.goto(url+'/?play=free&aircraft=prop&mode=accessible&fdm=jsbsim&departure=approach-leknes&weather='+weather+'&quality=low&forwardCull='+(process.env.CULL||'range'),{waitUntil:'domcontentloaded'});
 await p.waitForFunction(()=>typeof window.engineRebuildStatus==='function'||document.body.innerText.includes('LOAD INTERRUPTED'),null,{polling:200});
 assert(await p.evaluate(()=>!!window.stepShot),await p.locator('body').innerText());console.log('ready');
 await p.locator('#start').tap();await p.waitForFunction(()=>engineRebuildStatus().running);
 const frames=[];
 for(let i=0;i<20;i++){
   if(i===10){
     if(process.env.SWIPE){
       const c=await p.context().newCDPSession(p);
       for(const [type,x] of [['touchStart',405],['touchMove',565],['touchEnd',0]])
         await c.send('Input.dispatchTouchEvent',{type,touchPoints:x?[{x,y:165}]:[]});
       await c.detach();
     }else await p.keyboard.press('KeyV');
   }
   const f=await p.evaluate(()=>{const frame=stepShot(),r=engineRebuildStatus().renderer;return {...frame,glass:r.windshield,cull:r.finishing?.forwardCull,triangles:r.finishing?.sceneTriangles}});assert.equal(f.phase,'airborne');
   const t=Date.now();await p.screenshot({scale:"css",path:dir+'/'+String(i).padStart(2,'0')+'.png'});f.pngMS=Date.now()-t;
   frames.push(f);console.log(i,JSON.stringify(f));
   fs.writeFileSync(dir+'/metrics.json',JSON.stringify({weather,frames,errors},null,2));
   if(i===4){
    const data=await p.evaluate(async()=>{if(!window.rec)return '';await new Promise(resolve=>{rec.onstop=resolve;rec.stop()});return new Promise(r=>{const fr=new FileReader();fr.onload=()=>r(fr.result.split(',')[1]);fr.readAsDataURL(new Blob(chunks))})});
    if(data)fs.writeFileSync(dir+'/sound.webm',Buffer.from(data,'base64'));
   }
 }
 assert.deepEqual(errors,[]);
 if(weather==='rain'&&frames[0].glass){
   assert.ok(frames[0].glass.beads>0);
   assert.ok(frames[12].glass.sweeping);
   assert.ok(!frames.at(-1).glass.sweeping);
 }
 }finally{await b?.close();await server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
