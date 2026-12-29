// Bounded first-person story play. All interactions are reached in the mapped
// apron, outside the runway exclusion; the flight clock remains stopped.
import '../ui/ground-story.css';
import {HELLE_POINTS,createGroundMotion} from './ground-motion.js';
const strip=s=>String(s||'').replace(/^[“"]|[”"]$/g,'');
export function openingBeats(mission){
 const first=mission.id==='letters-1',passengers=/passengers/i.test(mission.cargo);
 return [
  {id:'ingrid',name:'Ingrid',target:HELLE_POINTS.ingrid,action:'Speak to Ingrid',lines:first?[
   'Marta sent the post over on the first boat. Eight parcels, and one letter with no stamp.',
   'People here remember your last flight, Trygve. I know. Today I need the mail delivered, not an explanation.',
   'Check the parcel tags. Eirik has the handover sheet.'
  ]:[mission.dispatcher==='Ingrid'?strip(mission.dispatch):'The load is ready. '+mission.cargo+'. '+mission.from.icao+' to '+mission.to.icao+'.','Confirm the cargo before you leave. Eirik has the handover sheet.']},
  {id:'cargo',name:first?'The unmarked letter':passengers?'Passenger manifest':'Cargo manifest',target:HELLE_POINTS.cargo,action:first?'Inspect the parcels':passengers?'Check passenger list':'Inspect the load',lines:first?[
   'Eight parcels, each addressed. Under the string, a letter for Anders. Marta has written: In case you have forgotten the way home.',
   'The load is intact. You put the letter with the manifest.'
  ]:passengers?['The passenger list and baggage tags match the dispatch.','Everyone is accounted for.']:['The labels match the dispatch: '+mission.cargo+'.','The load is accounted for.']},
  {id:'eirik',name:'Eirik',target:HELLE_POINTS.eirik,action:'Speak to Eirik',lines:first?[
   'I remember the people who walked off that flight. Not the headlines.',
   'The westbound charter is ready. Do not hurry on my account. I will be here when you get back.'
  ]:[mission.dispatcher==='Eirik'?strip(mission.dispatch):'The load has been checked. Give the weather the time it needs.'] }
 ];
}
const keyMap={KeyW:'forward',ArrowUp:'forward',KeyS:'back',ArrowDown:'back',KeyA:'left',KeyD:'right',ArrowLeft:'turnL',ArrowRight:'turnR',KeyQ:'turnL',KeyE:'turnR'};
const make=(tag,cls,text='')=>{const n=document.createElement(tag);n.className=cls;n.textContent=text;return n};
export function createGroundStory(root=document){
 const panel=make('section','ground-story');panel.hidden=true;panel.setAttribute('aria-label','Story scene');
 const heading=make('header','ground-heading'),label=make('span','ground-kicker'),title=make('h1','ground-title'),objective=make('p','ground-objective');
 heading.append(label,title,objective);
 const cross=make('div','ground-cross','·');cross.setAttribute('aria-hidden','true');
 const footer=make('footer','ground-footer'),message=make('div','ground-dialogue'),who=make('strong','ground-who'),line=make('p','ground-line');
 message.append(who,line);message.setAttribute('aria-live','polite');
 const action=make('button','ground-action');action.type='button';const skip=make('button','ground-skip','Skip scene');skip.type='button';
 const buttons=make('div','ground-buttons');buttons.append(action,skip);footer.append(message,buttons);
 const movement=make('div','ground-movement');movement.setAttribute('aria-label','Walking controls');
 for(const [key,text,aria] of [['forward','↑','Walk forward'],['left','←','Step left'],['back','↓','Walk back'],['right','→','Step right']]){
  const n=make('button','ground-step',text);n.type='button';n.dataset.walk=key;n.setAttribute('aria-label',aria);movement.append(n);
 }
 const hint=make('p','ground-hint','WASD · Walk / Drag to look');
 panel.append(heading,cross,movement,hint,footer);root.body.append(panel);
 let session,motion,beats=[],index=0,dialogue=-1,done=null,phase='idle',activeMission=null,previousFocus=null;
 const canvas=root.getElementById('scene');
 function emit(){if(!motion)return;session.setGroundScene({...motion.state,mission:activeMission?.id,passengers:/passengers/i.test(activeMission?.cargo||''),action:beats[index]?.id,character:dialogue>=0?beats[index]?.id:null,walking:motion.walking});}
 function setText(n,t){if(n.textContent!==t)n.textContent=t}
 function show(){
  previousFocus=root.activeElement;panel.hidden=false;root.body.dataset.groundStory='true';panel.classList.remove('leaving');panel.classList.add('entering');requestAnimationFrame(()=>panel.classList.remove('entering'));
  action.focus({preventScroll:true});
 }
 function finish(result='continue'){
  if(phase==='idle'||phase==='transition')return;phase='transition';motion?.release();panel.classList.add('leaving');action.disabled=skip.disabled=true;
  setTimeout(()=>{const cb=done;done=null;motion=null;activeMission=null;session?.setGroundScene(null);panel.hidden=true;delete root.body.dataset.groundStory;phase='idle';panel.classList.remove('leaving');action.disabled=skip.disabled=false;previousFocus?.focus?.({preventScroll:true});cb?.(result)},matchMedia('(prefers-reduced-motion: reduce)').matches?0:340);
 }
 function refresh(){
  if(phase==='arrival'||phase==='radio'||phase==='transition'||phase==='idle')return;
  const b=beats[index];
  if(index>=beats.length){setText(objective,'Ready for departure');setText(who,'Trygve');setText(line,activeMission.id==='letters-1'?'The letter is in your pocket. Time to go.':'Load checked. Time to go.');setText(action,'Board aircraft');movement.hidden=true;hint.hidden=true;return;}
  const near=motion.distance(b.target)<=2.15;setText(objective,(index===0?'Operations':index===1?'Cargo':'Handover')+'  ·  '+(index+1)+' / '+beats.length);
  if(dialogue>=0){setText(who,b.name);setText(line,b.lines[dialogue]);setText(action,dialogue===b.lines.length-1?(b.id==='cargo'?(/passengers/i.test(activeMission?.cargo||'')?'Confirm list':'Confirm load'):'Continue'):'Continue');return;}
  setText(who,b.name);setText(line,near?b.action:motion.moving?'Walking to '+b.name+'…':motion.distance(b.target).toFixed(1)+' m away');
  setText(action,near?b.action:motion.moving?'Walking…':'Walk to '+b.name);action.disabled=motion.moving&&!near;
 }
 function next(){
  if(phase==='arrival'||phase==='radio'){finish();return;}
  if(phase!=='ground')return;
  if(index>=beats.length){finish();return;}
  const b=beats[index];
  if(dialogue<0){if(motion.distance(b.target)>2.15){motion.go(b.target);refresh();return;}motion.release();dialogue=0;}
  else if(++dialogue>=b.lines.length){
   if(b.id==='cargo')motion.state.collected=true;
   index++;dialogue=-1;motion.release();
  }
  action.disabled=false;refresh();emit();
 }
 action.addEventListener('click',next);skip.addEventListener('click',()=>finish('skip'));
 const activeGround=()=>phase==='ground'&&motion&&index<beats.length&&dialogue<0;
 for(const n of movement.querySelectorAll('button')){
  n.addEventListener('pointerdown',e=>{if(!activeGround())return;e.preventDefault();motion.hold(n.dataset.walk,true);n.setPointerCapture?.(e.pointerId)});
  const release=()=>motion?.hold(n.dataset.walk,false);
  for(const event of ['pointerup','pointercancel','lostpointercapture'])n.addEventListener(event,release);
 }
 root.addEventListener('keydown',e=>{
  if(phase==='idle')return;
  if(e.code==='Escape'){e.preventDefault();e.stopPropagation();finish('menu');return;}
  const key=keyMap[e.code];
  if(key){e.preventDefault();e.stopPropagation();if(activeGround())motion.hold(key,true);}
  else if(e.code==='Space'&&!e.target.closest?.('button')){e.preventDefault();e.stopPropagation();next();}
 },true);
 root.addEventListener('keyup',e=>{const key=keyMap[e.code];if(phase!=='idle'&&key){e.preventDefault();e.stopPropagation();motion?.hold(key,false)}},true);
 window.addEventListener('blur',()=>motion?.release());
 root.addEventListener('visibilitychange',()=>{if(root.hidden)motion?.release()});
 let drag=null;
 canvas.addEventListener('pointerdown',e=>{if(!activeGround())return;drag={id:e.pointerId,x:e.clientX,y:e.clientY};canvas.setPointerCapture?.(drag.id)});
 canvas.addEventListener('pointermove',e=>{if(drag?.id!==e.pointerId||!activeGround())return;motion.look(-(e.clientX-drag.x)*.006,-(e.clientY-drag.y)*.004);drag.x=e.clientX;drag.y=e.clientY});
 for(const event of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(event,()=>drag=null);
 function radio(m){phase='radio';motion=null;movement.hidden=hint.hidden=cross.hidden=true;session.setGroundScene(null);objective.textContent='Preflight handover';who.textContent=m.dispatcher;line.textContent=strip(m.dispatch)+'  '+m.decision;action.textContent='Acknowledge dispatch';action.disabled=false;}
 function opening(m,nextSession,callback){
  if(phase!=='idle')return false;
  session=nextSession;activeMission=m;done=callback;index=0;dialogue=-1;movement.hidden=false;hint.hidden=false;action.disabled=false;
  label.textContent='DAY '+m.day+'  /  '+m.from.name;
  title.textContent=m.title;
  if(m.from.icao==='ENSH'&&session.groundAvailable?.()){
   phase='ground';beats=openingBeats(m);motion=createGroundMotion({valid:session.groundValid});show();refresh();emit();
  }else{
   // Leknes uses the actual parked aircraft view, with an in-world dispatch,
   // rather than inventing an unverified walkable apron/cast location.
   show();radio(m);
  }
  cross.hidden=true;return true;
 }
 function arrival(m,nextSession,callback){
  if(phase!=='idle')return false;session=nextSession;done=callback;activeMission=m;phase='arrival';cross.hidden=movement.hidden=hint.hidden=true;show();label.textContent='ARRIVAL  /  '+m.to.icao;title.textContent=m.title;objective.textContent=m.cargo+' · Delivered';who.textContent=m.handoverWho;line.textContent=m.handoverLine;action.textContent='Complete handover';return true;
 }
 function update(dt){
  if(phase!=='ground'||!motion)return;
  if(!session.groundAvailable?.()){radio(activeMission);return;}
  const steps=Math.max(1,Math.ceil(dt/.05));for(let i=0;i<steps;i++)motion.tick(dt/steps,dialogue>=0?beats[index]?.target:null,dialogue>=0&&beats[index]?.id==='cargo'?-.57:0);if(matchMedia('(prefers-reduced-motion: reduce)').matches)motion.state.bob=0;emit();refresh();
 }
 return Object.freeze({opening,arrival,update,get active(){return phase!=='idle'},snapshot:()=>({phase,mission:activeMission?.id||null,index,dialogue,position:motion?{...motion.state}:null})});
}
