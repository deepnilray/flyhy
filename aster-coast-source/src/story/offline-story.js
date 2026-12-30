import {directorCuts} from './directors-cuts.js';
import '../ui/offline-story.css';
import {opening,arrival,epilogue} from './last-light.js';
import {sceneStills,sceneFilms} from './offline-media.js';
import {createOpeningFilm} from './opening-film.js';
export function createOfflineStory(root,history){
 const el=(tag,cls,txt='')=>{const n=root.createElement(tag);n.className=cls;n.textContent=txt;return n};
 // Instantiation registers a hidden player but no media URLs or preloads.
 const films=Object.fromEntries(Object.entries(sceneFilms).map(([key,asset])=>[key,createOpeningFilm(root,asset)]));
 let prologue=null;
 const activeFilm=()=>prologue?.active?prologue:Object.values(films).find(f=>f.active);
 const panel=el('section','offline-story');panel.hidden=true;panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','true');panel.setAttribute('aria-label','The Last Light story scene');
 const still=el('img','offline-still');still.hidden=true;still.alt='';const heading=el('header','offline-heading'),kicker=el('span','offline-kicker'),title=el('h1','offline-title');heading.append(kicker,title);
 const footer=el('footer','offline-footer'),speaker=el('strong','offline-speaker'),line=el('p','offline-line'),choices=el('div','offline-choices'),actions=el('div','offline-actions');line.setAttribute('aria-live','polite');choices.setAttribute('role','group');choices.setAttribute('aria-label','Trygve’s response');
 const next=el('button','offline-next','Continue'),back=el('button','offline-back','Back to menu'),skip=el('button','offline-skip','Skip scene');for(const b of [next,back,skip])b.type='button';actions.append(next,skip,back);footer.append(speaker,line,choices,actions);panel.append(still,heading,footer);root.body.append(panel);
 let phase='idle',mission=null,entries=[],i=0,callback=null,oldFocus=null,locked=[],choice=null,stillKey=null,session=null,sequence=0;
 function modeLabel(){return phase==='epilogue'?'EPILOGUE · WEEKS LATER':phase==='arrival'&&mission.id==='ferry-1'?'LEKNES MEETING':phase==='arrival'?'ARRIVAL · '+mission.to.icao:'DAY '+mission.day+' · '+mission.from.name}
 function setStill(key){stillKey=key;still.hidden=true;still.removeAttribute('src');delete panel.dataset.still;const asset=sceneStills[key];kicker.textContent=modeLabel()+' · STORY TRANSCRIPT';if(asset){still.alt=asset.alt;still.src=new URL(asset.src,root.baseURI).href;still.hidden=false;panel.dataset.still='true';kicker.textContent=modeLabel()+' · STORY STILL'}}
 still.addEventListener('error',()=>{still.hidden=true;still.removeAttribute('src');delete panel.dataset.still;if(phase!=='idle')kicker.textContent=modeLabel()+' · STORY TRANSCRIPT'});
 // A completed film never repeats. A skipped/missing film becomes its exact
 // approved dialogue transcript, not an unapproved replacement or still.
 function resolveEntry(){
  while(entries[i]?.film){const entry=entries[i],status=history.film(entry.film);
   if(status==='finished'){i++;continue}
   if(!films[entry.film]||status==='skip'||status==='error'){entries.splice(i,1,...entry.fallback);continue}
   break;
  }
  return entries[i];
 }
 function paint(){
  const entry=resolveEntry();if(!entry){finish('continue');return}
  const chosen=entry.options?.find(x=>history.get(entry.id)===x.id);choice=entry.options&&!chosen?entry.id:null;
  const view=chosen?.reply||entry;speaker.textContent=view.speaker;line.textContent=view.text;choices.replaceChildren();choices.hidden=!choice;next.hidden=!!choice;
  next.textContent=entry.film?'Watch reunion':i===entries.length-1?(phase==='opening'?'Begin flight':phase==='epilogue'?'Close the logbook':'Complete handover'):'Continue';
  if(choice)for(const opt of entry.options){const b=el('button','offline-choice',opt.text);b.type='button';b.dataset.choice=opt.id;b.addEventListener('click',()=>{history.choose(entry.id,opt.id);paint();next.focus({preventScroll:true})});choices.append(b)}
 }
 function finish(reason){
  if(phase==='idle')return;
  const film=activeFilm();if(film){film.close();return}
  const cb=callback,kind=phase;callback=null;++sequence;
  if(kind==='epilogue'&&reason!=='menu')history.completeEpilogue();
  phase='idle';mission=null;entries=[];i=0;choice=null;session=null;stillKey=null;panel.hidden=true;still.hidden=true;still.removeAttribute('src');delete panel.dataset.still;for(const [n,v]of locked)n.inert=v;locked=[];oldFocus?.focus?.({preventScroll:true});cb?.(reason);
 }
 // One short film leads into the existing interactive script. Keep the
 // campaign clock suspended until the player explicitly leaves the script.
 function present(skipPrelude=false){
  const cut=directorCuts[stillKey],token=sequence;
  let delivered=false;
  const reveal=()=>{
   paint();
   (choice?choices.firstElementChild:next)?.focus({preventScroll:true});
  };
  if(skipPrelude||!cut||(phase==='epilogue'&&history.film('epilogue'))){reveal();return}
  function complete(reason){
   if(delivered||sequence!==token||phase==='idle')return;
   delivered=true;
   const player=prologue;
   prologue=null;
   player?.dispose();
   if(reason==='menu'){finish('menu');return}
   if(reason==='error')entries.unshift(...cut.lines);
   reveal();
  }
  try{
   prologue=createOpeningFilm(root,cut);
   if(!prologue.show(complete))complete('error');
  }catch{complete('error')}
 }
 function beginEpilogue(){
  if(!history.beginEpilogue()){finish('continue');return}
  phase='epilogue';entries=epilogue(history);i=0;title.textContent='The Last Light';setStill('epilogue');present();
 }
 function openFilm(entry){
  const player=films[entry.film],token=sequence;if(!player||activeFilm())return;
  // This assertion is an additional integration guard. No renderer or physics
  // ticks may run while a local prerendered movie or its dialogue is visible.
  if(session?.suspendPresentation&&!session.suspendPresentation(true)){finish('menu');return}
  try{
   const opened=player.show(reason=>{
    if(phase==='idle'||token!==sequence)return;
    if(reason==='menu'){finish('menu');return}
    history.recordFilm(entry.film,reason);
    if(reason==='finished')i++;
    else entries.splice(i,1,...entry.fallback);
    paint();next.focus({preventScroll:true});
   });
   if(!opened)throw Error('Film already open');
  }catch{if(player.active){player.close();return}history.recordFilm(entry.film,'error');entries.splice(i,1,...entry.fallback);paint();}
 }
 function advance(){if(phase==='idle'||choice||activeFilm())return;const entry=resolveEntry();if(entry?.film){openFilm(entry);return}if(++i<entries.length){paint();return}if(phase==='arrival'&&mission.id==='harbour-2'){beginEpilogue();return}finish('continue')}
 next.addEventListener('click',advance);back.addEventListener('click',()=>finish('menu'));skip.addEventListener('click',()=>{if(activeFilm())return;if(phase==='arrival'&&mission.id==='harbour-2'){beginEpilogue();return}finish('skip')});
 root.addEventListener('keydown',e=>{if(phase==='idle'||activeFilm())return;if(e.code==='Escape'){e.preventDefault();e.stopPropagation();finish('menu')}else if(e.code==='Space'&&!e.target.closest?.('button')&&!choice){e.preventDefault();e.stopPropagation();advance()}else if(e.code==='Tab'){const bs=[...panel.querySelectorAll('button')].filter(b=>!b.hidden&&!b.parentElement.hidden),n=bs.indexOf(root.activeElement);if(e.shiftKey&&n<=0){e.preventDefault();bs.at(-1)?.focus()}else if(!e.shiftKey&&n===bs.length-1){e.preventDefault();bs[0]?.focus()}}},true);
 function show(m,kind,currentSession,cb,brief=false,skipPrelude=false){
  if(phase!=='idle'||activeFilm()||!m)return false;
  if(currentSession?.suspendPresentation&&!currentSession.suspendPresentation(true))return false;
  if(kind==='epilogue'&&history.epilogueStatus()!=='pending')return false;
  if(kind==='arrival'&&m.id==='harbour-2')history.beginEpilogue();
  mission=m;session=currentSession;phase=kind;entries=kind==='opening'?opening(m,history,{brief}):kind==='epilogue'?epilogue(history):arrival(m,history);i=0;callback=cb;++sequence;oldFocus=root.activeElement;locked=[...root.body.children].filter(x=>x!==panel).map(x=>[x,!!x.inert]);for(const[n]of locked)n.inert=true;panel.hidden=false;title.textContent=kind==='epilogue'?'The Last Light':m.title;setStill(kind==='epilogue'?'epilogue':m.id+':'+kind);present(skipPrelude);return true;
 }
 return Object.freeze({get active(){return phase!=='idle'},opening:(m,s,cb,opts={})=>show(m,'opening',s,cb,!!opts.brief,!!opts.skipPrelude),arrival:(m,s,cb)=>show(m,'arrival',s,cb),resumeEpilogue:(m,s,cb)=>show(m,'epilogue',s,cb),snapshot:()=>({phase,mission:mission?.id||null,index:i,choice,still:stillKey,film:(activeFilm()||films.epilogue)?.snapshot()??null,filmPending:entries[i]?.film??null,history:history.snapshot()}),close:()=>finish('menu')});
}
