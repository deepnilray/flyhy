// Independent, game-only civilian manual input adapter.
// No flight state, heading, position, route, wind or terrain ever enters this module.
// Pilot coordinates: pull/right pedal/right bank positive; power and brakes normalized.
const AX={pitch:['pull','push'],roll:['right','left'],rudder:['yawRight','yawLeft']};
const MAP={
 KeyW:'push',ArrowUp:'push',Numpad8:'push',KeyS:'pull',ArrowDown:'pull',Numpad2:'pull',
 KeyA:'left',ArrowLeft:'left',Numpad4:'left',KeyD:'right',ArrowRight:'right',Numpad6:'right',
 KeyQ:'yawLeft',Numpad0:'yawLeft',KeyE:'yawRight',NumpadEnter:'yawRight',
 ShiftLeft:'powerUp',ShiftRight:'powerUp',Equal:'powerUp',Numpad9:'powerUp',NumpadAdd:'powerUp',
 ControlLeft:'powerDown',ControlRight:'powerDown',Minus:'powerDown',Numpad3:'powerDown',NumpadSubtract:'powerDown',
 KeyF:'flaps',KeyG:'gear',BracketLeft:'trimDown',Numpad7:'trimDown',BracketRight:'trimUp',Numpad1:'trimUp',
 Space:'brake',KeyB:'brake',Comma:'leftBrake',Period:'rightBrake'
};
const BUTTON={pitchDown:'push',pitchUp:'pull',rollLeft:'left',rollRight:'right',rudderLeft:'yawLeft',rudderRight:'yawRight'};
const cue=a=>({push:'pitchDown',pull:'pitchUp',right:'rollRight',left:'rollLeft',yawLeft:'rudderLeft',yawRight:'rudderRight'})[a]??a;
const clamp=(x,lo=-1,hi=1)=>Math.max(lo,Math.min(hi,Number.isFinite(x)?x:0));
const move=(a,b,max)=>a+clamp(b-a,-max,max);
const tr=a=>a==='trimUp'||a==='trimDown';
const edge=a=>a==='gear'||a==='flaps';
const isEdit=n=>!!n?.closest?.('input,textarea,select,[contenteditable]:not([contenteditable="false"]),.stick-settings');
const activate=k=>k==='Space'||k==='Enter'||k==='NumpadEnter';
const STEP=1/60;
function shape(x,y,dead,curve){
 const n=Math.hypot(x,y);if(!Number.isFinite(n)||n<=dead)return {pitch:0,roll:0};
 const q=(clamp((n-dead)/(1-dead),0,1))**curve;
 return{pitch:y/n*q,roll:x/n*q};
}
// The controller accepts **only** an input-source frame. Physical analog
// commands retain their actual deflection; keyboard holds progressively
// deflect and release to centre rather than commanding an aircraft attitude.
export function createManualInceptors(){
 let digital={pitch:0,roll:0,rudder:0};
 return Object.freeze({
  reset(){digital={pitch:0,roll:0,rudder:0}},
  sample({held,analog={},throttle=0,throttleSet,powerNudge,trim=0,brake=0,leftBrake=0,rightBrake=0,gearToggle=false,flapsToggle=false,center=false},dt=STEP){
   if(!Number.isFinite(dt)||dt<=0||dt>.05)throw RangeError('Manual controls require simulation tick seconds');
   const axis=a=>Number(held.has(AX[a][0]))-Number(held.has(AX[a][1]));
   const out={};
   for(const a of Object.keys(AX)){
    const d=center?0:axis(a),raw=analog[a];
    // Reversals unwind towards neutral immediately rather than accumulating a
    // hidden opposite-axis offset. Analog takeover clears the keyboard deflection.
    if(center||Number.isFinite(raw)){digital[a]=0;out[a]=center?0:clamp(raw);continue;}
    const speed=d===0||Math.sign(digital[a])!==Math.sign(d)&&digital[a]!==0?4:a==='rudder'?1.8:1.35;
    digital[a]=move(digital[a],d,speed*dt);out[a]=digital[a];
   }
   const l=clamp(Math.max(brake,leftBrake),0,1),r=clamp(Math.max(brake,rightBrake),0,1);
   return {...out,throttle:clamp(throttle),...(Number.isFinite(throttleSet)?{throttleSet:clamp(throttleSet,0,1)}:Number.isFinite(powerNudge)&&powerNudge?{powerNudge:clamp(powerNudge,-.5,.5)}:{}),
    trim:clamp(trim),brake:Math.max(l,r),leftBrake:l,rightBrake:r,gearToggle:!!gearToggle,flapsToggle:!!flapsToggle};
  }
 });
}
export function createTraditionalInput(root=document,{target=window,onAction=()=>{}}={}){
 const machine=createManualInceptors(),keys=new Map(),ptr=new Map(),lostKeys=new Set(),unreadTrim=new Map(),pending={gear:0,flaps:0};
 const buttons=[...root.querySelectorAll('[data-control]')],sticks=[...root.querySelectorAll('[data-joystick]')],levers=[...root.querySelectorAll('[data-throttle]')],pedals=[...root.querySelectorAll('[data-rudder]')],cleanup=[];
 let throttleSet=null,powerNudge=0,trimTap=0,center=false,padId=null,padReady=false,padPrev={gear:false,flaps:false},padAccess=true;
 let tuning={dead:.10,curve:1};
 const shapeNow=(x,y)=>shape(x,y,tuning.dead,tuning.curve);
 const response=root.querySelector('#stick-response'),dead=root.querySelector('#stick-dead');
 const readTuning=()=>{const p=response?.value,d=Number(dead?.value);tuning={dead:[.05,.1,.15,.2].includes(d)?d:.1,curve:p==='precise'?1.7:p==='quick'?.75:1};};
 try{const p=JSON.parse(target.localStorage.getItem('aster-coast-manual-trial-stick-v1'));if(p&&response&&dead){response.value=['precise','linear','quick'].includes(p.response)?p.response:'linear';dead.value=String([.05,.1,.15,.2].includes(p.dead)?p.dead:.1);}}catch{}
 readTuning();
 const listen=(node,event,fn)=>{node?.addEventListener(event,fn);cleanup.push(()=>node?.removeEventListener(event,fn));};
 const save=()=>{readTuning();try{target.localStorage.setItem('aster-coast-manual-trial-stick-v1',JSON.stringify({response:response.value,dead:tuning.dead}))}catch{}};
 listen(response,'change',save);listen(dead,'change',save);
 const sourceSet=()=>new Set([...keys.values(),...[...ptr.values()].filter(x=>x.kind==='digital').map(x=>x.action)]);
 function redraw(){
  const held=sourceSet();
  for(const b of buttons){const action=BUTTON[b.dataset.control]??b.dataset.control;if(held.has(action))b.setAttribute('data-held','true');else b.removeAttribute('data-held')}
  for(const e of sticks){const p=[...ptr.values()].find(x=>x.kind==='stick'&&x.el===e);const r=Math.min(e.getBoundingClientRect().width,e.getBoundingClientRect().height)*.38;e.style.setProperty('--stick-x',(p?.roll??0)*r+'px');e.style.setProperty('--stick-y',(p?.pitch??0)*r+'px')}
  for(const e of pedals){const p=[...ptr.values()].find(x=>x.kind==='pedal'&&x.el===e),r=e.getBoundingClientRect().width*.4,v=p?.value??(Number(held.has('yawRight'))-Number(held.has('yawLeft')));e.style.setProperty('--rudder-x',v*r+'px');e.setAttribute('aria-valuenow',String(Math.round(v*100)));e.setAttribute('aria-valuetext',v===0?'Centered':Math.round(Math.abs(v)*100)+' percent '+(v<0?'left':'right'));if(v)e.setAttribute('data-held','true');else e.removeAttribute('data-held')}
  for(const e of levers){if([...ptr.values()].some(p=>p.kind==='lever'&&p.el===e))e.setAttribute('data-held','true');else{e.removeAttribute('data-held');e.style.removeProperty('--lever-request')}}
 }
 function actionStart(action,id){
  if(tr(action))unreadTrim.set(id,action);
  if(edge(action))pending[action]++;
  if(action==='powerUp'||action==='powerDown')powerNudge+=action==='powerUp'?.05:-.05;
  onAction(cue(action));redraw();
 }
 function actionEnd(id,deliberate){const a=unreadTrim.get(id);unreadTrim.delete(id);if(deliberate&&a)trimTap+=a==='trimUp'?1:-1;redraw();}
 function disarmPad(){padId=null;padReady=false;padPrev={gear:false,flaps:false}}
 function reset(){
  for(const code of keys.keys())lostKeys.add(code);
  keys.clear();const captures=[...ptr.entries()];ptr.clear();unreadTrim.clear();pending.gear=pending.flaps=0;trimTap=powerNudge=0;throttleSet=null;center=false;machine.reset();disarmPad();redraw();
  for(const [id,p] of captures)try{if(p.el.hasPointerCapture?.(id))p.el.releasePointerCapture(id)}catch{}
 }
 function keyDown(e){
  if(e.altKey||e.metaKey||isEdit(e.target)||e.defaultPrevented)return;
  const focused=e.target?.closest?.('button[data-control]');
  if(activate(e.code)&&e.target?.closest?.('button')&&!focused)return;
  if(focused?.disabled)return;
  if(e.code==='Numpad5'){if(!e.repeat){center=true;machine.reset()}e.preventDefault();return;}
  const action=activate(e.code)&&focused?(BUTTON[focused.dataset.control]??focused.dataset.control):MAP[e.code];
  if(!action)return;e.preventDefault();
  if(e.repeat||keys.has(e.code))return;
  lostKeys.delete(e.code);keys.set(e.code,action);actionStart(action,'k:'+e.code);
 }
 function keyUp(e){
  lostKeys.delete(e.code);if(!keys.delete(e.code))return;
  if(!isEdit(e.target))e.preventDefault();actionEnd('k:'+e.code,true);
 }
 listen(target,'keydown',keyDown);listen(target,'keyup',keyUp);listen(target,'blur',reset);listen(target,'gamepaddisconnected',disarmPad);listen(target,'gamepadconnected',disarmPad);
 const add=(el,e,p)=>{if(e.button!==0||ptr.has(e.pointerId))return false;e.preventDefault();ptr.set(e.pointerId,{el,...p});try{el.setPointerCapture(e.pointerId)}catch{}return true};
 function finish(e){const p=ptr.get(e.pointerId);if(!p)return;ptr.delete(e.pointerId);if(p.kind==='lever'&&e.type==='pointercancel')throttleSet=null;actionEnd('p:'+e.pointerId,e.type==='pointerup');}
 for(const e of buttons){
  const a=BUTTON[e.dataset.control]??e.dataset.control;
  listen(e,'pointerdown',p=>{if(!e.disabled&&add(e,p,{kind:'digital',action:a}))actionStart(a,'p:'+p.pointerId)});
  listen(e,'click',p=>{if(!e.disabled&&p.detail===0&&edge(a))pending[a]++});
 }
 const activeKind=k=>[...ptr.values()].some(p=>p.kind===k);
 const stickAt=(e,p)=>{const b=e.getBoundingClientRect(),r=Math.max(1,Math.min(b.width,b.height)*.38);return shapeNow((p.clientX-b.left-b.width/2)/r,(p.clientY-b.top-b.height/2)/r)};
 const pedalAt=(e,p)=>{const b=e.getBoundingClientRect();return shape((p.clientX-b.left-b.width/2)/Math.max(1,b.width*.4),0,.06,1).roll};
 const throttleAt=(e,p)=>clamp((e.getBoundingClientRect().bottom-p.clientY)/Math.max(1,e.getBoundingClientRect().height),0,1);
 const targetThrottle=(e,v)=>{throttleSet=clamp(v,0,1);powerNudge=0;e.style.setProperty('--lever-request',String(throttleSet));};
 for(const el of sticks){
  listen(el,'pointerdown',e=>{if(!activeKind('stick')&&add(el,e,{kind:'stick',...stickAt(el,e)})){onAction('stick');redraw()}});
  listen(el,'pointermove',e=>{const p=ptr.get(e.pointerId);if(p?.kind==='stick'){e.preventDefault();Object.assign(p,stickAt(el,e));redraw()}});
 }
 for(const el of pedals){
  listen(el,'pointerdown',e=>{if(!activeKind('pedal')&&add(el,e,{kind:'pedal',value:pedalAt(el,e)})){onAction(cue(pedalAt(el,e)<0?'yawLeft':'yawRight'));redraw()}});
  listen(el,'pointermove',e=>{const p=ptr.get(e.pointerId);if(p?.kind==='pedal'){e.preventDefault();p.value=pedalAt(el,e);redraw()}});
  listen(el,'keydown',e=>{if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(e.key)){
   e.preventDefault();e.stopPropagation();if(e.repeat||keys.has(e.code))return;lostKeys.delete(e.code);
   const a=['ArrowLeft','ArrowDown','Home'].includes(e.key)?'yawLeft':'yawRight';keys.set(e.code,a);actionStart(a,'k:'+e.code);
  }});
 }
 for(const el of levers){
  listen(el,'pointerdown',e=>{if(!activeKind('lever')&&add(el,e,{kind:'lever'})){targetThrottle(el,throttleAt(el,e));onAction(throttleSet>Number(el.getAttribute('aria-valuenow')||0)/100?'powerUp':'powerDown');redraw()}});
  listen(el,'pointermove',e=>{const p=ptr.get(e.pointerId);if(p?.kind==='lever'){e.preventDefault();targetThrottle(el,throttleAt(el,e))}});
  listen(el,'keydown',e=>{const delta={ArrowUp:.05,ArrowRight:.05,ArrowDown:-.05,ArrowLeft:-.05,PageUp:.1,PageDown:-.1}[e.key];if(delta===undefined&&!['Home','End'].includes(e.key))return;e.preventDefault();e.stopPropagation();
   const now=throttleSet??Number(el.getAttribute('aria-valuenow')||0)/100;targetThrottle(el,e.key==='Home'?0:e.key==='End'?1:now+delta);onAction(delta<0||e.key==='Home'?'powerDown':'powerUp');
  });
 }
 for(const el of [...buttons,...sticks,...pedals,...levers])for(const ev of ['pointerup','pointercancel','lostpointercapture'])listen(el,ev,finish);
 for(const ev of ['pointerup','pointercancel'])listen(target,ev,finish);
 const val=(pad,i)=>clamp(pad?.buttons?.[i]?.value??Number(!!pad?.buttons?.[i]?.pressed),0,1);
 function samplePad(){
  let p=null;try{if(padAccess)p=Array.from(target.navigator?.getGamepads?.()??[]).find(x=>x?.connected&&x.mapping==='standard')??null}catch{padAccess=false}
  if(!p){disarmPad();return null;}
  const id=p.index+'|'+p.id;if(id!==padId){disarmPad();padId=id;}
  if(!padReady){const a=shapeNow(p.axes?.[0],p.axes?.[1]);if(a.roll||a.pitch||[0,1,2,4,5,6,7,12,13].some(i=>val(p,i)>.03))return null;padReady=true}
  return p;
 }
 return Object.freeze({
  read(){
   const held=sourceSet(),p=samplePad(),stick=[...ptr.values()].find(v=>v.kind==='stick'),pedal=[...ptr.values()].find(v=>v.kind==='pedal'),pad= p?shapeNow(p.axes?.[0],p.axes?.[1]):null;
   const a=stick??(pad&&(pad.roll||pad.pitch)?pad:null),y=val(p,5)-val(p,4);
   const analog={...(a?{pitch:a.pitch,roll:a.roll}:{}),...(pedal?{rudder:pedal.value}:y?{rudder:y}:{})};
   const gear=val(p,1)>.5,flap=val(p,2)>.5,gearToggle=pending.gear>0||gear&&!padPrev.gear,flapsToggle=pending.flaps>0||flap&&!padPrev.flaps;
   if(pending.gear>0)pending.gear--;if(pending.flaps>0)pending.flaps--;padPrev={gear,flaps:flap};
   const trigger=i=>Math.max(0,(val(p,i)-.03)/.97),power=Number(held.has('powerUp'))-Number(held.has('powerDown'))+(activeKind('lever')?0:trigger(7)-trigger(6));
   const trim=Number(held.has('trimUp'))-Number(held.has('trimDown'))+trimTap+Number(val(p,12)>.5)-Number(val(p,13)>.5);
   const brake=Number(held.has('brake')||val(p,0)>.5),leftBrake=Number(held.has('leftBrake')),rightBrake=Number(held.has('rightBrake'));
   const result=machine.sample({held,analog,throttle:power,throttleSet,powerNudge,trim,brake,leftBrake,rightBrake,gearToggle,flapsToggle,center});
   trimTap=powerNudge=0;unreadTrim.clear();throttleSet=null;center=false;if(!activeKind('lever'))for(const el of levers)el.style.removeProperty('--lever-request');return result;
  },
  releaseAll:reset,dispose(){reset();cleanup.forEach(fn=>fn())}
 });
}
