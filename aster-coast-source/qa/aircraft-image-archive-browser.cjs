// CPU-only Chromium regression of the actual licensed civilian GLB/cockpit
// sources. No WebGL, no production changes. CHROMIUM_BINARY and source root
// required. Exact same texture/source identities must survive repeated archive.
const fs=require('node:fs'),fsp=require('node:fs/promises'),path=require('node:path'),http=require('node:http'),os=require('node:os');
const {spawn}=require('node:child_process'),assert=require('node:assert/strict');
const root=path.resolve(process.argv[2]),binary=process.env.CHROMIUM_BINARY,port=Number(process.env.QA_PORT||4219);
if(!binary)throw Error('Set CHROMIUM_BINARY to the verified headless shell');
const mime={'.js':'text/javascript','.mjs':'text/javascript','.glb':'model/gltf-binary','.html':'text/html','.json':'application/json','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.gz':'application/octet-stream'};
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname==='/'){res.writeHead(200,{'Content-Type':'text/html'});return res.end('<!doctype html><title>Aircraft image QA</title>')}
 const x=decodeURIComponent(u.pathname).replace(/^\//,''),p=path.resolve(root,x.startsWith('assets/')?'public/'+x:x);if(!p.startsWith(root+'/')){res.writeHead(403);return res.end()}
 fs.stat(p,(err,stat)=>{if(err||!stat.isFile()){res.writeHead(404);return res.end()}res.writeHead(200,{'Content-Type':mime[path.extname(p)]||'application/octet-stream','Content-Length':stat.size});fs.createReadStream(p).pipe(res)});
});
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'aircraft-archive-cpu-'));let proc,ws,seq=0;const pending=new Map();
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function send(method,params={}){const id=++seq;return new Promise((resolve,reject)=>{pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));setTimeout(()=>{if(pending.delete(id))reject(Error('CDP timeout '+method))},120000).unref()})}
async function ev(expression){const r=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value}
async function measure(){await send('HeapProfiler.collectGarbage');await sleep(100);let result={pss:0,rss:0,privateDirty:0,processes:0};const records=[];for(const p of fs.readdirSync('/proc').filter(n=>/^\d+$/.test(n))){try{const s=fs.readFileSync('/proc/'+p+'/stat','utf8'),parts=s.slice(s.lastIndexOf(')')+2).split(' ');records.push([+p,+parts[1]])}catch{}}
 const ids=new Set([proc.pid]);let changed;do{changed=false;for(const [id,ppid] of records)if(ids.has(ppid)&&!ids.has(id)){ids.add(id);changed=true}}while(changed);
 for(const id of ids)try{const s=fs.readFileSync('/proc/'+id+'/smaps_rollup','utf8'),get=k=>1024*Number(s.match(new RegExp('^'+k+':\\s+(\\d+) kB','m'))?.[1]||0);result.pss+=get('Pss');result.rss+=get('Rss');result.privateDirty+=get('Private_Dirty');result.processes++}catch{}
 return result;
}
async function main(){
 await new Promise(r=>server.listen(port,'127.0.0.1',r));
 proc=spawn(binary,['--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--headless','--remote-debugging-port=0','--user-data-dir='+tmp,'about:blank'],{stdio:['ignore','ignore','pipe']});
 const endpoint=await new Promise((resolve,reject)=>{let buf='';proc.stderr.on('data',d=>{buf+=d;const m=buf.match(/DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)\//);if(m)resolve(Number(m[1]))});proc.on('exit',c=>reject(Error('Chromium exited '+c+' '+buf.slice(-1500))));setTimeout(()=>reject(Error('Chromium CDP timeout '+buf)),30000).unref()});
 const page=(await(await fetch('http://127.0.0.1:'+endpoint+'/json/list')).json()).find(t=>t.type==='page');ws=new WebSocket(page.webSocketDebuggerUrl);await new Promise((r,j)=>{ws.addEventListener('open',r,{once:true});ws.addEventListener('error',j,{once:true})});
 ws.addEventListener('message',e=>{const d=JSON.parse(e.data),q=pending.get(d.id);if(q){pending.delete(d.id);d.error?q.reject(Error(JSON.stringify(d.error))):q.resolve(d.result)}});
 await send('Page.enable');await send('Page.navigate',{url:'http://127.0.0.1:'+port+'/'});await sleep(500);
 const baseline=await measure();
 const setup=await ev(`(async()=>{
  const T=await import('/source-v19/vendor/three.module.min.js');
  const {loadFlyhyAssets}=await import('/source-v19/flyhy-assets.js');
  const {makeSourcedJet}=await import('/source-v19/sourced-jet.js');
  const {makeCitationCockpit}=await import('/source-v19/citation-cockpit.js');
  const {makeConcordeCockpit}=await import('/source-v19/concorde-cockpit.js');
  const ctx=await loadFlyhyAssets('jet'),scene=new T.Scene();
  const jp=makeSourcedJet(ctx.registry,ctx.jet),jc=makeCitationCockpit(ctx.registry);scene.add(jp.plane,jc.group);ctx.releaseAircraftSources('jet');
  await ctx.loadAircraft('concorde');const cp=makeSourcedJet(ctx.registry,ctx.concorde),cc=makeConcordeCockpit(ctx.registry);if(!cc.available)throw Error('concorde cockpit unavailable');scene.add(cp.plane,cc.group);ctx.releaseAircraftSources('concorde');
  const roots={jet:[jp.plane,jc.group],concorde:[cp.plane,cc.group]},archive=ctx.registry.imageArchive;
  function maps(rs){const result=new Set();for(const r of rs)r.traverse(o=>{for(const m of Array.isArray(o.material)?o.material:[o.material])if(m){for(const v of Object.values(m))if(v?.isTexture)result.add(v);for(const u of Object.values(m.uniforms||{}))if(u?.value?.isTexture)result.add(u.value)}});return [...result]}
  const digest=async data=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',data))].map(x=>x.toString(16).padStart(2,'0')).join(''),canvas=document.createElement('canvas'),c=canvas.getContext('2d',{willReadFrequently:true});
  const bmp=async image=>{canvas.width=image.width;canvas.height=image.height;c.drawImage(image,0,0);const hash=await digest(c.getImageData(0,0,image.width,image.height).data.buffer);canvas.width=canvas.height=1;return hash};
  const textureState=t=>JSON.stringify([t.colorSpace,t.wrapS,t.wrapT,t.magFilter,t.minFilter,t.generateMipmaps,t.anisotropy,t.flipY,t.channel,t.rotation,t.offset?.toArray(),t.repeat?.toArray()]);
  const records={};for(const [name,rs] of Object.entries(roots)){const all=maps(rs),images=new Map(),bitmaps=[],canvases=[];for(const t of all){if(t.image?.close&&t.image.width>0){if(!images.has(t.image))images.set(t.image,{w:t.image.width,h:t.image.height,hash:await bmp(t.image)});bitmaps.push({texture:t,source:t.source,sampler:textureState(t),expected:images.get(t.image)})}else if(t.image instanceof HTMLCanvasElement)canvases.push({texture:t,image:t.image});}records[name]={bitmaps,canvases,uniqueImages:images.size,decodedBytes:[...images.values()].reduce((n,x)=>n+x.w*x.h*4,0)};}
  async function verify(name){const r=records[name],images=new Map();for(const x of r.bitmaps){if(x.texture.source!==x.source||textureState(x.texture)!==x.sampler||!x.texture.image?.close||x.texture.image.width!==x.expected.w||x.texture.image.height!==x.expected.h)throw Error(name+' source or sampler changed');if(!images.has(x.texture.image))images.set(x.texture.image,await bmp(x.texture.image));if(images.get(x.texture.image)!==x.expected.hash)throw Error(name+' pixel mismatch')}
   for(const x of r.canvases)if(x.texture.image!==x.image)throw Error('cockpit canvas changed');return {name,textures:r.bitmaps.length,uniqueImages:images.size,decodedBytes:r.decodedBytes,canvasTextures:r.canvases.length}}
  function suspend(name){const active=name==='jet'?'concorde':'jet',other=records[active],r=records[name],images=[...new Set(r.bitmaps.map(x=>x.texture.image).filter(Boolean))];archive.suspend(scene,roots[name]);const closed=images.filter(x=>x.width===0&&x.height===0).length,detached=r.bitmaps.filter(x=>x.texture.image===null).length;
   if(other.bitmaps.some(x=>!x.texture.image?.width))throw Error('active bitmap detached');if(!closed||!detached)throw Error(name+' no real bitmaps detached');return {name,closed,detached,expectedImages:r.uniqueImages,expectedTextures:r.bitmaps.length,archive:archive.info()}}
  async function resume(name){await archive.resume(roots[name]);return verify(name)}
  globalThis.qa={verify,suspend,resume,info:()=>archive.info()};return {jet:await verify('jet'),concorde:await verify('concorde'),archive:archive.info(),registry:ctx.registry.info()};
 })()`);
 const both=await measure(),cycles=[];
 for(let i=0;i<3;i++)for(const name of ['jet','concorde']){const suspended=await ev(`qa.suspend('${name}')`),inactive=await measure(),restored=await ev(`qa.resume('${name}')`),active=await measure();assert.equal(suspended.closed,suspended.expectedImages);assert.equal(suspended.detached,suspended.expectedTextures);cycles.push({iteration:i,name,suspended,inactive,restored,active})}
 console.log(JSON.stringify({pass:true,baseline,both,setup,cycles,final:await ev('qa.info()')},null,2));
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{try{ws?.close()}catch{}proc?.kill();server.close();try{fs.rmSync(tmp,{recursive:true,force:true})}catch{}});
