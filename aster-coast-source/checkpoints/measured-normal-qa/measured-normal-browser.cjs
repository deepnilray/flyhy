// QA-only, same fixed physical scene and camera. Actual WebGL 2.0 A/B and Low parity.
const {chromium}=require('playwright'),fs=require('fs'),assert=require('assert/strict'),crypto=require('crypto');
const url=process.env.TEST_URL||'http://127.0.0.1:4198/',out=process.argv[2];fs.mkdirSync(out,{recursive:true});
const report={captures:[],errors:[],checks:[]};const save=()=>fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));
(async()=>{let b;try{
 b=await chromium.launch({executablePath:process.env.CHROMIUM_BINARY,headless:true,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
 const c=await b.newContext({viewport:{width:1280,height:720},deviceScaleFactor:1,reducedMotion:'reduce'});
 const p=await c.newPage();p.on('pageerror',e=>{report.errors.push(e.message);console.error(e.message)});p.on('console',m=>{if(m.type()==='error'){report.errors.push(m.text());console.error(m.text())}});
 await p.goto(url+'?qaMeasuredNormal=1&terrainProfile=full&quality=high&play=free&departure=airport&aircraft=prop&mode=accessible&weather=clear&light=day',{waitUntil:'domcontentloaded',timeout:120000});
 await p.waitForFunction(()=>typeof engineRebuildStatus==='function'&&window.__qaNormal,null,{timeout:240000});console.log('BOOTED');
 const evalQA=(f,a)=>p.evaluate(f,a);
 async function settle(){for(let i=0;i<50;i++){let r=await evalQA(()=>__qaNormal.warm(8));if(!r.pending&&!r.job&&!r.morphs)break;if(i===49)throw Error('terrain unsettled');}await p.waitForFunction(()=>!__qaNormal.info().photo.photoLoading,null,{timeout:120000});}
 async function stable(){let prior='',same=0;for(let i=0;i<12;i++){await evalQA(()=>__qaNormal.timedDraw());const s=await evalQA(()=>JSON.stringify(__qaNormal.info().render));if(prior===s)same++;else same=0;prior=s;if(same>=2)return;}throw Error('renderer draw counts unsettled');}
 async function snap(label){const t=[];for(let i=0;i<2;i++)t.push(await evalQA(()=>__qaNormal.timedDraw()));const d=await evalQA(()=>({capture:__qaNormal.draw(),info:__qaNormal.info(),clock:engineRebuildStatus().clock.tick}));assert.equal(d.capture.glError,0);assert(d.capture.context.includes('WebGL 2.0'));const img=Buffer.from(d.capture.frame.split(',')[1],'base64');fs.writeFileSync(out+'/'+label+'.png',img);d.sha=crypto.createHash('sha256').update(img).digest('hex');delete d.capture.frame;d.label=label;d.timings=t;report.captures.push(d);save();console.log('CAPTURE',label,JSON.stringify({normal:d.info.normal,render:d.info.render,textureCount:d.info.memory.textures}));return d;}
 async function configure(f,q){await evalQA(({f,q})=>{__qaNormal.normal(false);__qaNormal.fixedPose(f);__qaNormal.tier(q);},{f,q});await settle();await stable();}
 async function fill(){await evalQA(()=>__qaNormal.normal(true));for(let i=0;i<12;i++){const n=await evalQA(()=>__qaNormal.fill());if(n?.active)return n;}throw Error('survey normal window did not activate');}
 function same(a,z){assert.deepEqual(a.info.camera,z.info.camera);assert.deepEqual(a.info.terrain,z.info.terrain);assert.deepEqual(a.info.render,z.info.render);assert.equal(a.clock,z.clock);}
 const fixtures=[{name:'ridge',east:491500,north:7582500,altitude:350,heading:-.6,pitch:-.12},{name:'reine',east:422500,north:7539500,altitude:420,heading:-.4,pitch:-.12},{name:'helle',east:487500,north:7571000,altitude:300,heading:.2,pitch:-.14}];
 for(const f of fixtures){
  await configure(f,'high');const a=await snap(f.name+'-high-before');assert(!a.info.normal.active);await fill();await stable();const z=await snap(f.name+'-high-after');assert(z.info.normal.active);assert.equal(z.info.normal.bytes,262144);assert.equal(z.info.normal.sampler,1);same(a,z);assert.equal(z.info.memory.textures-a.info.memory.textures,1);
  await evalQA(()=>__qaNormal.normal(false));await stable();const r=await snap(f.name+'-high-revert');same(a,r);assert.equal(r.info.memory.textures,a.info.memory.textures);assert(!r.info.normal.active);report.checks.push({fixture:f.name,highDrawTriangles:a.info.render,additionalSampler:1,bytes:262144});save();
  if(f.name==='ridge'){await configure(f,'low');const l0=await snap('ridge-low-before');await evalQA(()=>{__qaNormal.normal(true);__qaNormal.fill()});await stable();const l1=await snap('ridge-low-after');same(l0,l1);assert.equal(l0.sha,l1.sha);assert.equal(l1.info.normal.bytes,0);assert.equal(l1.info.normal.sampler,0);assert.equal(l0.info.memory.textures,l1.info.memory.textures);report.checks.push({fixture:'ridge-low',exactPng:l0.sha,extraSampler:0,bytes:0});save();}
 }
 assert.deepEqual(report.errors,[]);report.pass=true;save();console.log('PASS measured normal actual A/B',JSON.stringify(report.checks));
}catch(e){report.error=e.stack;save();console.error(e);process.exitCode=1}finally{await b?.close()}})();
