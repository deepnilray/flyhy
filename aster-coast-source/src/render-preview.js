import {makeFlightRelease} from './adapters/flight-release.js';
import {createRenderer} from './adapters/renderer-v19.js';
import {createProbe,advanceProbe,setProbeAltitude,renderProbePose,CAMERA_LIMIT_M} from './render-probe.js';
const $=id=>document.getElementById(id),flight=makeFlightRelease(),canvas=$('scene');
const parameters=new URLSearchParams(location.search);
let renderer,seed,probe,original,paused=true,started=false,lost=false,last=0,turn=0,rendered=0,stamp=0,fps=0,lastDraw=0;
const beacons=()=>flight.points();
const read=()=>({speed:Number($('speed').value),vertical:Number($('vertical').value),turn});
const pose=()=>renderProbePose(seed,probe,{view:$('view').value,look:Number($('look').value),beacons:beacons()});
for(const [id,out]of[['speed','speed-out'],['vertical','vertical-out']])$(id).addEventListener('input',()=>$(out).textContent=$(id).value+' m/s');
function stop(reason){paused=true;lost=true;$('pause').disabled=true;$('error').textContent=String(reason?.message||reason);}
function refreshPaused(){if(!renderer||!paused||lost||!probe)return;try{const p=pose();renderer.prepareSafety(p,0,true);renderer.draw(p,0,true);$('meter').textContent=Math.round(probe.altitude)+' m ASL · PAUSED · '+$('quality').value.toUpperCase();}catch(e){stop(e)}}
function togglePause(next){paused=next;last=0;turn=0;$('pause').textContent=paused?'RESUME':'PAUSE';}
function draw(now){
 requestAnimationFrame(draw);if(!renderer||paused||lost||document.hidden){last=0;return;}
 if(lastDraw&&now-lastDraw<1000/60-.5)return;const dt=last?Math.min(.1,(now-last)/1000):0;
 last=now;lastDraw=now;probe=advanceProbe(probe,read(),dt);
 try{const p=pose();renderer.prepareSafety(p,dt,false);renderer.draw(p,dt,false);
  rendered++;if(now-stamp>=1000){fps=rendered*1000/Math.max(1,now-stamp);stamp=now;rendered=0;}
  $('meter').textContent=Math.round(probe.altitude)+' m ASL · '+fps.toFixed(1)+' FPS · '+$('quality').value.toUpperCase();
  $('notice').textContent=probe.numericGuard?'100 km numeric safety guard reached. Beyond camera range the ground is naturally invisible.':probe.edge?'Measured terrain boundary reached: horizontal travel held, vertical camera exploration remains available.':'Visual camera test only. No flight dynamics, navigation, campaign, or saves. Above the camera draw distance, terrain naturally disappears.';
 }catch(e){stop(e)}
}
$('quality').value=['low','medium','high'].includes(parameters.get('quality'))?parameters.get('quality'):'medium';
$('weather').value=['clear','maritime','overcast','rain'].includes(parameters.get('weather'))?parameters.get('weather'):'overcast';
$('start').addEventListener('click',async()=>{
 if(started)return;started=true;$('start').disabled=true;$('quality').disabled=true;$('weather').disabled=true;$('error').textContent='Preparing measured terrain…';
 try{await flight.prepare({baseURL:document.baseURI,onProgress:m=>$('error').textContent='Preparing terrain '+(m.done??'')+' / '+(m.total??'')});
  seed=flight.spawn({departure:'coast',aircraft:'concorde',mode:'accessible'});original=createProbe(seed.x,seed.z,seed.heading);probe={...original};
  renderer=await createRenderer({canvas,state:pose(),terrain:flight,baseURL:document.baseURI,onLost:stop,settings:{quality:$('quality').value,weather:$('weather').value,light:'day'}});
  $('error').textContent='';$('start').textContent='TEST ACTIVE';$('pause').disabled=false;stamp=performance.now();togglePause(false);
 }catch(e){stop(e);$('start').disabled=false;$('start').textContent='RELOAD TO RETRY';$('start').onclick=()=>location.reload();}
});
$('pause').onclick=()=>togglePause(!paused);
$('reset').onclick=()=>{if(!probe)return;probe={...original};last=0;$('vertical').value='0';$('vertical-out').textContent='0 m/s';refreshPaused();};
$('level').onclick=()=>{$('vertical').value='0';$('vertical-out').textContent='0 m/s';};
$('view').onchange=refreshPaused;$('look').onchange=refreshPaused;
document.querySelectorAll('[data-alt]').forEach(b=>b.onclick=()=>{if(probe){probe=setProbeAltitude(probe,Number(b.dataset.alt));refreshPaused();}});
for(const [id,n]of[['left',-1],['right',1]]){const b=$(id);b.onpointerdown=e=>{turn=n;b.setPointerCapture(e.pointerId)};b.onpointerup=b.onpointercancel=b.onlostpointercapture=()=>turn=0;}
addEventListener('keydown',e=>{if(e.target.matches('input,select,button')||e.repeat)return;
 if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown',' '].includes(e.key))e.preventDefault();
 if(e.key==='ArrowLeft')turn=-1;else if(e.key==='ArrowRight')turn=1;else if(e.key==='ArrowUp'){$('vertical').value=String(Math.min(1200,Number($('vertical').value)+100));$('vertical-out').textContent=$('vertical').value+' m/s';}else if(e.key==='ArrowDown'){$('vertical').value=String(Math.max(-1200,Number($('vertical').value)-100));$('vertical-out').textContent=$('vertical').value+' m/s';}else if(e.key===' '&&renderer)togglePause(!paused);
});
addEventListener('keyup',e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight')turn=0});
addEventListener('blur',()=>{turn=0;last=0});document.addEventListener('visibilitychange',()=>{last=0;turn=0;if(document.hidden&&renderer)togglePause(true)});
requestAnimationFrame(draw);
window.asterCoastRenderPreviewStatus=()=>({ready:!!renderer,paused,probe:probe&&{...probe},quality:$('quality').value,fps,visualOnly:true,source:'civilian Concorde exterior',numericSafety:CAMERA_LIMIT_M,renderer:renderer?.info()??null});
