// QA-only, same fixed physical scene and camera. Actual WebGL 2.0 A/B and Low parity.
const {chromium}=require('playwright'),fs=require('fs'),assert=require('assert/strict'),crypto=require('crypto');
const url=process.env.TEST_URL||'http://127.0.0.1:4199/',out=process.argv[2];fs.mkdirSync(out,{recursive:true});
const report={captures:[],errors:[],checks:[]};const save=()=>fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));
(async()=>{let b;try{
 b=await chromium.launch({executablePath:process.env.CHROMIUM_BINARY,headless:true,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
 const c=await b.newContext({viewport:{width:1280,height:720},deviceScaleFactor:1,reducedMotion:'reduce'});
 const p=await c.newPage();p.on('pageerror',e=>{report.errors.push(e.message);console.error(e.message)});p.on('console',m=>{if(m.type()==='error'){report.errors.push(m.text());console.error(m.text())}});
 await p.goto(url+'?qaRidgePhoto=1&terrainProfile=full&quality=high&play=free&departure=airport&aircraft=prop&mode=accessible&weather=clear&light=day',{waitUntil:'domcontentloaded',timeout:120000});
 await p.waitForFunction(()=>typeof engineRebuildStatus==='function'&&window.__qaRidge,null,{timeout:240000});console.log('BOOTED');
 const evalQA=(f,a)=>p.evaluate(f,a);
 async function settle(){for(let i=0;i<50;i++){let r=await evalQA(()=>__qaRidge.warm(8));if(!r.pending&&!r.job&&!r.morphs)break;if(i===49)throw Error('terrain unsettled');}await p.waitForFunction(()=>!__qaRidge.info().photo.photoLoading,null,{timeout:120000});}
 async function stable(){let prior='',same=0;for(let i=0;i<12;i++){await evalQA(()=>__qaRidge.timedDraw());const s=await evalQA(()=>JSON.stringify(__qaRidge.info().render));if(prior===s)same++;else same=0;prior=s;if(same>=2)return;}throw Error('renderer draw counts unsettled');}
 async function snap(label){const t=[];for(let i=0;i<2;i++)t.push(await evalQA(()=>__qaRidge.timedDraw()));const d=await evalQA(()=>({capture:__qaRidge.draw(),info:__qaRidge.info(),clock:engineRebuildStatus().clock.tick}));assert.equal(d.capture.glError,0);assert(d.capture.context.includes('WebGL 2.0'));const img=Buffer.from(d.capture.frame.split(',')[1],'base64');fs.writeFileSync(out+'/'+label+'.png',img);d.sha=crypto.createHash('sha256').update(img).digest('hex');delete d.capture.frame;d.label=label;d.timings=t;report.captures.push(d);save();console.log('CAPTURE',label,JSON.stringify({normal:d.info.normal,render:d.info.render,textureCount:d.info.memory.textures}));return d;}
 async function configure(f,q){await evalQA(({f,q})=>{__qaRidge.fixedPose(f);__qaRidge.ridge(false);__qaRidge.tier(q);},{f,q});await settle();await stable();}
 async function photo(on,expected){await evalQA(on=>__qaRidge.ridge(on),on);await p.waitForFunction(expected=>__qaRidge.info().photo.photoRegion===expected&&!__qaRidge.info().photo.photoLoading,expected,{timeout:120000});await stable();}
 function same(a,z){assert.deepEqual(a.info.camera,z.info.camera);assert.deepEqual(a.info.terrain,z.info.terrain);assert.deepEqual(a.info.render,z.info.render);assert.equal(a.clock,z.clock);}
 const fixtures=[{name:'ridge-close',east:490900,north:7582100,altitude:220,heading:-.223,pitch:-.24},{name:'ridge-far',east:491500,north:7582500,altitude:350,heading:-.6,pitch:-.12},{name:'ridge-overlap',east:489000,north:7576200,altitude:350,heading:.2,pitch:-.2}];
 for(const f of fixtures){
  await configure(f,'high');const a=await snap(f.name+'-high-before');assert.notEqual(a.info.photo.photoRegion,'ridge');await photo(true,'ridge');const z=await snap(f.name+'-high-after');same(a,z);assert.equal(z.info.photo.photoGPUEstimatedBytes,13653334);assert.equal(z.info.memory.textures,a.info.memory.textures);await photo(false,a.info.photo.photoRegion);const r=await snap(f.name+'-high-revert');same(a,r);assert.equal(r.info.memory.textures,a.info.memory.textures);report.checks.push({fixture:f.name,highDrawTriangles:a.info.render,photoBefore:a.info.photo.photoRegion,photoAfter:z.info.photo.photoRegion,textureCount:z.info.memory.textures,additionalSampler:0,photoGPUBytes:z.info.photo.photoGPUEstimatedBytes});save();
  if(f.name==='ridge-close'){await configure(f,'low');const l0=await snap('ridge-low-before');await photo(true,l0.info.photo.photoRegion);const l1=await snap('ridge-low-after');same(l0,l1);assert.equal(l0.sha,l1.sha);assert.equal(l0.info.memory.textures,l1.info.memory.textures);report.checks.push({fixture:'ridge-low',exactPng:l0.sha,extraSampler:0});save();}
 }

 assert.deepEqual(report.errors,[]);report.pass=true;save();console.log('PASS north ridge native photo actual A/B',JSON.stringify(report.checks));
}catch(e){report.error=e.stack;save();console.error(e);process.exitCode=1}finally{await b?.close()}})();
