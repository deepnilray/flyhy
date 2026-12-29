// Flyhy original procedural civil aviation sound effects. Audio ONLY: no music,
// recordings, remote assets, speech or network. One lazy gesture-unlocked context.
// All continuous oscillator/noise nodes are bounded and reused; one-shots capped.
import {contactStrength} from '../src/core/pilot-head.js';
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const num=(v,d=0)=>Number.isFinite(Number(v))?Number(v):d;
const mix=(a,b,t)=>a+(b-a)*t;
const approach=(a,b,dt,tau)=>mix(a,b,1-Math.exp(-clamp(dt,0,.25)/tau));
const ground=p=>['parked','taxi','takeoff','landed'].includes(p);
const enabledValue=v=>!(v===false||v==='off'||v==='0'||v===0);
const volumeValue=v=>{let x=num(v,.65);return clamp(x>1?x/100:x);};
export function createFlightSoundState(){return {jetSpool:.14,propRPM:850,gear:1,prevPhase:null,prevTime:null,prevGear:null,prevWarning:'',prevLandings:null,prevCrashes:null,stallClock:0,terrainClock:0,terrainSeverity:0,jointDistance:0,jointIndex:0,prevFlaps:0,groundStepClock:0,prevSpeed:0,events:[],initialized:false};}
export function flightSoundFrame(state,f={},o={}){
 const dt=clamp(num(o.dt,.05),0,.25),jet=f.aircraft!=='prop',classic=f.aircraft==='concorde',phase=f.phase||'parked',onGround=ground(phase),crashed=phase==='crashed',active=o.active!==false&&!o.hidden&&enabledValue(o.enabled??true)&&!f.pause;
 const speed=clamp(num(f.speed),0,classic?350:260),throttle=clamp(num(classic?f.engineSpool??f.throttle:f.throttle)),rpm=clamp(num(f.rpm,850),0,3600),height=Math.max(0,num(f.y)),air=clamp(Math.exp(-height/11000),.35,1),cockpit=(o.cam||f.cam)==='cockpit';
 const rawTime=num(f.time),landings=Math.max(0,num(f.landings)),crashes=Math.max(0,num(f.crashes));
 const reset=state.prevTime!==null&&(rawTime<state.prevTime-.25||landings<state.prevLandings||crashes<state.prevCrashes);
 const initial=!state.initialized||reset;
 // Gear position supplied by actual visual asset when possible, conservative inference otherwise.
 const gearTarget=jet?(Number.isFinite(Number(o.gear))&&o.gear!==null?clamp(Number(o.gear)):(onGround||phase==='crashed'||(num(f.near,1000)<95&&num(f.vertical)<.2&&speed<100)?1:0)):1;
 const nTarget=crashed?0:.145+.845*Math.pow(throttle,.78);
 if(initial){state.jetSpool=nTarget;state.propRPM=crashed?0:rpm;state.gear=gearTarget;state.prevGear=gearTarget;state.prevPhase=phase;state.prevTime=rawTime;state.prevLandings=landings;state.prevCrashes=crashes;state.prevWarning='';state.prevSpeed=speed;state.stallClock=0;state.terrainClock=0;state.terrainSeverity=0;state.jointDistance=state.jointIndex=0;state.prevFlaps=num(f.flaps);state.initialized=true}
 state.jetSpool=approach(state.jetSpool,nTarget,dt,nTarget>state.jetSpool?1.30:1.85);
 state.propRPM=approach(state.propRPM,crashed?0:rpm,dt,.24);
 state.gear=approach(state.gear,gearTarget,dt,.23);
 const gearMotion=jet?clamp(Math.abs(gearTarget-state.gear)*3.1+Math.abs(state.gear-(state.prevGear??state.gear))/Math.max(dt,.018)*.3):0;
 // Use actual control travel. Static extended surfaces should be silent.
 const flaps=clamp(num(f.flaps)),flapDelta=Math.abs(flaps-state.prevFlaps);
 const flapMotion=clamp(flapDelta/Math.max(.01,dt)*2);
 const events=[];const landing=state.prevPhase==='airborne'&&phase==='landed'||landings>state.prevLandings;
 const impact=state.prevPhase!=='crashed'&&crashed||crashes>state.prevCrashes;
 if(active&&!initial){
  if(landing)events.push({type:'touchdown',strength:contactStrength(f),cockpit});
  if(impact)events.push({type:'impact',strength:.8});
  if(cockpit&&!crashed&&Math.abs(state.prevFlaps-f.flapTarget)>.01&&Math.abs(flaps-f.flapTarget)<=.01)
   events.push({type:'detent',strength:.52});
 // Nonverbal caution tones, not an attempt at real avionics voice/copyrighted recording.
 const warning=String(f.warning||'');const stall=!!f.stall||/STALL|LOW AIRSPEED/.test(warning);const terrain=/PULL UP|TERRAIN AHEAD|TERRAIN · CLIMB/.test(warning)&&!stall;
 if(stall&&!crashed){state.stallClock-=dt;if(state.stallClock<=0){events.push({type:'stall',strength:.55});state.stallClock=.82;}}else state.stallClock=0;
 // Keep a genuine warning immediate and a sustained warning audible, but
 // do not restart the tone on every brief boundary flicker. PULL UP outranks caution.
 if(terrain&&!crashed){const severity=/PULL UP/.test(warning)?2:1;state.terrainClock-=dt;if(state.terrainClock<=0||severity>state.terrainSeverity){events.push({type:'terrain',strength:severity===2?.62:.45});state.terrainClock=1.45;state.terrainSeverity=severity;}}
 else{state.terrainClock=Math.max(0,state.terrainClock-dt);if(state.terrainClock<=0)state.terrainSeverity=0;}
 if(onGround&&speed>8&&!landing){
  // Aggregate adjacent joints at high speed to bound transient voice use.
  state.jointDistance+=speed*dt;
  const spacing=8.5*Math.ceil(speed*.19/8.5);
  if(state.jointDistance>=spacing){
   state.jointDistance%=spacing;
   const variation=.8+.2*Math.sin(++state.jointIndex*2.4);
   events.push({type:'runwayTick',strength:variation*clamp(speed/100,.08,.55)});
  }
 }else state.jointDistance=0;
 }else if(!active){state.stallClock=0;state.terrainClock=0;state.terrainSeverity=0;state.jointDistance=0;}
 // Power, wind, tyre/strut and weather layers use physically motivated but
 // intentionally stylised bounded gains; no claim these are actual engine recordings.
 const spool=clamp(state.jetSpool),power=Math.pow(spool,.88),prop=clamp(state.propRPM/3050),wind=clamp(speed/190),gust=clamp(Math.abs(num(f.rollRate))*.12+Math.abs(num(f.pitchRate))*.16+Math.max(0,num(f.load,1)-1)*.10+(f.stall?.20:0),0,.5);
 const weather=o.weather||'clear',storm=weather==='storm',rain=Number.isFinite(o.rainStrength)?clamp(o.rainStrength):storm?1:weather==='rain'?.82:weather==='snow'?.08:0;
 const throttleGain=crashed?0:1,exterior=cockpit?.43:1,windInside=cockpit?.52:1;
 const braking=onGround&&f.brake?clamp(speed/55):0,rollNoise=onGround?Math.pow(clamp(speed/95),.65):0;
 const values={
  active,jet,classic,cockpit,phase,spool,rpm:state.propRPM,gear:state.gear,gearMotion,
  jetFanHz:classic?mix(43,126,spool):mix(55,158,spool),jetFanGain:jet?(.024+.105*power)*(classic?.78:1)*exterior*throttleGain:0,
  jetTurbineHz:classic?mix(356,1280,spool):mix(410,1460,spool),jetTurbineGain:jet?(.006+.025*power)*(cockpit?.25:1)*throttleGain:0,
  jetRoarGain:jet?(.022+.145*power)*(classic?1.28:1)*exterior*air*throttleGain:0,
  jetRoarHz:classic?mix(78,340,spool):mix(105,405,spool),jetHissGain:jet?(.004+.053*power)*(cockpit?.29:1)*air*throttleGain:0,
  propHz:Math.max(7,state.propRPM*3/60),propGain:jet?0:(.026+.139*prop)*exterior*throttleGain,
  propHarmonicGain:jet?0:(.022+.062*prop)*exterior*throttleGain,propNoiseGain:jet?0:(.014+.061*prop)*exterior*air*throttleGain,
  windGain:(Math.pow(wind,1.37)*.158*(.88+gust))*windInside*air*(crashed?0:1),windHz:mix(430,1350,wind),
  buffetGain:(!onGround&&!crashed?clamp(gust+((f.stall)? .16:0))*.053:0)*windInside,
  rollGain:rollNoise*.105*(cockpit?.62:1)*(crashed?0:1),rollHz:mix(75,240,rollNoise),brakeGain:braking*.047*(cockpit?.72:1),
  rainGain:rain*(cockpit?.064:.042)*(crashed?.4:1),rainHz:cockpit?1730:3150,
  gearGain:crashed?0:Math.max(gearMotion*.045*(cockpit?.75:1),flapMotion*(cockpit?.016:.008)),
  gearHz:gearMotion>.1?mix(77,115,gearMotion):mix(117,170,flapMotion),
  cabinGain:cockpit&&!crashed?(.005+.013*power):0,
  cabinCutoff:cockpit?1800:14000,master:active?volumeValue(o.volume??.65):0,
  events
 };
 if(o.storyGround){
  // Same graph, no running engine in the apron. Wind/rain and restrained
  // footsteps follow actual player movement, not a prerecorded loop.
  for(const k of ['jetFanGain','jetTurbineGain','jetRoarGain','jetHissGain','propGain','propHarmonicGain','propNoiseGain','rollGain','brakeGain','gearGain','cabinGain','buffetGain'])values[k]=0;
  values.cabinCutoff=14000;values.windGain=.018;values.windHz=720;values.rainGain=rain*.035;values.rainHz=2900;
  events.length=0;
  if(active&&o.storyGround.walking){state.groundStepClock-=dt;if(state.groundStepClock<=0){events.push({type:'footstep',strength:.46});state.groundStepClock=.43}}
  else state.groundStepClock=0;
 }else state.groundStepClock=0;
 state.prevFlaps=flaps;state.prevPhase=phase;state.prevTime=rawTime;state.prevGear=state.gear;state.prevWarning=String(f.warning||'');state.prevLandings=landings;state.prevCrashes=crashes;state.prevSpeed=speed;state.events=events;
 return values;
}
const seeded=seed=>()=>{seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};
function createNoise(ctx,seconds=3.7,seed=17039){
 const n=Math.round(ctx.sampleRate*seconds),buf=ctx.createBuffer(1,n,ctx.sampleRate),v=buf.getChannelData(0),random=seeded(seed);let pink=0,brown=0;
 for(let i=0;i<n;i++){const white=random()*2-1;pink=pink*.93+white*.07;brown=brown*.994+white*.006;v[i]=clamp(white*.55+pink*.69+brown*.62,-1,1);}
 // Short crossfade to avoid a loop boundary impulse without quiet periodic gap.
 const cross=Math.min(Math.floor(ctx.sampleRate*.032),Math.floor(n*.05));for(let i=0;i<cross;i++){let t=i/(cross-1);v[n-cross+i]=mix(v[n-cross+i],v[i],t);}
 return buf;
}
const set=(p,v,t,tau=.045)=>{if(!p||!Number.isFinite(v))return;try{p.setTargetAtTime(v,t,Math.max(.008,tau));}catch{try{p.value=v}catch{}}};
export function createFlightAudioGraph(ctx,{destination=ctx.destination,seed=17039}={}){
 const nodes=[],sources=[],oneshots=new Set(),audioState=createFlightSoundState(),noiseBuf=createNoise(ctx,3.7,seed);
 let last=null,disposed=false,created=0,peakOneShots=0;
 const add=n=>{nodes.push(n);created++;return n};
 const gain=(g=0)=>{const n=add(ctx.createGain());n.gain.value=g;return n};
 const filter=(type,f,q=.7)=>{const n=add(ctx.createBiquadFilter());n.type=type;n.frequency.value=f;n.Q.value=q;return n};
 const compressor=add(ctx.createDynamicsCompressor());compressor.threshold.value=-14;compressor.knee.value=10;compressor.ratio.value=5.5;compressor.attack.value=.012;compressor.release.value=.19;
 const master=gain(0),cabin=filter('lowpass',14000,.74),bus=gain(1);bus.connect(cabin);cabin.connect(compressor);compressor.connect(master);master.connect(destination);
 // First reflections from two differently spaced cabin surfaces. Only the
 // physical mix is sent here. Keep control and warning buses direct.
 let reflection=null;
 if(ctx.createDelay&&ctx.createChannelMerger){
  const walls=add(ctx.createChannelMerger(2)),band=filter('highpass',230,.65);
  cabin.connect(band);
  for(const [channel,path] of [1.14,2.06].entries()){
   const tap=add(ctx.createDelay(.01));
   tap.delayTime.value=path/343;
   band.connect(tap);tap.connect(walls,0,channel);
  }
  reflection=gain(0);walls.connect(reflection);reflection.connect(compressor);
 }
 const alertBus=gain(.73);alertBus.connect(compressor);
 const controlBus=gain(1);controlBus.connect(compressor);
 function osc(f,type='sine',harmonics=null,detune=0){const o=add(ctx.createOscillator());o.frequency.value=f;o.detune.value=detune;if(harmonics&&ctx.createPeriodicWave){const real=new Float32Array(harmonics.length+1),imag=new Float32Array(harmonics.length+1);for(let i=0;i<harmonics.length;i++)imag[i+1]=harmonics[i];o.setPeriodicWave(ctx.createPeriodicWave(real,imag));}else o.type=type;const g=gain(0);o.connect(g);g.connect(bus);o.start();sources.push(o);return{o,g};}
 function noise(type,hz,Q=.8,offset=0,extra=null){let s=add(ctx.createBufferSource());s.buffer=noiseBuf;s.loop=true;s.loopStart=.032;let f=filter(type,hz,Q),g=gain(0);s.connect(f);if(extra){let ef=filter(extra.type,extra.hz,extra.q??.7);f.connect(ef);ef.connect(g);}else f.connect(g);g.connect(bus);s.start(0,offset%noiseBuf.duration);sources.push(s);return{s,f,g};}
 const fan=osc(65,'sine',[1,.48,.17,.11,.062]),fan2=osc(66,'sine',[1,.36,.15,.07],8),turbine=osc(490,'sine',[1,.11,.052],-5);
 const roar=noise('lowpass',180,.7,.23),hiss=noise('bandpass',1240,.83,1.13,{type:'highpass',hz:350});
 const prop=osc(45,'triangle',[1,.64,.45,.26,.145,.09,.055,.035]),propH=osc(90,'sine',[1,.36,.17,.062],4),propNoise=noise('bandpass',220,.6,2.02);
 const wind=noise('lowpass',500,.73,1.62,{type:'highpass',hz:65}),buffet=noise('lowpass',77,.72,3.05);
 const roll=noise('bandpass',110,.75,.72,{type:'lowpass',hz:810}),brake=noise('bandpass',1600,2.2,2.58);
 const rain=noise('highpass',1850,.7,2.98,{type:'lowpass',hz:7400}),gear=osc(77,'triangle',[1,.48,.18,.11]),cabinHum=osc(44,'sine',[1,.20,.06]);
 // Limit event allocation; audio graph steady state never creates more oscillators.
 function eventTone(freq,dur,amp,when=ctx.currentTime,endFreq=freq,kind='sine',alert=true,control=false){
  if(disposed||oneshots.size>=12)return;
  let o=ctx.createOscillator(),g=ctx.createGain();o.type=kind;o.frequency.setValueAtTime(freq,when);o.frequency.exponentialRampToValueAtTime(Math.max(10,endFreq),when+dur);g.gain.setValueAtTime(0,when);g.gain.linearRampToValueAtTime(amp,when+.013);g.gain.exponentialRampToValueAtTime(.0001,when+dur);o.connect(g);g.connect(control?controlBus:alert?alertBus:bus);let rec={o,g};oneshots.add(rec);peakOneShots=Math.max(peakOneShots,oneshots.size);o.onended=()=>{oneshots.delete(rec);try{o.disconnect();g.disconnect()}catch{}};o.start(when);o.stop(when+dur+.025);
 }
 let transientOffset=.17;
 function eventNoise(type,hz,dur,amp,when=ctx.currentTime,Q=.7){
  if(disposed||oneshots.size>=12)return;
  let o=ctx.createBufferSource(),f=ctx.createBiquadFilter(),g=ctx.createGain();o.buffer=noiseBuf;f.type=type;f.frequency.value=hz;f.Q.value=Q;g.gain.setValueAtTime(.0001,when);g.gain.linearRampToValueAtTime(amp,when+.010);g.gain.exponentialRampToValueAtTime(.0001,when+dur);o.connect(f);f.connect(g);g.connect(bus);let rec={o,g,f};oneshots.add(rec);peakOneShots=Math.max(peakOneShots,oneshots.size);o.onended=()=>{oneshots.delete(rec);try{o.disconnect();f.disconnect();g.disconnect()}catch{}};transientOffset=(transientOffset+.613)%3;o.start(when,transientOffset);o.stop(when+dur+.02);
 }
 function playEvent(e,when=ctx.currentTime){
  let k=clamp(num(e.strength,.5));
  switch(e.type){
   case 'touchdown':
    eventNoise('lowpass',175,.34,.26*k,when);
    eventNoise('bandpass',1150,.19,.14*k,when+.018,1.8);
    eventTone(68,.22,.10*k,when,34,'sine',false);
    // Belt webbing under load, delayed until the seat compresses.
    if(e.cockpit)eventNoise('bandpass',750+460*k,.21,.09*k*k,when+.048,.85);
    break;
   case 'detent':eventNoise('bandpass',940,.11,.11*k,when,1.25);break;
   case 'impact':eventNoise('lowpass',240,.58,.22*k,when);eventTone(78,.37,.075*k,when,27,'sine',false);break;
   case 'stall':eventTone(580,.14,.085*k,when,610);eventTone(690,.14,.073*k,when+.20,665);break;
   case 'terrain':eventTone(445,.16,.075*k,when,445);eventTone(445,.12,.058*k,when+.25,445);break;
   case 'footstep':eventNoise('lowpass',420,.12,.07*k,when);eventNoise('bandpass',1300,.062,.024*k,when+.025,1.2);break;
   case 'runwayTick':eventNoise('lowpass',225,.075,.037*k,when);break;
  }
 }
 function apply(v,t=ctx.currentTime){
  if(disposed)return;
  const n=(layer,amp,hz,rt=.07)=>{set(layer.g.gain,amp,t,rt);if(hz!==undefined)set((layer.o||layer.f).frequency,hz,t,rt)};
  n(fan,v.jetFanGain*.66,v.jetFanHz,.10);n(fan2,v.jetFanGain*.40,v.jetFanHz*1.027,.10);n(turbine,v.jetTurbineGain,v.jetTurbineHz,.14);
  n(roar,v.jetRoarGain,v.jetRoarHz,.13);n(hiss,v.jetHissGain,v.jetTurbineHz*.82,.12);n(prop,v.propGain,v.propHz,.07);n(propH,v.propHarmonicGain,v.propHz*2.0,.07);n(propNoise,v.propNoiseGain,v.propHz*2.8,.10);
  n(wind,v.windGain,v.windHz,.14);n(buffet,v.buffetGain,undefined,.09);n(roll,v.rollGain,v.rollHz);n(brake,v.brakeGain,undefined,.12);n(rain,v.rainGain,v.rainHz,.18);n(gear,v.gearGain,v.gearHz,.09);n(cabinHum,v.cabinGain,undefined,.14);
  if(reflection)set(reflection.gain,v.cockpit?.17:0,t,.09);
  set(cabin.frequency,Math.min(v.cabinCutoff,ctx.sampleRate*.45),t,.16);set(master.gain,v.master,t,v.master===0?.025:.07);
  for(const e of v.events||[])playEvent(e,t);last=v;
 }
 function cue(action){
  if(action==='flaps'||action==='gear'||action==='brake'){
   playEvent({type:'detent',strength:.64});
   return;
  }
  const frequencies={powerUp:[480,660],powerDown:[660,480],pitchUp:[410,500],pitchDown:[500,410],rollLeft:[320,390],rollRight:[390,320],rudderLeft:[260,320],rudderRight:[320,260],stick:[365,285],pause:[410,255],start:[255,475],reset:[545,330],camera:[580,420],select:[475,380]};
  const [a,b]=frequencies[action]??[390,305],now=ctx.currentTime;
  eventTone(a,.065,.035,now,b,'triangle',false,true);
 }
 return {context:ctx,apply,cue,update(f,o={}){let v=flightSoundFrame(audioState,f,o);apply(v);return v},silent(){set(master.gain,0,ctx.currentTime,.015)},info(){return{nodes:created,continuousSources:sources.length,oneshots:oneshots.size,maxOneshots:12,peakOneShots,state:ctx.state||'offline',last,disposed}},dispose(){if(disposed)return;disposed=true;for(const r of oneshots){try{r.o.stop();r.o.disconnect();r.g.disconnect();r.f?.disconnect()}catch{}}oneshots.clear();for(const n of sources)try{n.stop()}catch{}for(const n of nodes)try{n.disconnect()}catch{}},audioState};
}
// Lazy, shared runtime context for this one simulator instance. No audio before
// click/key gesture. Suspend when paused/photo/menu/hidden; no accumulating timers.
export function createFlightAudio({enabled=true,volume=.65,AudioContextClass,onError=()=>{}}={}){
 let ctx=null,graph=null,unlocked=false,closed=false,active=false,suspendTimer=null,lastError='',resumePending=null,desired=enabledValue(enabled),level=volumeValue(volume);
 const Context=AudioContextClass||globalThis.AudioContext||globalThis.webkitAudioContext;
 const supports=!!Context;function failure(e){lastError=String(e?.message||e);try{onError(lastError)}catch{}}
 function clearTimer(){if(suspendTimer!==null){clearTimeout(suspendTimer);suspendTimer=null;}}
 function resume(){if(!ctx||ctx.state==='closed'||!desired||!active)return Promise.resolve(false);if(ctx.state==='running')return Promise.resolve(true);if(resumePending)return resumePending;resumePending=Promise.resolve(ctx.resume()).then(()=>ctx.state==='running').catch(e=>{failure(e);return false}).finally(()=>{resumePending=null});return resumePending;}
 function pause(immediate=false){active=false;graph?.silent();clearTimer();if(!ctx||ctx.state==='closed'||ctx.state==='suspended')return;if(immediate){Promise.resolve(ctx.suspend()).catch(failure);}else{suspendTimer=setTimeout(()=>{suspendTimer=null;if(!active&&ctx?.state==='running')Promise.resolve(ctx.suspend()).catch(failure);},115);}}
 async function unlock(){if(closed||!supports||!desired)return false;try{if(!ctx){ctx=new Context({latencyHint:'interactive'});graph=createFlightAudioGraph(ctx);}unlocked=true;active=true;clearTimer();await resume();return ctx.state==='running'}catch(e){failure(e);return false;}}
 function update(f,o={}){
  if(closed)return null;if(o.enabled!==undefined&&enabledValue(o.enabled)!==desired)setEnabled(o.enabled);if(o.volume!==undefined)level=volumeValue(o.volume);
  const run=desired&&o.active!==false&&!o.hidden&&!f?.pause;if(!unlocked||!graph){return null}
  if(!run){if(active)pause(!!o.hidden);return graph.update(f,{...o,active:false,volume:0,enabled:false});}
  if(!active){active=true;clearTimer();void resume();}else if(ctx.state==='suspended'){void resume();}
  return graph.update(f,{...o,active:true,volume:level,enabled:desired});
 }
 function cue(action){if(!desired||!active||!unlocked||!graph)return false;graph.cue(action);return true}
 function setEnabled(v){desired=enabledValue(v);if(!desired)pause(true);return desired}
 function setVolume(v){level=volumeValue(v);return level}
 return {unlock,update,pause,cue,setEnabled,setVolume,info:()=>({supported:supports,enabled:desired,volume:level,unlocked,active,state:ctx?.state||'locked',error:lastError,graph:graph?.info()||null}),dispose(){if(closed)return;closed=true;pause(true);clearTimer();graph?.dispose();if(ctx&&ctx.state!=='closed')Promise.resolve(ctx.close()).catch(failure);ctx=null;graph=null;}};
}
