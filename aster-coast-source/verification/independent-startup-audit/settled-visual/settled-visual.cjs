// QA-only exact fixed native preview and deterministic equal warm-count comparison.
// Both exact source copies have identical renderer-v19 QA hook (see settled-hook.js).
const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),assert=require('assert/strict'),crypto=require('crypto');
const [base,test,out]=process.argv.slice(2);fs.mkdirSync(out,{recursive:true});
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
async function one(kind,url,tier){let b;const r={kind,tier,errors:[],captures:[]},prefix=path.join(out,kind+'-'+tier),save=()=>fs.writeFileSync(prefix+'.json',JSON.stringify(r,null,2));
try{b=await chromium.launch({executablePath:process.env.CHROMIUM_BINARY,headless:true,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});const mobile=tier==='low',ctx=await b.newContext({viewport:mobile?{width:844,height:390}:{width:1280,height:720},hasTouch:mobile,isMobile:mobile,deviceScaleFactor:1,reducedMotion:'reduce'});
if(mobile)await ctx.addInitScript(()=>{Object.defineProperty(navigator,'deviceMemory',{get:()=>4});Object.defineProperty(navigator,'hardwareConcurrency',{get:()=>4});const p=WebGL2RenderingContext.prototype,g=p.getParameter;p.getParameter=function(q){const v=g.call(this,q);return q===this.MAX_TEXTURE_IMAGE_UNITS?Math.min(16,v):v}});
const p=await ctx.newPage();p.on('pageerror',e=>r.errors.push(e.message));p.on('console',m=>{if(m.type()==='error')r.errors.push(m.text())});
await p.goto(url+'?qaSettled=1&quality='+tier+'&play=free&departure=coast&aircraft=prop&mode=full&fdm=jsbsim&weather='+(mobile?'rain':'clear')+'&light='+(mobile?'day':'dusk'),{waitUntil:'domcontentloaded',timeout:120000});await p.waitForFunction(()=>typeof engineRebuildStatus==='function'&&window.__qaSettled&&document.querySelector('#loading').hidden&&!document.querySelector('#start').disabled,null,{timeout:240000}); 
async function capture(n){const d=await p.evaluate(()=>window.__qaSettled.capture()),img=Buffer.from(d.png.split(',')[1],'base64');delete d.png;fs.writeFileSync(prefix+'-'+n+'.png',img);r.captures.push({warmCount:n,sha:sha(img),...d});save();console.log(kind,tier,n,JSON.stringify({size:d.size,pending:d.pending,morphs:d.morphs,skyline:d.skyline,render:d.render,sha:sha(img)}));}
for(let i=1;i<=4;i++){for(let j=0;j<8;j++)await p.evaluate(()=>window.__qaSettled.warm(8));await capture(i*64)}
const last=r.captures.at(-1);assert(last.pending===0&&!last.job&&last.morphs===0,'terrain not settled');assert.deepEqual(r.errors,[]);r.pass=true;save();
}catch(e){r.error=e.stack;save();throw e}finally{await b?.close()}}
(async()=>{for(const tier of (process.env.QA_TIER?[process.env.QA_TIER]:['low','high']))for(const [kind,url] of [['baseline',base],['candidate',test]])await one(kind,url,tier)})().catch(e=>{console.error(e);process.exitCode=1});
