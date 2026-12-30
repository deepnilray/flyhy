// Every physical key and pointer is an independent source. Edge commands are
// buffered once per deliberate press, then consumed at simulator ticks.
const KEY={
 ArrowUp:'pitchDown',ArrowDown:'pitchUp',ArrowLeft:'rollLeft',ArrowRight:'rollRight',
 KeyW:'pitchDown',KeyS:'pitchUp',KeyA:'rollLeft',KeyD:'rollRight',
 KeyQ:'rudderLeft',KeyE:'rudderRight',
 Equal:'powerUp',NumpadAdd:'powerUp',ShiftLeft:'powerUp',ShiftRight:'powerUp',KeyX:'powerUp',
 Minus:'powerDown',NumpadSubtract:'powerDown',ControlLeft:'powerDown',ControlRight:'powerDown',KeyZ:'powerDown',
 Space:'brake',KeyB:'brake',KeyG:'gear',KeyF:'flaps',BracketRight:'trimUp',BracketLeft:'trimDown'
};
const EDGES=new Set(['gear','flaps']);
const TRIM=new Set(['trimUp','trimDown']);
const editable=node=>!!node?.closest?.('input,select,textarea,[contenteditable]:not([contenteditable="false"])');
const controlFor=node=>node?.closest?.('button[data-control]');
const activator=code=>code==='Space'||code==='Enter'||code==='NumpadEnter';
// The default response exactly matches the original 10% radial touch stick.
const curves={precise:1.7,linear:1,quick:.75};
const defaults={response:'linear',dead:.10};
const PREF='aster-coast-stick-v1';
function valid(p){
 const dead=Number(p?.dead);
 return {response:Object.hasOwn(curves,p?.response)?p.response:defaults.response,
  dead:[.05,.10,.15,.20].includes(dead)?dead:defaults.dead};
}
// Optional MSFS-style, individually configurable analog axis response.
const axisDefault=Object.freeze({response:'linear',dead:.10});
const axisDead=[.03,.05,.06,.10,.15,.20,.25];
function axisSetting(p,base=axisDefault){return {response:Object.hasOwn(curves,p?.response)?p.response:base.response,dead:axisDead.includes(Number(p?.dead))?Number(p.dead):base.dead}}
export function axisSettings(p={}){return {independent:p.independent===true,gamepadRudder:p.gamepadRudder==='right-stick'?'right-stick':'bumpers',pitch:axisSetting(p.pitch),roll:axisSetting(p.roll),rudder:axisSetting(p.rudder,{response:'linear',dead:.06})}}
export function centerAxis(raw,center=0){
 if(!Number.isFinite(raw)||!Number.isFinite(center)||Math.abs(center)>.35)return 0;
 const v=Math.max(-1,Math.min(1,raw));return Math.max(-1,Math.min(1,(v-center)/(v>=center?1-center:1+center)));
}
export function shapeDirectionalAxis(raw,p=axisDefault,center=0){
 const v=centerAxis(raw,center),t=axisSetting(p),m=Math.max(0,(Math.abs(v)-t.dead)/(1-t.dead));
 return m?Math.sign(v)*m**curves[t.response]:0;
}
export function shapeIndependentStick(dx,dy,p,center=[0,0]){
 let roll=shapeDirectionalAxis(dx,p.roll,center[0]),pitch=shapeDirectionalAxis(dy,p.pitch,center[1]);
 const mag=Math.hypot(roll,pitch);if(mag>1){roll/=mag;pitch/=mag}return {roll,pitch};
}
export function shapeStick(dx,dy,p=defaults){
 if(!Number.isFinite(dx)||!Number.isFinite(dy))return {roll:0,pitch:0};
 const len=Math.hypot(dx,dy);if(len<=p.dead)return {roll:0,pitch:0};
 const m=Math.min(1,(len-p.dead)/(1-p.dead))**curves[p.response];
 return {roll:dx/len*m,pitch:dy/len*m};
}
// Traditional manual simulation input: no attitude, position, route or aircraft
// state enters this adapter. The digital stick moves at a fixed speed per
// simulation second; release and opposing keys spring back at a bounded rate.
// An overridden analogue source must pass through its own centre before
// regaining authority. Separate axes allow rudder and throttle concurrently.
export function createManualAxis(rate,returnRate=4){
 let value=0,touchBlocked=false,padBlocked=false;
 const unit=x=>Math.max(-1,Math.min(1,Number.isFinite(x)?x:0));
 return Object.freeze({
  reset(){value=0;touchBlocked=padBlocked=false},
  read({digital=0,digitalActive=false,touch=0,touchActive=false,pad=0,dt=1/60}={}){
   digital=unit(digital);touch=unit(touch);pad=unit(pad);
   if(!touchActive||touch===0)touchBlocked=false;
   if(pad===0)padBlocked=false;
   if(digitalActive){
    if(touchActive&&touch!==0)touchBlocked=true;
    if(pad!==0)padBlocked=true;
    // A reversal first unwinds the actual stick, then travels the other way.
    const reverting=!digital||value*digital<0;
    const step=(reverting?returnRate:rate)*Math.max(0,Math.min(.25,Number.isFinite(dt)?dt:0));
    value+=Math.sign(digital-value)*Math.min(Math.abs(digital-value),step);
    return value;
   }
   if(value!==0){
    if(touchActive&&touch!==0)touchBlocked=true;
    if(pad!==0)padBlocked=true;
    const step=returnRate*Math.max(0,Math.min(.25,Number.isFinite(dt)?dt:0));
    value-=Math.sign(value)*Math.min(Math.abs(value),step);return value;
   }
   if(touchActive&&!touchBlocked){if(pad!==0)padBlocked=true;return touch}
   if(touchActive){if(pad!==0)padBlocked=true;return 0}
   return padBlocked?0:pad;
  }
 });
}

export function createInput(root=document,{target=window,onAction=()=>{},profile='instant'}={}){
 const keys=new Map(),pointers=new Map(),sticks=new Map(),throttlePointers=new Map(),rudderPointers=new Map(),rudderKeys=new Map(),edges=[],powerEdges=[],absolutePower=[],disposers=[],unreadTrim=new Map();
 let throttleTarget=null,trimTap=0,settings=defaults,padAPI=true;
 let padIdentity=null,padArmed=false,padEdges={gear:false,flaps:false};
 let traditional=profile==='traditional',axisConfig=axisSettings(),padCalibration=null,padSelection=null,calibrationEpoch=0;const flightAxes={pitch:createManualAxis(1.35),roll:createManualAxis(1.35),rudder:createManualAxis(1.8),power:createManualAxis(60,60)};
 const axisActions=new Set(['pitchUp','pitchDown','rollLeft','rollRight','rudderLeft','rudderRight']),unreadAxis=new Map(),axisTaps=new Set();
 const markAxis=(id,action)=>{if(traditional&&axisActions.has(action))unreadAxis.set(id,action)};
 const finishAxis=(id,deliberate)=>{const a=unreadAxis.get(id);unreadAxis.delete(id);if(deliberate&&a)axisTaps.add(a)};
 // A complete trim press/release between fixed physics ticks still contributes
 // one existing-rate tick; a held source already sampled must never add a nudge.
 const markTrim=(id,action)=>{if(TRIM.has(action))unreadTrim.set(id,action)};
 const finishTrim=(id,deliberate)=>{const a=unreadTrim.get(id);unreadTrim.delete(id);if(deliberate&&a)trimTap+=a==='trimUp'?1:-1};
 try{settings=valid(JSON.parse(target.localStorage.getItem(PREF)))}catch{}
 const response=root.querySelector?.('#stick-response'),dead=root.querySelector?.('#stick-dead');
 if(response&&dead){response.value=settings.response;dead.value=String(settings.dead);}
 // Standard mapping only. Device-specific axes are never guessed. Browsers can
 // deny gamepad access in an iframe; such pages keep normal touch/keyboard input.
 function rawPads(){if(!padAPI)return null;try{return target.navigator?.getGamepads?.()??null}catch{padAPI=false;return null}}
 const usablePad=pad=>pad?.connected&&pad.mapping==='standard';
 function readPads(){const list=rawPads(),pads=[];for(let j=0;list&&j<list.length;j++)if(usablePad(list[j]))pads.push(list[j]);return pads}
 function readPad(){const list=rawPads();for(let j=0;list&&j<list.length;j++){const pad=list[j];if(usablePad(pad)&&(padSelection===null||identity(pad)===padSelection))return pad}return null}
 const button=(pad,i)=>{const b=pad?.buttons?.[i];return Number.isFinite(b?.value)?Math.min(1,Math.max(0,b.value)):b?.pressed?1:0};
 const identity=pad=>String(pad?.index??0)+'|'+String(pad?.id??'');
 const offsets=pad=>padCalibration?.id===identity(pad)?padCalibration.center:[0,0,0];
 const pilotStick=(x,y,pad=null)=>{
  if(!Number.isFinite(x)||!Number.isFinite(y))return {roll:0,pitch:0};
  const center=pad?offsets(pad):[0,0,0];
  if(axisConfig.independent)return shapeIndependentStick(x,y,axisConfig,center);
  return pad?shapeStick(centerAxis(x,center[0]),centerAxis(y,center[1]),settings):shapeStick(x,y,settings);
 };
 const padRudder=pad=>{
  if(!pad)return 0;
  if(axisConfig.gamepadRudder==='right-stick')return shapeDirectionalAxis(pad.axes?.[2],axisConfig.rudder,offsets(pad)[2]);
  const v=button(pad,5)-button(pad,4);return axisConfig.independent?shapeDirectionalAxis(v,axisConfig.rudder):v;
 };
 // A paused, blurred, replaced or disconnected controller must pass through
 // neutral before it can issue a new flight command. Never replay held inputs.
 function resetPad(){padIdentity=null;padArmed=false;padEdges={gear:false,flaps:false}}
 function armedPad(){
  const pad=readPad();if(!pad){resetPad();return null;}
  const id=identity(pad);
  if(id!==padIdentity){resetPad();padIdentity=id;}
  if(!padArmed){
   const a=pilotStick(pad.axes?.[0],pad.axes?.[1],pad);
   const neutral=!a.roll&&!a.pitch&&padRudder(pad)===0&&[4,5,6,7].every(i=>button(pad,i)<=.03)&&[0,1,2,12,13].every(i=>button(pad,i)<=.5);
   if(!neutral)return null;
   padArmed=true;
  }
  return pad;
 }
 const controls=[...root.querySelectorAll?.('[data-control]')||[]];
 const levers=[...root.querySelectorAll?.('[data-throttle]')||[]],joysticks=[...root.querySelectorAll?.('[data-joystick]')||[]],rudders=[...root.querySelectorAll?.('[data-rudder]')||[]];
 const heldKeys=new Set(),heldActions=new Set();
 const active=k=>heldActions.has(k);
 const axis=(positive,negative)=>Number(active(positive))-Number(active(negative));
 const sync=()=>{
  heldKeys.clear();heldActions.clear();for(const action of keys.values()){heldKeys.add(action);heldActions.add(action)}for(const pointer of pointers.values())heldActions.add(pointer.action);
  for(const el of controls){if(active(el.dataset.control)){if(el.getAttribute('data-held')!=='true')el.setAttribute('data-held','true')}else if(el.hasAttribute('data-held'))el.removeAttribute('data-held')}
 };
 // A pointer-down command can still be withdrawn by an OS cancellation before
 // the fixed physics tick sees it. Once consumed, never undo an actual action.
 const enqueue=action=>{
  const record={action};
  if(EDGES.has(action)){edges.push(record);return record}
  if(action==='powerUp'||action==='powerDown'){record.value=action==='powerUp'?.05:-.05;powerEdges.push(record);return record}
  return null;
 };
 const cancelAbsolute=owner=>{const i=absolutePower.findIndex(r=>r.owner===owner);if(i>=0)absolutePower.splice(i,1);throttleTarget=absolutePower.at(-1)?.value??null;};
 const cancelPending=record=>{if(!record)return;const queue=Number.isFinite(record.value)?powerEdges:edges,index=queue.indexOf(record);if(index>=0)queue.splice(index,1)};
 const clampRudder=x=>Math.max(-1,Math.min(1,x));
 const rudderValue=()=>{let sum=0;for(const p of rudderKeys.values())sum+=p.value;return clampRudder((rudderPointers.values().next().value?.value||0)+sum)};
 const syncRudder=()=>{const value=rudderValue();for(const el of rudders){const radius=el.getBoundingClientRect().width*.40;el.style.setProperty('--rudder-x',value*radius+'px');el.setAttribute('aria-valuenow',String(Math.round(value*100)));el.setAttribute('aria-valuetext',Math.abs(value)<.01?'Centered':Math.round(Math.abs(value)*100)+' percent '+(value<0?'left':'right'));if(Math.abs(value)>.01)el.setAttribute('data-held','true');else el.removeAttribute('data-held')}};
 const releaseAll=()=>{
  calibrationEpoch++;resetPad();for(const axis of Object.values(flightAxes))axis.reset();unreadAxis.clear();axisTaps.clear();
  const captures=[...pointers.entries(),...sticks.entries(),...throttlePointers.entries(),...rudderPointers.entries()];keys.clear();rudderKeys.clear();rudderPointers.clear();syncRudder();pointers.clear();sticks.clear();throttlePointers.clear();edges.length=0;unreadTrim.clear();trimTap=0;throttleTarget=null;absolutePower.length=0;powerEdges.length=0;sync();for(const lever of levers){lever.removeAttribute('data-held');lever.style.removeProperty('--lever-request')}for(const el of joysticks){el.style.setProperty("--stick-x","0px");el.style.setProperty("--stick-y","0px")}
  for(const [id,p] of captures)try{if(p.el.hasPointerCapture?.(id))p.el.releasePointerCapture(id)}catch{}
 };
 const on=(node,type,fn)=>{node.addEventListener(type,fn);disposers.push(()=>node.removeEventListener(type,fn))};
 if(response&&dead){
  const save=()=>{settings=valid({response:response.value,dead:dead.value});try{target.localStorage.setItem(PREF,JSON.stringify(settings))}catch{}};
  on(response,'change',save);on(dead,'change',save);
 }
 const down=e=>{
  // Local slider arrow/Home/End handlers prevent propagation themselves.
  // Other flight keys must keep working while a single slider has focus.
  if(editable(e.target)||e.target?.closest?.('.stick-settings')||e.altKey||e.metaKey)return;
  const focused=controlFor(e.target);
  // Keyboard activation on native non-flight buttons remains native. On a
  // flight button it becomes one independent held action (or one edge).
  if(activator(e.code)&&e.target?.closest?.('button')&&!focused)return;
  if(focused?.disabled)return;
  const action=activator(e.code)&&focused?focused.dataset.control:KEY[e.code];
  if(!action)return;
  e.preventDefault();
  if(keys.has(e.code)||e.repeat)return;
  keys.set(e.code,action);markTrim('k:'+e.code,action);markAxis('k:'+e.code,action);enqueue(action);sync();onAction(action);
 };
 const up=e=>{
  // Release is keyed by the original physical source, never by current focus
  // or by today's mapping. Focus may have moved to a select since keydown.
  if(rudderKeys.delete(e.code)){syncRudder();if(!editable(e.target))e.preventDefault();return;}
  if(!keys.has(e.code))return;
  keys.delete(e.code);finishTrim('k:'+e.code,true);finishAxis('k:'+e.code,true);if(!editable(e.target))e.preventDefault();sync();
 };
 on(target,'keydown',down);on(target,'keyup',up);on(target,'blur',releaseAll);
 on(target,'gamepaddisconnected',resetPad);on(target,'gamepadconnected',resetPad);
 for(const el of controls){
  const action=el.dataset.control;
  on(el,'pointerdown',e=>{
   if(el.disabled||e.button!==0||pointers.has(e.pointerId))return;
   e.preventDefault();pointers.set(e.pointerId,{action,el,pending:enqueue(action)});markTrim('p:'+e.pointerId,action);markAxis('p:'+e.pointerId,action);sync();onAction(action);
   try{el.setPointerCapture?.(e.pointerId)}catch{}
  });
  const end=e=>{const source=pointers.get(e.pointerId);if(!source)return;pointers.delete(e.pointerId);const deliberate=e.type==='pointerup';if(!deliberate)cancelPending(source.pending);finishTrim('p:'+e.pointerId,deliberate);finishAxis('p:'+e.pointerId,deliberate);sync()};
  on(el,'pointerup',end);on(el,'pointercancel',end);on(el,'lostpointercapture',end);
  // Voice/screen-reader click (detail 0) can operate discrete controls. A
  // genuine pointer already emitted the edge; normal click detail > 0 is ignored.
  on(el,'click',e=>{if(!el.disabled&&e.detail===0&&EDGES.has(action))enqueue(action)});
 }
 // A single main analog stick is independent of other pointer actions.
 for(const el of joysticks){
  const axes=e=>{
   const b=el.getBoundingClientRect(),radius=Math.min(b.width,b.height)*.38,dx=(e.clientX-b.left-b.width/2)/radius,dy=(e.clientY-b.top-b.height/2)/radius;
   const {roll:x,pitch:y}=pilotStick(dx,dy);
   el.style.setProperty('--stick-x',x*radius+'px');el.style.setProperty('--stick-y',y*radius+'px');return{roll:x,pitch:y};
  };
  on(el,'pointerdown',e=>{if(e.button!==0||sticks.size||pointers.has(e.pointerId))return;e.preventDefault();sticks.set(e.pointerId,{el,...axes(e)});onAction('stick');try{el.setPointerCapture?.(e.pointerId)}catch{}});
  on(el,'pointermove',e=>{if(!sticks.has(e.pointerId))return;e.preventDefault();sticks.set(e.pointerId,{el,...axes(e)})});
  const end=e=>{if(!sticks.delete(e.pointerId))return;el.style.setProperty('--stick-x','0px');el.style.setProperty('--stick-y','0px')};
  on(el,'pointerup',end);on(el,'pointercancel',end);on(el,'lostpointercapture',end);
 }
 // Absolute throttle lever is independent of the main joystick and +/-.
 // Queue latest target even if the touch begins and ends before a physics tick.
 for(const el of levers){
  const clamp=v=>Math.max(0,Math.min(1,v));
  const set=(v,owner=null)=>{cancelAbsolute(owner);throttleTarget=clamp(v);absolutePower.push({owner,value:throttleTarget});el.style.setProperty('--lever-request',String(throttleTarget));};
  const value=e=>{const b=el.getBoundingClientRect();return (b.bottom-e.clientY)/Math.max(1,b.height)};
  on(el,'pointerdown',e=>{
   if(e.button!==0||throttlePointers.size)return;e.preventDefault();
   const owner={el};throttlePointers.set(e.pointerId,owner);set(value(e),owner);el.setAttribute('data-held','true');
   onAction(throttleTarget>Number(el.getAttribute('aria-valuenow')||0)/100?'powerUp':'powerDown');
   try{el.setPointerCapture?.(e.pointerId)}catch{}
  });
  on(el,'pointermove',e=>{if(!throttlePointers.has(e.pointerId))return;e.preventDefault();set(value(e),throttlePointers.get(e.pointerId))});
  const end=e=>{const owner=throttlePointers.get(e.pointerId);if(!owner)return;throttlePointers.delete(e.pointerId);el.removeAttribute('data-held');el.style.removeProperty('--lever-request');if(e.type!=='pointerup')cancelAbsolute(owner)};
  on(el,'pointerup',end);on(el,'pointercancel',end);on(el,'lostpointercapture',end);
  on(el,'keydown',e=>{
   const delta={ArrowUp:.05,ArrowRight:.05,ArrowDown:-.05,ArrowLeft:-.05,PageUp:.1,PageDown:-.1}[e.key];
   if(delta===undefined&&e.key!=='Home'&&e.key!=='End')return;e.preventDefault();e.stopPropagation();
   const now=throttleTarget??Number(el.getAttribute('aria-valuenow')||0)/100;
   set(e.key==='Home'?0:e.key==='End'?1:now+delta);onAction(delta<0||e.key==='Home'?'powerDown':'powerUp');
  });
 }
 // Spring-centred horizontal rudder, independent of throttle and main stick.
 for(const el of rudders){
  const value=e=>{const b=el.getBoundingClientRect();const x=clampRudder((e.clientX-b.left-b.width/2)/Math.max(1,b.width*.40));return axisConfig.independent?shapeDirectionalAxis(x,axisConfig.rudder):Math.abs(x)<=.06?0:Math.sign(x)*(Math.abs(x)-.06)/.94;};
  on(el,'pointerdown',e=>{if(e.button!==0||rudderPointers.size)return;e.preventDefault();const x=value(e);rudderPointers.set(e.pointerId,{el,value:x});syncRudder();onAction(x<0?'rudderLeft':'rudderRight');try{el.setPointerCapture?.(e.pointerId)}catch{}});
  on(el,'pointermove',e=>{if(!rudderPointers.has(e.pointerId))return;e.preventDefault();rudderPointers.set(e.pointerId,{el,value:value(e)});syncRudder()});
  const finish=e=>{if(rudderPointers.delete(e.pointerId))syncRudder()};
  on(el,'pointerup',finish);on(el,'pointercancel',finish);on(el,'lostpointercapture',finish);
  on(el,'keydown',e=>{const x={ArrowLeft:-1,ArrowDown:-1,Home:-1,ArrowRight:1,ArrowUp:1,End:1}[e.key];if(x===undefined)return;e.preventDefault();e.stopPropagation();if(rudderKeys.has(e.code))return;rudderKeys.set(e.code,{el,value:x});syncRudder();onAction(x<0?'rudderLeft':'rudderRight')});
 }
 // Capture can fail (detached element, OS interruption); a bubbling event on
 // another target must still release the original pointer source.
 const end=e=>{if(rudderPointers.delete(e.pointerId))syncRudder();const buttonSource=pointers.get(e.pointerId);if(buttonSource){pointers.delete(e.pointerId);const deliberate=e.type==='pointerup';if(!deliberate)cancelPending(buttonSource.pending);finishTrim('p:'+e.pointerId,deliberate);finishAxis('p:'+e.pointerId,deliberate);sync();}const lever=throttlePointers.get(e.pointerId);if(lever){throttlePointers.delete(e.pointerId);lever.el.removeAttribute('data-held');lever.el.style.removeProperty('--lever-request');if(e.type!=='pointerup')cancelAbsolute(lever)}const stick=sticks.get(e.pointerId);if(stick){sticks.delete(e.pointerId);stick.el.style.setProperty("--stick-x","0px");stick.el.style.setProperty("--stick-y","0px")}};
 on(target,'pointerup',end);on(target,'pointercancel',end);
 return Object.freeze({
  read(dt=1/60){
   // Consume at most one edge of each type per physics step. Further deliberate
   // presses remain buffered, preserving existing boolean command adapter.
   const gearIndex=edges.findIndex(e=>e.action==='gear'),flapsIndex=edges.findIndex(e=>e.action==='flaps');
   if(gearIndex>=0&&flapsIndex>=0){edges.splice(Math.max(gearIndex,flapsIndex),1);edges.splice(Math.min(gearIndex,flapsIndex),1)}else if(gearIndex>=0)edges.splice(gearIndex,1);else if(flapsIndex>=0)edges.splice(flapsIndex,1);
   const stick=sticks.values().next().value,clamp=x=>Math.max(-1,Math.min(1,x));
   const pad=armedPad(),gearPressed=button(pad,1)>.5,flapsPressed=button(pad,2)>.5,padGear=gearPressed&&!padEdges.gear,padFlaps=flapsPressed&&!padEdges.flaps;
   padEdges={gear:gearPressed,flaps:flapsPressed};
   if(padGear)onAction('gear');if(padFlaps)onAction('flaps');
   const padStick=pad?pilotStick(pad.axes?.[0],pad.axes?.[1],pad):null;
   const analog=stick??padStick;
   const trigger=i=>{const v=button(pad,i);return v>.03?(v-.03)/.97:0};
   const targetValue=throttleTarget,nudge=Math.max(-.5,Math.min(.5,powerEdges.reduce((sum,e)=>sum+e.value,0)));throttleTarget=null;absolutePower.length=0;powerEdges.length=0;if(!throttlePointers.size)for(const lever of levers)if(lever.style.getPropertyValue('--lever-request'))lever.style.removeProperty('--lever-request');
   // Preserve more than one deliberate short tap between physics ticks.
   const trimHeld=clamp(axis('trimUp','trimDown')+Number(button(pad,12)>.5)-Number(button(pad,13)>.5));
   const trimPulse=trimHeld===0?Math.sign(trimTap):0;trimTap-=trimPulse;
   const trim=trimHeld||trimPulse;unreadTrim.clear();
   let pitch=clamp(axis('pitchUp','pitchDown')+(analog?.pitch||0)),roll=clamp(axis('rollRight','rollLeft')+(analog?.roll||0)),
       rudder=clamp(axis('rudderRight','rudderLeft')+padRudder(pad)+rudderValue()),
       throttle=clamp(Number(heldKeys.has('powerUp'))-Number(heldKeys.has('powerDown'))+(targetValue===null&&!throttlePointers.size?trigger(7)-trigger(6):0));
   let effectiveNudge=nudge;
   if(traditional){
    const isHeld=a=>active(a)||axisTaps.has(a);
    const channel=(name,up,down,touch,touchActive,padValue,local=0,localActive=false)=>{
     const positive=isHeld(up),negative=isHeld(down);
     const digital=clamp(Number(positive)-Number(negative)+local);
     return flightAxes[name].read({digital,digitalActive:positive||negative||localActive,touch,touchActive,pad:padValue,dt});
    };
    pitch=channel('pitch','pitchUp','pitchDown',stick?.pitch,!!stick,padStick?.pitch);
    roll=channel('roll','rollRight','rollLeft',stick?.roll,!!stick,padStick?.roll);
    const pedal=rudderPointers.values().next().value;let local=0;for(const k of rudderKeys.values())local+=k.value;
    rudder=channel('rudder','rudderRight','rudderLeft',pedal?.value,!!pedal,padRudder(pad),local,!!rudderKeys.size);
    // An absolute lever owns power until released. A crossing of the
    // keyboard and trigger directions is never summed into a surprise.
    const keyPower=Number(heldKeys.has('powerUp'))-Number(heldKeys.has('powerDown'));
    const powerTouch=targetValue!==null||!!throttlePointers.size;
    throttle=flightAxes.power.read({digital:keyPower,digitalActive:!powerTouch&&(heldKeys.has('powerUp')||heldKeys.has('powerDown')),touch:0,touchActive:powerTouch,pad:trigger(7)-trigger(6),dt});
    if(powerTouch)effectiveNudge=0;
    unreadAxis.clear();axisTaps.clear();
   }
   return {...(targetValue!==null?{throttleSet:targetValue}:effectiveNudge?{powerNudge:effectiveNudge}:{}),pitch,roll,rudder,throttle,
    trim,brake:active('brake')||button(pad,0)>.5,gearToggle:gearIndex>=0||padGear,flapsToggle:flapsIndex>=0||padFlaps};
  },
  listGamepads(){return {selected:padSelection,devices:readPads().map(p=>({key:identity(p),name:p.id||'Standard gamepad'}))}},
  selectGamepad(key){
   if(key!==null&&!readPads().some(p=>identity(p)===key))return false;
   releaseAll();padCalibration=null;padSelection=key;return true;
  },
  getAxisTuning(){return JSON.parse(JSON.stringify(axisConfig))},
  setAxisTuning(next){releaseAll();axisConfig=axisSettings(next)},
  async calibrateGamepad(){
   const first=readPad();if(!first)return {ok:false,message:'No standard-mapped gamepad'};
   const id=identity(first),epoch=++calibrationEpoch,samples=[];
   if(axisConfig.gamepadRudder==='right-stick'&&!Number.isFinite(first.axes?.[2]))return {ok:false,message:'Right stick unavailable. Choose bumpers.'};
   for(let i=0;i<7;i++){
    if(i)await new Promise(resolve=>setTimeout(resolve,50));
    const pad=readPad();if(epoch!==calibrationEpoch||!pad||identity(pad)!==id)return {ok:false,message:'Calibration interrupted'};
    const c=[pad.axes?.[0],pad.axes?.[1],axisConfig.gamepadRudder==='right-stick'?pad.axes?.[2]:0];
    if(c.some(x=>!Number.isFinite(x)||Math.abs(x)>.35))return {ok:false,message:'Release sticks to their resting position first'};
    if([4,5,6,7].some(i=>button(pad,i)>.03))return {ok:false,message:'Release triggers and bumpers first'};
    samples.push(c);
    if(c.some((_,k)=>Math.max(...samples.map(x=>x[k]))-Math.min(...samples.map(x=>x[k]))>.04))return {ok:false,message:'Keep the sticks still while centering'};
   }
   padCalibration={id,center:[0,1,2].map(k=>samples.reduce((a,x)=>a+x[k],0)/samples.length)};releaseAll();return {ok:true,message:'Neutral recorded from seven stable samples'};
  },
  clearCalibration(){padCalibration=null;releaseAll()},
  monitor(){
   const pad=readPad();if(!pad)return {connected:false};
   const a=pilotStick(pad.axes?.[0],pad.axes?.[1],pad);
   return {connected:true,id:pad.id,raw:[pad.axes?.[1]??0,pad.axes?.[0]??0,axisConfig.gamepadRudder==='right-stick'?pad.axes?.[2]??0:button(pad,5)-button(pad,4)],output:[a.pitch,a.roll,padRudder(pad)],calibrated:padCalibration?.id===identity(pad),rightStickAvailable:Number.isFinite(pad.axes?.[2])};
  },
  setProfile(next){if(!['traditional','instant'].includes(next))throw Error('Invalid control response');releaseAll();traditional=next==='traditional'},
  releaseAll,dispose(){releaseAll();disposers.forEach(fn=>fn())}
 });
}
