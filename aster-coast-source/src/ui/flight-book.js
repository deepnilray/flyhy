import {informationReport,selectInformationAirport} from './afis.js';
import {airportCode,bearing,legData,runwayData} from '../core/flight-plan.js';
import './flight-book.css';

const preference='aster-coast-display-v1';
const svg={
 book:'M12 6Q7 3 2 5V19Q7 17 12 20Q17 17 22 19V5Q17 3 12 6V20',
 atc:'M3 15V11a9 9 0 0 1 18 0v5h-4v-6h4M3 10h4v6H3zm17 6q0 5-8 5h-2',
 map:'M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15M15 6v15',
 pause:'M8 5v14M16 5v14',play:'M7 4l12 8-12 8z'
};
const icon=name=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+svg[name]+'"/></svg>';
const by=id=>document.getElementById(id);
const modes=['compact','full','panel'];

export function createFlightBook({flight,session,plan,afis,map}){
 let state,environment,restore=false,tab='route',mode='compact';
 const actions=document.querySelector('.flight-actions'),chart=document.querySelector('.flight-chart');
 const pause=by('pause'),mapButton=chart.querySelector('[aria-label="Open flight chart"]'),atc=chart.querySelector('[aria-label="Contact simulated aerodrome Information"]');
 const toggle=document.createElement('button');
 toggle.id='open-book';toggle.type='button';toggle.innerHTML=icon('book')+'Book';
 toggle.setAttribute('aria-haspopup','dialog');toggle.setAttribute('aria-label','Open flight book');toggle.title='Flight book (I)';
 actions.append(toggle);
 for(const [btn,name] of [[atc,'atc'],[mapButton,'map'],[pause,'pause']])btn.classList.add('quick-'+name);
 const book=document.createElement('dialog');
 book.id='flight-book';book.setAttribute('aria-labelledby','book-title');
 book.innerHTML=`
  <header><span>${icon('book')}<b id="book-title">Flight book</b></span><small>PAUSED</small><button id="book-close" aria-label="Close flight book" autofocus>×</button></header>
  <nav aria-label="Flight book pages">
   <button data-page="route">Route</button><button data-page="checks">Checks</button><button data-page="setup">Controls</button>
  </nav>
  <div class="book-sheet">
   <section data-sheet="route">
    <div class="book-line"><small id="book-label"></small><strong id="book-airport"></strong></div>
    <div class="book-direct" aria-label="Free flight destination"><button data-field="">Nearest</button><button data-field="airport">Helle</button><button data-field="leknes">Leknes</button></div>
    <div class="book-data">
     <div><small>BEARING · T</small><b id="book-brg"></b></div>
     <div><small>DIST · NM</small><b id="book-nm"></b></div>
     <div><small>ETE · MIN</small><b id="book-time"></b></div>
    </div>
    <p id="book-fix"></p>
    <div class="book-runway">
     <svg viewBox="0 0 104 104" role="img" aria-label="True north runway orientation and inbound wind">
      <circle cx="52" cy="52" r="44"/><text x="52" y="13">N</text>
      <g id="book-axis"><rect x="46" y="21" width="12" height="62" rx="1"/><path d="M52 24v56" stroke-dasharray="5 4"/></g>
      <g id="book-wind-arrow"><path d="M52 16v22m-5-6 5 6 5-6"/></g>
     </svg>
     <div><small id="book-weather"></small><b id="book-wind"></b><span id="book-runway"></span><span id="book-cross"></span></div>
    </div>
    <p id="book-source"></p>
   </section>
   <section data-sheet="checks" hidden><div class="book-line"><small>CREW CHECKS</small><strong id="book-check-phase"></strong></div>
    <div id="book-checks"></div><p>Manual reminders for this flight. Check marks reset on the next sortie.</p>
   </section>
   <section data-sheet="setup" hidden>
    <small>INSTRUMENT DISPLAY</small>
    <div class="book-modes"><button data-mode="compact">Compact</button><button data-mode="full">Full</button><button data-mode="panel">Panel only</button></div>
    <p id="book-mode-note"></p>
    <div id="book-tools"></div>
    <p>Shortcuts &nbsp; I · Book &nbsp; M · Map &nbsp; R · Radio &nbsp; V · View &nbsp; H · HUD</p>
   </section>
  </div>
  <footer><button id="book-chart">${icon('map')} Open map</button><button id="book-atc">${icon('atc')} Call ATC</button></footer>`;
 document.body.append(book);
 // Move the live actions instead of duplicating handlers or the saved
 // aircraft state. The existing story controller still owns exit and reset.
 for(const id of ['look-view','camera','sound-toggle','reset','story-return'])by('book-tools').append(by(id));
 actions.querySelector('.flight-secondary')?.remove();
 const full=document.createElement('button');full.textContent='Fullscreen';full.hidden=!document.fullscreenEnabled;
 full.onclick=()=>by('fullscreen').click();by('book-tools').prepend(full);
 function setMode(next){
  mode=modes.includes(next)?next:'compact';
  document.body.dataset.instruments=mode;
  for(const b of book.querySelectorAll('[data-mode]'))b.setAttribute('aria-pressed',String(b.dataset.mode===mode));
  by('book-mode-note').textContent={
   compact:'Speed, heading, altitude and vertical speed. Trim appears during adjustment.',
   full:'Adds trim, pitch, bank and flight phase.',
   panel:'Use cockpit gauges. Warnings and flight controls stay visible.'
  }[mode];
 }
 try{setMode(localStorage.getItem(preference))}catch{setMode('compact')}
 function choose(next){setMode(next);try{localStorage.setItem(preference,mode)}catch{}}
 function show(next){
  tab=next;
  for(const b of book.querySelectorAll('[data-page]'))b.setAttribute('aria-pressed',String(b.dataset.page===tab));
  for(const s of book.querySelectorAll('[data-sheet]'))s.hidden=s.dataset.sheet!==tab;
  book.querySelector('.book-sheet').scrollTop=0;
 }
 function updateRoute(){
  const route=plan.information(),target=plan.route();
  const field=flight.airfields.find(f=>f.id===route?.destination)??selectInformationAirport(state,flight.airfields,null);
  if(!field)return;
  const station=informationReport(state,[field],null,environment,flight.maritimeWeather?.bind(flight));
  const {wind,weather}=station;
  const {axis,reverse,into,head,cross}=runwayData(field,wind);
  const {nm,course,seconds}=legData(state,target??field);
  const checkpoint=target?.type==='checkpoint',story=route&&!route.direct;
  by('book-label').textContent=story?'MISSION':plan.direct?'DIRECT TO':'NEAREST FIELD';
  by('book-airport').textContent=airportCode(field.id)+' · '+(field.id==='airport'?'Helle':'Leknes');
  book.querySelector('.book-direct').hidden=!!story;
  for(const b of book.querySelectorAll('[data-field]'))b.setAttribute('aria-pressed',String((plan.direct??'')===b.dataset.field));
  by('book-brg').textContent=course===null?'—':bearing(course);
  by('book-nm').textContent=nm.toFixed(1);
  by('book-time').textContent=seconds===null?'—':seconds<60?'<1':String(Math.ceil(seconds/60));
  by('book-fix').textContent=checkpoint?'Next waypoint · '+target.name:seconds===null?'Time appears when closing on the field.':'Time at current closing speed to the airport.';
  by('book-axis').setAttribute('transform','rotate('+axis+' 52 52)');
  const arrow=by('book-wind-arrow');
  arrow.style.display=wind?.speedKnots?'':'none';
  if(wind)arrow.setAttribute('transform','rotate('+wind.fromDeg+' 52 52)');
  by('book-weather').textContent=airportCode(field.id)+'  /  '+(weather==='storm'?'Downpour':weather).toUpperCase();
  by('book-wind').textContent=wind?wind.speedKnots?'Wind '+bearing(wind.fromDeg)+' · '+wind.speedKnots+' kt':'Wind calm':'Wind unavailable';
  by('book-runway').textContent=bearing(axis)+' / '+bearing(reverse)+' T · '+Math.round(field.runwayLength)+' m';
  by('book-cross').textContent=wind?.speedKnots?bearing(into)+' T · Head '+head+' · Cross '+Math.abs(cross)+(cross>0?' R':cross<0?' L':'')+' kt':'';
  by('book-source').textContent=[environment?.source,'Simulated field data · No landing clearance'].filter(Boolean).join(' · ');
 }
 function checks(){
  const ground=['parked','taxi','takeoff'].includes(state.phase);
  const phase=ground?'Departure':state.phase==='landed'?'Rollout':'Arrival';
  by('book-check-phase').textContent=phase;
  const list=by('book-checks');
  if(list.dataset.phase===phase)return;
  list.dataset.phase=phase;list.replaceChildren();
  const rows=ground?['Check direction and runway length','Review wind and visibility','Check controls and configuration','Confirm route on map']:phase==='Rollout'?['Hold brakes until stopped','Check delivery status']:['Review destination and weather','Check runway alignment','Verify gear and flap state','Review go-around plan'];
  for(const row of rows){
   const label=document.createElement('label'),input=document.createElement('input');input.type='checkbox';
   label.append(input,row);list.append(label);
  }
 }
 function close(resume=true){
  if(!book.open)return;
  book.close();const shouldResume=resume&&restore&&!document.hidden;restore=false;
  if(shouldResume&&session.isPaused())session.togglePause();
 }
 function closePanels(){
  for(const b of [mapButton,atc])if(b.getAttribute('aria-expanded')==='true')b.click();
 }
 function open(){
  if(!state||document.body.dataset.running!=='true'||book.open)return;
  closePanels();restore=!session.isPaused();
  if(restore)session.togglePause();
  updateRoute();checks();show('route');
  full.textContent=document.fullscreenElement?'Exit fullscreen':'Fullscreen';
  by('look-view').textContent='View · '+state.cockpitView;
  by('camera').textContent=state.cam==='chase'?'Cockpit':'Chase view';
  book.showModal();
 }
 function disarm(){restore=false}
 function key(e){
  if(e.altKey||e.ctrlKey||e.metaKey||e.repeat||!state||document.body.dataset.running!=='true')return;
  if(e.code==='KeyI'){e.preventDefault();book.open?close():open();return}
  if(book.open)return;
  if(e.target.closest?.('input,select,textarea,[contenteditable=true]'))return;
  if(e.code==='Escape')closePanels();
  if(e.code==='KeyH')choose(modes[(modes.indexOf(mode)+1)%modes.length]);
  const b={KeyM:mapButton,KeyR:atc,KeyV:by('look-view')}[e.code];
  if(b){e.preventDefault();b.click()}
 }
 function click(e){
  const b=e.target.closest('button');if(!b)return;
  if(b.dataset.page)show(b.dataset.page);
  if(b.dataset.mode)choose(b.dataset.mode);
  if(b.dataset.field!==undefined&&plan.setDirect(b.dataset.field||null))updateRoute();
  if(b.id==='book-close')close();
  if(b.id==='book-chart'){close();mapButton.click();if(plan.route())map.showRoute()}
  if(b.id==='book-atc'){close();afis.contactDestination()}
 }
 function before(e){
  const id=e.target.closest('button')?.id;
  if(id==='story-return')close(false);
  if(id==='reset')close();
  if(id==='look-view'||id==='camera')close();
 }
 function cancel(e){e.preventDefault();close()}
 toggle.onclick=open;book.addEventListener('click',before,true);book.addEventListener('click',click);
 book.addEventListener('cancel',cancel);
 window.addEventListener('blur',disarm);
 document.addEventListener('visibilitychange',disarm);
 document.addEventListener('keydown',key);
 return {
  update(s,env){state=s;environment=env},
  reset(){close(false);plan.reset();state=null;delete by('book-checks').dataset.phase},
  dispose(){close(false);book.remove();toggle.remove();window.removeEventListener('blur',disarm);document.removeEventListener('visibilitychange',disarm);document.removeEventListener('keydown',key)}
 };
}
