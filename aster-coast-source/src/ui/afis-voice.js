// Local, explicitly requested playback of the existing simulated AFIS report. No remote speech service.
export function offlineVoicePlan(report){
 if(!report||!['airport','leknes'].includes(report.airport))return [];
 const keys=['squelch-open','station-'+report.airport];
 if(['clear','overcast','rain','snow','maritime','storm'].includes(report.weather))keys.push('weather-'+report.weather);
 const wind=report.wind;
 if(wind&&Number.isInteger(wind.speedKnots)&&wind.speedKnots>=0){
  if(wind.speedKnots<1)keys.push('wind-calm');
  else if(Number.isInteger(wind.fromDeg)&&wind.fromDeg>=0&&wind.fromDeg<360&&wind.fromDeg%10===0&&wind.speedKnots<=60)keys.push('wind-from-'+wind.fromDeg,'wind-speed-'+wind.speedKnots);
  else keys.push('wind-display');
 }
 if(Number.isFinite(report.runwayLength))keys.push([949,1071].includes(report.runwayLength)?'runway-'+report.runwayLength:'runway-display');
 if(Array.isArray(report.guidance?.voiceKeys))keys.push(...report.guidance.voiceKeys);
 keys.push('squelch-close');return keys;
}
export function createAFISVoice({baseURL=globalThis.document?.baseURI,AudioClass=globalThis.Audio,speech=globalThis.speechSynthesis,UtteranceClass=globalThis.SpeechSynthesisUtterance,onStatus=()=>{}}={}){
 let enabled=false,voiceMode='radio',audible=true,active=false,disposed=false,token=0,speaking=false,medium=null,player=null,utterance=null,status='idle';
 function notify(next){if(next===status)return;status=next;onStatus(next)}
 function stop(){
  token++;speaking=false;const current=medium;medium=null;
  if(current==='speech'&&utterance){utterance.onend=utterance.onerror=null;try{speech.cancel()}catch{}}
  utterance=null;
  if(player){player.onended=player.onerror=null;try{player.pause();player.removeAttribute('src');player.load()}catch{}}
  notify('idle');
 }
 const allowed=()=>enabled&&audible&&active&&!disposed;
 function finish(id,next='idle'){if(id!==token)return;stop();notify(next)}
 function recorded(report,id){
  if(!allowed()||id!==token)return false;
  const keys=offlineVoicePlan(report);if(!AudioClass||!baseURL||!keys.length){finish(id,'unavailable');return false}
  try{player??=new AudioClass();player.preload='none';player.volume=.72;medium='recorded';speaking=true;notify('speaking');let n=0;
   function next(){if(id!==token||!allowed())return;if(n>=keys.length){finish(id);return}player.src=new URL('assets/afis-voice/'+keys[n++]+'.mp3',baseURL).href;player.onended=next;player.onerror=()=>finish(id,'unavailable');try{Promise.resolve(player.play()).catch(()=>finish(id,'unavailable'))}catch{finish(id,'unavailable')}}
   next();return true;
  }catch{finish(id,'unavailable');return false}
 }
 function localVoice(){try{return speech?.getVoices?.().find(v=>v.localService===true&&/^en(?:-|$)/i.test(v.lang))??null}catch{return null}}
 function speakReport(report){
  if(!allowed()||typeof report?.response!=='string'||!report.response.trim())return false;stop();const id=token;if(voiceMode==='radio')return recorded(report,id);const voice=localVoice();
  if(voice&&UtteranceClass){try{const text=(report.response+(report.guidance?.text?' '+report.guidance.text:'')).replaceAll('Helle Information','Hell-eh Information').replaceAll('Leknes Information','Lekness Information'),u=new UtteranceClass(text);u.voice=voice;u.lang=voice.lang;u.rate=.92;u.volume=.72;utterance=u;medium='speech';speaking=true;notify('speaking');u.onend=()=>finish(id);u.onerror=()=>{if(id===token){utterance=null;medium=null;finish(id,'unavailable')}};speech.speak(u);return true}catch{utterance=null;medium=null}}
  finish(id,'unavailable');return false;
 }
 return Object.freeze({speak:speakReport,cancel:stop,setMode(v){if(!['radio','device'].includes(v))return false;if(voiceMode!==v){stop();voiceMode=v}return true},setEnabled(v){enabled=!!v;if(!enabled)stop();return enabled},setAudible(v){audible=!!v;if(!audible)stop()},setActive(v){v=!!v;if(active===v)return;active=v;if(!active)stop()},dispose(){if(disposed)return;disposed=true;stop();player=null},info:()=>({enabled,voiceMode,audible,active,speaking,medium,status})});
}

// Keep the existing engine/ambience graph audible but below the radio call.
export function createRadioDucker(audio){
 let original=null;return active=>{
  if(active&&original===null){const level=Number(audio.info().volume);if(Number.isFinite(level)){original=level;audio.setVolume(level*.38)}}
  else if(!active&&original!==null){audio.setVolume(original);original=null}
 };
}
