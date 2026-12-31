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
