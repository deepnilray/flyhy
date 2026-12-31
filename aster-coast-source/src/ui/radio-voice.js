// Speak exactly the current simulated report. Never replay a cached wind or
// advisory over a new one. The panel remains usable without a speech engine.
export function spokenReport(text){
 return text.replace(/^(?:COAST CONTROL|CONTROL): /,'')
  .replace(/Open-Meteo \d\d:\d\d UTC\s*/,'')
  .replace(/\b(\d{3}) degrees/g,(_,n)=>n.split('').join(' ')+' degrees')
  .replace(/\b(Coast|Fjord) (\d\d)\b/g,(_,call,n)=>call+' '+n.split('').join(' '))
  .replace(/\bNM\b/g,'nautical miles').replace(/\bft\b/g,'feet');
}
export function createRadioVoice({host=globalThis,status=()=>{},cue=()=>{}}={}){
 let synth,active=null,enabled=true,watchdog;
 try{synth=host.speechSynthesis;synth?.getVoices()}catch{ synth=null }
 function stop(){
  clearTimeout(watchdog);
  if(active){active=null;try{synth.cancel()}catch{}}
  status(enabled?'READY':'MUTED');
 }
 function play(text){
  stop();
  if(!enabled||!text)return;
  if(!synth||!host.SpeechSynthesisUtterance){status('TEXT ONLY');return}
  try{
   const line=new host.SpeechSynthesisUtterance(spokenReport(text));
   const english=synth.getVoices().filter(v=>/^en(-|_|$)/i.test(v.lang));
   const voice=english.find(v=>v.localService&&v.lang==='en-GB')??english.find(v=>v.localService)??english[0];
   if(voice)line.voice=voice;
   line.lang=voice?.lang??'en-GB';line.rate=1.02;line.volume=.94;
   active=line;status('CALLING');
   line.onstart=()=>{if(active===line){clearTimeout(watchdog);cue('radio');status('RECEIVING')}};
   line.onend=()=>{if(active===line){active=null;clearTimeout(watchdog);cue('radio');status('READY')}};
   line.onerror=()=>{if(active===line){active=null;clearTimeout(watchdog);status('TEXT ONLY')}};
   watchdog=setTimeout(()=>{if(active===line){stop();status('TEXT ONLY')}},4500);
   synth.speak(line);
  }catch{stop();status('TEXT ONLY')}
 }
 return {play,stop,setEnabled(on){enabled=on;stop()}};
}

// Compact recorded transmissions share the station report's rounded wind.
// Detailed traffic vectors and runway length remain on the radio display.
export function stationClips({airport,weather,wind}){
 const parts=[airport==='airport'?'helle':'leknes',weather];
 if(!wind)return parts;
 if(wind.speedKnots===0)return [...parts,'calm'];
 const direction=String(wind.fromDeg||360).padStart(3,'0');
 return [...parts,'wind',...direction,'degrees',...String(wind.speedKnots),'knots'];
}
export function createController(options,host=globalThis){
 const fallback=createRadioVoice({...options,host});
 const buffers=new Map(),sources=new Set();
 let ctx,serial=0,enabled=true;
 function stop(){
  ++serial;
  for(const s of sources){s.onended=null;try{s.stop()}catch{}s.disconnect()}
  sources.clear();fallback.stop();
 }
 async function load(key){
  if(!buffers.has(key)){
   const url=new URL('radio/'+key+'.mp3',host.document.baseURI);
   buffers.set(key,host.fetch(url).then(r=>{
    if(!r.ok)throw Error('Station clip unavailable');
    return r.arrayBuffer();
   }).then(data=>ctx.decodeAudioData(data)).catch(e=>{buffers.delete(key);throw e}));
  }
  return buffers.get(key);
 }
 async function play(text,clips=[]){
  stop();
  if(!enabled||!text)return;
  const token=serial;
  if(!clips.length||!(host.AudioContext||host.webkitAudioContext))return fallback.play(text);
  try{
   ctx??=new (host.AudioContext||host.webkitAudioContext)();
   options.status('CALLING');
   await ctx.resume();
   if(serial!==token)return;
   const decoded=await Promise.all(clips.map(load));
   if(serial!==token)return;
   let start=ctx.currentTime+.035;
   options.status('RECEIVING');
   for(let i=0;i<decoded.length;i++){
    const source=ctx.createBufferSource();source.buffer=decoded[i];
    source.connect(ctx.destination);sources.add(source);
    source.onended=()=>{
     sources.delete(source);source.disconnect();
     if(serial===token&&!sources.size)options.status('READY');
    };
    if(clips[i]==='wind'||clips[i]==='calm')start+=.30;
    source.start(start);start+=source.buffer.duration;
   }
  }catch{
   if(serial===token){stop();fallback.play(text)}
  }
 }
 return {play,stop,setEnabled(on){enabled=on;stop();fallback.setEnabled(on)},
  dispose(){stop();buffers.clear();ctx?.close().catch(()=>{})}};
}
