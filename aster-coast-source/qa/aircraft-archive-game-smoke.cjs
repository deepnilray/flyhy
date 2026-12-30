// Actual game transition/context-loss smoke, isolated local compiled build.
// Use independent GPU slot. Source/CPU texture pixel gate is separate.
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),os=require('node:os');
const {spawn}=require('node:child_process'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const root=path.resolve(process.argv[2]),out=path.resolve(process.argv[3]||'aircraft-game-proof'),binary=process.env.CHROMIUM_BINARY,port=Number(process.env.QA_PORT||4227);
if(!binary)throw Error('Set CHROMIUM_BINARY');fs.mkdirSync(out,{recursive:true});
const types={'.js':'text/javascript','.mjs':'text/javascript','.wasm':'application/wasm','.glb':'model/gltf-binary','.html':'text/html','.css':'text/css','.json':'application/json','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.mp4':'video/mp4','.gz':'application/octet-stream'};
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost'),x=decodeURIComponent(u.pathname).replace(/^\//,'')||'index.html',p=path.resolve(root,x);if(!p.startsWith(root+'/')){res.writeHead(403);return res.end()}
 fs.stat(p,(err,stat)=>{if(err||!stat.isFile()){res.writeHead(404);return res.end()}res.writeHead(200,{'Content-Type':types[path.extname(p)]||'application/octet-stream','Content-Length':stat.size});fs.createReadStream(p).pipe(res)});
});
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'aircraft-game-qa-'));let proc,ws,seq=0;const pending=new Map(),exceptions=[];
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function send(method,params={}){const id=++seq;return new Promise((resolve,reject)=>{pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));setTimeout(()=>{if(pending.delete(id))reject(Error('CDP timeout '+method))},120000).unref()})}
async function ev(expression){const r=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value}
async function waitFor(predicate,description,max=110000){const t=Date.now();for(;;){try{const x=await ev(predicate);if(x)return x}catch{}if(Date.now()-t>max)throw Error('Timeout '+description+': '+JSON.stringify(await ev('({status:window.engineRebuildStatus?.(),message:document.getElementById("loading-text")?.textContent})')));await sleep(250)}}
const state=()=>ev('window.engineRebuildStatus()');
const click=id=>ev(`document.getElementById('${id}').click()`);
async function snap(name){const s=await state(),r=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});const b=Buffer.from(r.data,'base64');fs.writeFileSync(path.join(out,name+'.png'),b);return {name,state:{aircraft:s.state.aircraft,phase:s.state.phase,time:s.state.time,paused:s.paused,running:s.running,failed:s.failed,nativeRuntime:s.flightRuntime},renderer:s.renderer,screenshot:crypto.createHash('sha256').update(b).digest('hex')}}
async function main(){
 await new Promise(r=>server.listen(port,'127.0.0.1',r));
 proc=spawn(binary,['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader','--headless','--window-size=844,390','--remote-debugging-port=0','--user-data-dir='+tmp,'about:blank'],{stdio:['ignore','ignore','pipe']});
 const endpoint=await new Promise((resolve,reject)=>{let buf='';proc.stderr.on('data',d=>{buf+=d;const m=buf.match(/DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)\//);if(m)resolve(Number(m[1]))});proc.on('exit',c=>reject(Error('Chromium exited '+c+' '+buf.slice(-1500))));setTimeout(()=>reject(Error('Chromium CDP timeout '+buf)),30000).unref()});
 const page=(await(await fetch('http://127.0.0.1:'+endpoint+'/json/list')).json()).find(t=>t.type==='page');ws=new WebSocket(page.webSocketDebuggerUrl);await new Promise((r,j)=>{ws.addEventListener('open',r,{once:true});ws.addEventListener('error',j,{once:true})});
 ws.addEventListener('message',e=>{const d=JSON.parse(e.data),q=pending.get(d.id);if(q){pending.delete(d.id);d.error?q.reject(Error(JSON.stringify(d.error))):q.resolve(d.result)}else if(d.method==='Runtime.exceptionThrown')exceptions.push(d.params.exceptionDetails?.text)});
 await send('Page.enable');await send('Runtime.enable');await send('Emulation.setDeviceMetricsOverride',{width:844,height:390,deviceScaleFactor:1,mobile:false});await send('Page.navigate',{url:'http://127.0.0.1:'+port+'/?play=free&aircraft=jet&departure=coast&quality=low'});
 await waitFor('!!window.engineRebuildStatus&&!document.querySelector("#start").disabled&&document.querySelector("#loading").hidden','initial exact game menu');
 const stages=[await snap('boot-jet-menu')];
 async function launch(name){await ev(`(()=>{const e=document.querySelector('#aircraft');e.value='${name}';e.dispatchEvent(new Event('change',{bubbles:true}));return e.value})()`);await waitFor('!document.querySelector("#start").disabled','start ready');await click('start');
  await waitFor(`window.engineRebuildStatus?.().running&&window.engineRebuildStatus().state.aircraft==='${name}'`,'launch '+name);if(!(await state()).paused)await click('pause');
  await waitFor('window.engineRebuildStatus?.().paused','pause');const s=await state();assert(!s.failed);return s;}
 async function menu(){await click('story-return');await waitFor('!window.engineRebuildStatus?.().running&&!document.querySelector("#start").disabled','return menu')}
 let s=await launch('jet');assert(s.renderer.aircraftImageArchive.registeredSources>=11);stages.push(await snap('jet-first'));
 await menu();s=await launch('concorde');assert(s.renderer.aircraftImageArchive.closedImages>=11);assert(s.renderer.aircraftImageArchive.decodedBytesReleased>=40108032);stages.push(await snap('concorde-first'));
 await menu();s=await launch('jet');assert(s.renderer.aircraftImageArchive.restoredImages>=11);assert(s.renderer.aircraftImageArchive.closedImages>=15);stages.push(await snap('jet-restored'));
 await menu();s=await launch('prop');assert(s.renderer.aircraftImageArchive.closedImages>=26);stages.push(await snap('prop-after-jet'));
 await menu();s=await launch('concorde');assert(s.renderer.aircraftImageArchive.restoredImages>=15);stages.push(await snap('concorde-restored'));
 const lost=await ev(`(()=>{const gl=document.querySelector('#scene').getContext('webgl2'),ext=gl?.getExtension('WEBGL_lose_context');if(!ext)return false;ext.loseContext();return true})()`);assert(lost);await waitFor('window.engineRebuildStatus?.().failed===true&&!document.querySelector("#retry").hidden','context loss retry state');
 await click('retry');await waitFor('!!window.engineRebuildStatus&&!window.engineRebuildStatus().failed&&!document.querySelector("#start").disabled&&document.querySelector("#loading").hidden','clean reload after context loss',140000);
 const restored=await state();assert.equal(restored.state.aircraft,'jet');assert.equal(restored.renderer.aircraftImageArchive.closedImages,0);assert(restored.renderer.aircraftImageArchive.registeredSources>=11);stages.push(await snap('context-recovered'));
 console.log(JSON.stringify({pass:true,stages,exceptions},null,2));
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{try{ws?.close()}catch{}proc?.kill();server.close();try{fs.rmSync(tmp,{recursive:true,force:true})}catch{}});
