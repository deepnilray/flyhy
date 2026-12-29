// Reproduce a short propeller, rain and touchdown mix using the existing Web
// Audio graph without loading terrain. Run from the engine root. Pass a WAV
// filename to retain the rendered stereo sample for listening.
const {chromium} = require('playwright');
const fs = require('node:fs');
const assert = require('node:assert/strict');

async function renderMix(){
  const {createFlightAudioGraph,flightSoundFrame}=await import('/source-v19/flight-audio.js');
  const ctx=new OfflineAudioContext(2,96000,24000);
  const graph=createFlightAudioGraph(ctx);
  const events=[];
  for(let i=0;i<240;i++){
    const time=i/60,landed=time>=2;
    const f={
      aircraft:'prop',cam:'cockpit',time,phase:landed?'landed':'airborne',
      landings:+landed,rpm:landed?990:1500,throttle:landed?0:.4,
      vertical:landed?0:-1.37,landingSample:landed?{sinkRate:1.37,speed:40}:null,
      speed:landed?40-(time-2)*4:40,brake:time>=2.5,flaps:Math.min(1,.5+time*.5)
    };
    const v=flightSoundFrame(graph.audioState,f,{dt:1/60,weather:'rain'});
    events.push(...v.events);
    graph.apply(v,time);
  }
  const buf=await ctx.startRendering(),left=buf.getChannelData(0),right=buf.getChannelData(1);
  let energy=0,side=0,peak=0;
  const pcm=new Int16Array(2*left.length);
  for(let i=0;i<left.length;i++){
    const a=left[i],b=right[i];
    energy+=(a*a+b*b)*.5;
    side+=((a-b)*.5)**2;
    peak=Math.max(peak,Math.abs(a),Math.abs(b));
    pcm[2*i]=Math.round(a*32767);
    pcm[2*i+1]=Math.round(b*32767);
  }
  const stats={rms:Math.sqrt(energy/left.length),side:Math.sqrt(side/left.length),
    peak,nodes:graph.info().nodes,events};
  graph.dispose();
  let data='';
  const bytes=new Uint8Array(pcm.buffer);
  for(let i=0;i<bytes.length;i+=8192)data+=String.fromCharCode(...bytes.subarray(i,i+8192));
  return {data:btoa(data),stats};
}
function wave(data){
  const pcm=Buffer.from(data,'base64'),v=Buffer.alloc(44);
  v.write('RIFF');
  v.writeUInt32LE(pcm.length+36,4);
  v.write('WAVEfmt ',8);
  v.writeUInt32LE(16,16);
  v.writeUInt16LE(1,20);
  v.writeUInt16LE(2,22);
  v.writeUInt32LE(24000,24);
  v.writeUInt32LE(96000,28);
  v.writeUInt16LE(4,32);
  v.writeUInt16LE(16,34);
  v.write('data',36);
  v.writeUInt32LE(pcm.length,40);
  return Buffer.concat([v,pcm]);
}
(async()=>{
  const b=await chromium.launch({
    executablePath:process.env.CHROMIUM_BINARY||undefined,args:['--no-sandbox']
  });
  try{
    const p=await b.newPage();
    await p.route('**/*',r=>{
      const path=new URL(r.request().url()).pathname;
      if(path==='/')return r.fulfill({contentType:'text/html',body:'<title>Local flight audio</title>'});
      if(!['/source-v19/flight-audio.js','/src/core/pilot-head.js'].includes(path))return r.abort();
      return r.fulfill({contentType:'text/javascript',body:fs.readFileSync('.'+path)});
    });
    await p.goto('http://sound.local/');
    const {data,stats}=await p.evaluate(renderMix);
    console.log(stats);
    if(process.argv[2])fs.writeFileSync(process.argv[2],wave(data));
    assert(stats.rms>.001 && stats.peak<1,'audible and unclipped');
    assert.equal(stats.events.filter(e=>e.type==='touchdown').length,1);
    if(!process.env.BEFORE)assert(stats.side>.0001,'nonzero cabin reflections');
  }finally{await b.close()}
})()
