import assert from 'node:assert/strict';import {toProjected,projectionHeading,FRAME} from '../src/data/world-frame.js';
const source=(await (await import('node:fs/promises')).readFile(new URL('../src/ui/flight-chart.js',import.meta.url),'utf8')).replace("import "+" './flight-chart.css';".trimStart(),"").replace("'../data/world-frame.js'",JSON.stringify(new URL('../src/data/world-frame.js',import.meta.url).href));const {chartPoint,createFlightChart,runwayEndpoints,airportNavigation,legFrame,trackPrediction}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const W=192,r=10000,f={...toProjected(0,0),range:r};
for(const heading of [0,Math.PI/2,Math.PI,Math.PI*1.5,Math.PI-.0001,-Math.PI+.0001]){
 let p=toProjected(1000*Math.sin(heading),-1000*Math.cos(heading)),angle=projectionHeading(heading),[x,y]=chartPoint(f,p.east,p.north,W,angle);
 assert(Math.abs(x-W/2)<1e-9);assert(Math.abs(y-(W/2-W/10))<1e-9);
 let q=chartPoint(f,p.east,p.north,W,0);assert(Math.abs(Math.hypot(q[0]-W/2,q[1]-W/2)-W/10)<1e-9)
}
const N=chartPoint(f,f.east,f.north+2000,W,0);assert.deepEqual(N,[96,57.6]);assert(Math.ceil(192*Math.SQRT2)>=192*Math.SQRT2);
const marks=[],translations=[];let coastSamples=0,draws=0,rotations=[],attrs=new Map(),children=[],all=[];
class E extends EventTarget{constructor(tag){super();this.tag=tag;this.els=[];this.attrs=new Map();this.hidden=false;this.textContent='';this.width=0;this.height=0;all.push(this)}setAttribute(k,v){this.attrs.set(k,v);if(k==='width'||k==='height')this[k]=Number(v)}append(...x){this.els.push(...x)}remove(){}getContext(){return{setTransform(){},strokeText(){},measureText(s){return{width:s.length*7}},createImageData:(w,h)=>({data:new Uint8Array(w*h*4)}),putImageData(){},drawImage(){draws++},rotate(x){rotations.push(x)},save(){},restore(){},translate(x,y){translations.push([x,y])},fillText(s){marks.push(s)},beginPath(){},moveTo(){},lineTo(){},closePath(){},fill(){},stroke(){},setLineDash(){}}}}
globalThis.document={createElement:tag=>new E(tag),body:new E('body')};let stored=new Map();globalThis.localStorage={getItem:k=>stored.get(k),setItem:(k,v)=>stored.set(k,v)};
const state={x:0,z:0,heading:0},fixture=createFlightChart({view:{coastCode(){coastSamples++;return 0}},flight:{airfields:[]},route:()=>null});const buttons=all.filter(e=>e.tag==='button'),canvas=all.find(e=>e.tag==='canvas');
globalThis.devicePixelRatio=2;canvas.clientWidth=131;
fixture.update(state,1000);assert.equal(draws,0);assert.equal(coastSamples,0);
buttons[0].dispatchEvent(new Event('click'));assert.equal(coastSamples,216*216);assert.equal(draws,1);assert.equal(canvas.width,262);
buttons[2].dispatchEvent(new Event('click'));assert.equal(coastSamples,216*216+296*296);assert.equal(draws,2);assert.equal(stored.get('aster-coast-chart-heading-up'),'true');
fixture.update({...state,heading:Math.PI/2},1600);assert.equal(coastSamples,216*216+296*296);assert.equal(draws,3);assert(Math.abs(rotations.at(-1))<1e-12);
fixture.update({...state,heading:Math.PI/3},1800);assert.equal(draws,3,'2 Hz update ceiling');
canvas.clientWidth=200;fixture.update({...state,heading:Math.PI/3},2200);assert.equal(draws,4);assert.equal(canvas.width,384);assert.equal(coastSamples,216*216+296*296,'backing resize must reuse raster');
buttons[1].dispatchEvent(new Event('click'));assert.equal(draws,5);assert.equal(coastSamples,216*216+296*296+251*251);
buttons[0].dispatchEvent(new Event('click'));fixture.update({...state,x:40000},3000);assert.equal(draws,5);assert.equal(coastSamples,216*216+296*296+251*251);
for(const h of [0,Math.PI/2,-Math.PI/2,Math.PI]){const [a,b]=runwayEndpoints({x:125,z:-46,heading:h,runwayLength:800});assert(Math.abs(Math.hypot(a.x-b.x,a.z-b.z)-800)<1e-9)}
assert(Math.abs(airportNavigation({x:0,z:0,heading:0},{x:0,z:-1852}).distanceNm-1)<1e-12);
console.log('PASS projected heading alignment, exact runway length and NM, bounded DPI, cached dense raster, 2 Hz ceiling, hidden no work, heading-only and resize reuse');

// Both endpoints, even at diagonal bearings, must fit with room for labels.
const {makeFlightRelease}=await import('../src/adapters/flight-release.js');
const flight=makeFlightRelease(),[helle,leknes]=flight.airfields;
for(const [from,to] of [[helle,leknes],[leknes,helle]]){
 const start=toProjected(from.x,from.z),end=toProjected(to.x,to.z),bounds=legFrame(start,to);
 assert.equal(bounds.range,70000);
 for(let deg=0;deg<360;deg++){
  for(const p of [start,end]){
   const xy=chartPoint(bounds,p.east,p.north,192,deg*Math.PI/180);
   assert(xy.every(n=>n>=30&&n<=162),'route fit at '+deg);
  }
 }
}
const prediction=trackPrediction({x:10,z:1500,track:Math.PI/2,heading:0,groundSpeed:55},30);
assert.equal(prediction.x,1660);assert(Math.abs(prediction.z-1500)<1e-9);
assert.equal(trackPrediction({...state,groundSpeed:50},30),null);
assert.equal(trackPrediction({...state,groundSpeed:0,track:1},10),null);
assert.equal(trackPrediction({...state,groundSpeed:35,track:0},10).z,-350);
let target={...leknes,destination:leknes.id,optionalWaypoint:flight.points()[2]};
const startIndex=all.length;
const map=createFlightChart({flight,view:{coastCode(){coastSamples++;return 0}},route:()=>target});
const elements=all.slice(startIndex),[open,scale,orientation]=elements.filter(e=>e.tag==='button');
const [caption,nav]=elements.filter(e=>e.tag==='output');
const click=e=>e.dispatchEvent(new Event('click'));
map.update({...state,x:215},0);click(open);
assert.equal(scale.textContent,'ROUTE');assert.match(nav.textContent,/^ENLK/);
map.update({...state,x:215},1);const samples=coastSamples;
const plane=()=>translations.at(-1);assert.deepEqual(plane(),[96,96]);
map.update({...state,x:219},550);assert.deepEqual(plane(),[96,96]);assert.equal(coastSamples,samples);
map.update({...state,x:1219},1100);assert.deepEqual(plane(),[96,96]);assert(coastSamples>samples);
click(scale);assert.match(caption.textContent,/ROUTE/);assert(marks.includes('OPT'));
click(scale);assert.match(caption.textContent,/REGION/);
click(scale);assert.match(caption.textContent,/FINAL · 3 KM/);
assert(marks.includes('500 m'));
map.update({...state,track:0,groundSpeed:36},1700);assert(marks.includes('TRK +10s'));
target={type:'checkpoint',name:'Gate',index:2,x:1550,z:-1900};
click(scale);assert.match(caption.textContent,/LOCAL/);assert.match(nav.textContent,/^WP2 · 052° · 1.3 NM/);
assert(marks.includes('TRK +30s'));assert(marks.includes('WP2'));
click(scale);target=null;map.update({...state},2300);assert.match(caption.textContent,/REGION/);
map.reset();assert.equal(open.attrs.get('aria-expanded'),'false');
console.log('PASS route framing both directions, 360 headings, range cycle, active and optional fixes, drift, reset, continuous centre across cache refresh');

// Exercise the real session and chart together at 60 display callbacks/s.
// The simulation freezes but the map remains interactive while paused.
{
 const {createSession}=await import('../src/core/session.js');
 const scope=new EventTarget(),timers=new Map();
 globalThis.window=scope;
 Object.assign(document,{addEventListener(){},removeEventListener(){},hidden:false});
 let now=0,scheduled=0,updates=0;
 Object.defineProperty(globalThis,'performance',{configurable:true,value:{now:()=>now}});
 globalThis.requestAnimationFrame=cb=>{timers.set(++scheduled,cb);return scheduled};
 globalThis.cancelAnimationFrame=id=>timers.delete(id);
 const idx=all.length;
 const chart=createFlightChart({view:{coastCode:()=>0},flight:{airfields:[]}});
 const [toggle,range,orientation]=all.slice(idx).filter(n=>n.tag==='button');
 const session=createSession({
  initialState:{...state,phase:'airborne',aircraft:'jet',physicsMode:'full',time:0,y:500},
  input:{read:()=>({}),releaseAll(){},dispose(){}},
  flight:{step(s,c,dt){s.time+=dt;s.x+=dt*50},instruments(){return{}},terrainInfo(){}},
  view:{draw(){},info(){},dispose(){}},hud:{update(){},setRunning(){}},
  chart:{update(s,ms,env,activity){updates++;chart.update(s,ms,activity)},dispose(){chart.dispose()}}
 });
 const advance=n=>{while(n--){now+=1000/60;const queued=[...timers.values()];timers.clear();for(const fn of queued)fn(now)}};
 session.start();advance(1);click(toggle);advance(120);
 session.togglePause();advance(1);
 const counts={draws,updates},tick=session.snapshot().clock.tick;
 advance(3600);
 const idle={updates:updates-counts.updates,draws:draws-counts.draws};
 const before=draws;click(range);click(orientation);
 const manual=draws-before;
 const resizeBefore=draws;scope.dispatchEvent(new Event('resize'));advance(1);
 const resizeDraws=draws-resizeBefore;
 assert.equal(session.snapshot().clock.tick,tick);
 session.togglePause();const resumed=draws;advance(120);
 assert.deepEqual(idle,{updates:0,draws:0});
 assert.equal(manual,2);
 assert.equal(resizeDraws,1);
 assert(draws>resumed);
 console.log(JSON.stringify({idle,manual,resizeDraws,resumeDraws:draws-resumed}));
 session.dispose();
}
