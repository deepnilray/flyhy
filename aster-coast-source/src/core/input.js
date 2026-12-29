// Every physical key and pointer is an independent source. Edge commands are
// buffered once per deliberate press, then consumed at simulator ticks.
const KEY={
 ArrowUp:'pitchDown',ArrowDown:'pitchUp',ArrowLeft:'rollLeft',ArrowRight:'rollRight',
 KeyW:'pitchDown',KeyS:'pitchUp',KeyA:'rollLeft',KeyD:'rollRight',
 KeyQ:'rudderLeft',KeyE:'rudderRight',
 Equal:'powerUp',NumpadAdd:'powerUp',ShiftLeft:'powerUp',ShiftRight:'powerUp',
 Minus:'powerDown',NumpadSubtract:'powerDown',ControlLeft:'powerDown',ControlRight:'powerDown',
 Space:'brake',KeyB:'brake',KeyG:'gear',KeyF:'flaps',BracketRight:'trimUp',BracketLeft:'trimDown'
};
const EDGES=new Set(['gear','flaps']);
const editable=node=>!!node?.closest?.('input,select,textarea,[contenteditable]:not([contenteditable="false"])');
const controlFor=node=>node?.closest?.('button[data-control]');
const activator=code=>code==='Space'||code==='Enter'||code==='NumpadEnter';
export function createInput(root=document,{target=window,onAction=()=>{}}={}){
 const keys=new Map(),pointers=new Map(),sticks=new Map(),throttlePointers=new Map(),edges=[],disposers=[];
 let throttleTarget=null,powerNudge=0;
 const controls=[...root.querySelectorAll?.('[data-control]')||[]];
 const active=k=>[...keys.values()].includes(k)||[...pointers.values()].some(p=>p.action===k);
 const axis=(positive,negative)=>Number(active(positive))-Number(active(negative));
 const sync=()=>{for(const el of controls){if(active(el.dataset.control))el.setAttribute('data-held','true');else el.removeAttribute('data-held')}};
 const enqueue=action=>{if(EDGES.has(action))edges.push(action);else if(action==='powerUp')powerNudge+=.05;else if(action==='powerDown')powerNudge-=.05};
 const releaseAll=()=>{
  const captures=[...pointers.entries(),...sticks.entries(),...throttlePointers.entries()];keys.clear();pointers.clear();sticks.clear();throttlePointers.clear();edges.length=0;throttleTarget=null;powerNudge=0;sync();for(const lever of root.querySelectorAll?.('[data-throttle]')||[]){lever.removeAttribute('data-held');lever.style.removeProperty('--lever-request')}for(const el of root.querySelectorAll?.("[data-joystick]")||[]){el.style.setProperty("--stick-x","0px");el.style.setProperty("--stick-y","0px")}
  for(const [id,p] of captures)try{if(p.el.hasPointerCapture?.(id))p.el.releasePointerCapture(id)}catch{}
 };
 const on=(node,type,fn)=>{node.addEventListener(type,fn);disposers.push(()=>node.removeEventListener(type,fn))};
 const down=e=>{
  if(editable(e.target)||e.target?.closest?.('[data-throttle]')||e.altKey||e.metaKey)return;
  const focused=controlFor(e.target);
  // Keyboard activation on native non-flight buttons remains native. On a
  // flight button it becomes one independent held action (or one edge).
  if(activator(e.code)&&e.target?.closest?.('button')&&!focused)return;
  if(focused?.disabled)return;
  const action=activator(e.code)&&focused?focused.dataset.control:KEY[e.code];
  if(!action)return;
  e.preventDefault();
  if(keys.has(e.code)||e.repeat)return;
  keys.set(e.code,action);enqueue(action);sync();onAction(action);
 };
 const up=e=>{
  // Release is keyed by the original physical source, never by current focus
  // or by today's mapping. Focus may have moved to a select since keydown.
  if(!keys.has(e.code))return;
  keys.delete(e.code);if(!editable(e.target))e.preventDefault();sync();
 };
 on(target,'keydown',down);on(target,'keyup',up);on(target,'blur',releaseAll);
 for(const el of controls){
  const action=el.dataset.control;
  on(el,'pointerdown',e=>{
   if(el.disabled||e.button!==0||pointers.has(e.pointerId))return;
   e.preventDefault();pointers.set(e.pointerId,{action,el});enqueue(action);sync();onAction(action);
   try{el.setPointerCapture?.(e.pointerId)}catch{}
  });
  const end=e=>{if(!pointers.has(e.pointerId))return;pointers.delete(e.pointerId);sync()};
  on(el,'pointerup',end);on(el,'pointercancel',end);on(el,'lostpointercapture',end);
  // Voice/screen-reader click (detail 0) can operate discrete controls. A
  // genuine pointer already emitted the edge; normal click detail > 0 is ignored.
  on(el,'click',e=>{if(!el.disabled&&e.detail===0&&EDGES.has(action))enqueue(action)});
 }
 // A single main analog stick is independent of other pointer actions.
 for(const el of root.querySelectorAll?.('[data-joystick]')||[]){
  const axes=e=>{
   const b=el.getBoundingClientRect(),radius=Math.min(b.width,b.height)*.38,dx=(e.clientX-b.left-b.width/2)/radius,dy=(e.clientY-b.top-b.height/2)/radius,len=Math.hypot(dx,dy),dead=.10;
   const mag=Math.max(0,Math.min(1,(len-dead)/(1-dead))),x=len>0?dx/len*mag:0,y=len>0?dy/len*mag:0;
   el.style.setProperty('--stick-x',x*radius+'px');el.style.setProperty('--stick-y',y*radius+'px');return{roll:x,pitch:y};
  };
  on(el,'pointerdown',e=>{if(e.button!==0||sticks.size||pointers.has(e.pointerId))return;e.preventDefault();sticks.set(e.pointerId,{el,...axes(e)});onAction('stick');try{el.setPointerCapture?.(e.pointerId)}catch{}});
  on(el,'pointermove',e=>{if(!sticks.has(e.pointerId))return;e.preventDefault();sticks.set(e.pointerId,{el,...axes(e)})});
  const end=e=>{if(!sticks.delete(e.pointerId))return;el.style.setProperty('--stick-x','0px');el.style.setProperty('--stick-y','0px')};
  on(el,'pointerup',end);on(el,'pointercancel',end);on(el,'lostpointercapture',end);
 }
 // Absolute throttle lever is independent of the main joystick and +/-.
 // Queue latest target even if the touch begins and ends before a physics tick.
 for(const el of root.querySelectorAll?.('[data-throttle]')||[]){
  const clamp=v=>Math.max(0,Math.min(1,v));
  const set=v=>{throttleTarget=clamp(v);powerNudge=0;el.style.setProperty('--lever-request',String(throttleTarget));};
  const value=e=>{const b=el.getBoundingClientRect();return (b.bottom-e.clientY)/Math.max(1,b.height)};
  on(el,'pointerdown',e=>{
   if(e.button!==0||throttlePointers.size)return;e.preventDefault();
   throttlePointers.set(e.pointerId,{el});set(value(e));el.setAttribute('data-held','true');
   onAction(throttleTarget>Number(el.getAttribute('aria-valuenow')||0)/100?'powerUp':'powerDown');
   try{el.setPointerCapture?.(e.pointerId)}catch{}
  });
  on(el,'pointermove',e=>{if(!throttlePointers.has(e.pointerId))return;e.preventDefault();set(value(e))});
  const end=e=>{if(!throttlePointers.delete(e.pointerId))return;el.removeAttribute('data-held');el.style.removeProperty('--lever-request');if(e.type==='pointercancel')throttleTarget=null};
  on(el,'pointerup',end);on(el,'pointercancel',end);on(el,'lostpointercapture',end);
  on(el,'keydown',e=>{
   const delta={ArrowUp:.05,ArrowRight:.05,ArrowDown:-.05,ArrowLeft:-.05,PageUp:.1,PageDown:-.1}[e.key];
   if(delta===undefined&&e.key!=='Home'&&e.key!=='End')return;e.preventDefault();e.stopPropagation();
   const now=throttleTarget??Number(el.getAttribute('aria-valuenow')||0)/100;
   set(e.key==='Home'?0:e.key==='End'?1:now+delta);onAction(delta<0||e.key==='Home'?'powerDown':'powerUp');
  });
 }
 // Capture can fail (detached element, OS interruption); a bubbling event on
 // another target must still release the original pointer source.
 const end=e=>{if(pointers.delete(e.pointerId))sync();const lever=throttlePointers.get(e.pointerId);if(lever){throttlePointers.delete(e.pointerId);lever.el.removeAttribute('data-held');lever.el.style.removeProperty('--lever-request');if(e.type==='pointercancel')throttleTarget=null}const stick=sticks.get(e.pointerId);if(stick){sticks.delete(e.pointerId);stick.el.style.setProperty("--stick-x","0px");stick.el.style.setProperty("--stick-y","0px")}};
 on(target,'pointerup',end);on(target,'pointercancel',end);
 return Object.freeze({
  read(){
   // Consume at most one edge of each type per physics step. Further deliberate
   // presses remain buffered, preserving existing boolean command adapter.
   const gearIndex=edges.indexOf('gear'),flapsIndex=edges.indexOf('flaps');
   for(const i of [gearIndex,flapsIndex].filter(i=>i>=0).sort((a,b)=>b-a))edges.splice(i,1);
   const stick=[...sticks.values()][0],clamp=x=>Math.max(-1,Math.min(1,x));
   const targetValue=throttleTarget,nudge=Math.max(-.5,Math.min(.5,powerNudge));throttleTarget=null;powerNudge=0;if(!throttlePointers.size)for(const lever of root.querySelectorAll?.('[data-throttle]')||[])lever.style.removeProperty('--lever-request');
   return {...(targetValue!==null?{throttleSet:targetValue}:nudge?{powerNudge:nudge}:{}),pitch:clamp(axis('pitchUp','pitchDown')+(stick?.pitch||0)),roll:clamp(axis('rollRight','rollLeft')+(stick?.roll||0)),
    rudder:axis('rudderRight','rudderLeft'),throttle:Number([...keys.values()].includes('powerUp'))-Number([...keys.values()].includes('powerDown')),
    trim:axis('trimUp','trimDown'),brake:active('brake'),gearToggle:gearIndex>=0,flapsToggle:flapsIndex>=0};
  },
  releaseAll,dispose(){releaseAll();disposers.forEach(fn=>fn())}
 });
}
