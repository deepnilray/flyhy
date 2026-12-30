import assert from 'node:assert/strict';import {toProjected,projectionHeading,FRAME} from '../src/data/world-frame.js';
const source=(await (await import('node:fs/promises')).readFile(new URL('../src/ui/flight-chart.js',import.meta.url),'utf8')).replace("import "+" './flight-chart.css';".trimStart(),"").replace("'../data/world-frame.js'",JSON.stringify(new URL('../src/data/world-frame.js',import.meta.url).href));const {chartPoint,createFlightChart,runwayEndpoints,airportNavigation}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const W=192,r=10000,f={...toProjected(0,0),range:r};
for(const heading of [0,Math.PI/2,Math.PI,Math.PI*1.5,Math.PI-.0001,-Math.PI+.0001]){
 let p=toProjected(1000*Math.sin(heading),-1000*Math.cos(heading)),angle=projectionHeading(heading),[x,y]=chartPoint(f,p.east,p.north,W,angle);
 assert(Math.abs(x-W/2)<1e-9);assert(Math.abs(y-(W/2-W/10))<1e-9);
 let q=chartPoint(f,p.east,p.north,W,0);assert(Math.abs(Math.hypot(q[0]-W/2,q[1]-W/2)-W/10)<1e-9)
}
const N=chartPoint(f,f.east,f.north+2000,W,0);assert.deepEqual(N,[96,57.6]);assert(Math.ceil(192*Math.SQRT2)>=192*Math.SQRT2);
let coastSamples=0,draws=0,rotations=[],attrs=new Map(),children=[],all=[];
class E extends EventTarget{constructor(tag){super();this.tag=tag;this.els=[];this.attrs=new Map();this.hidden=false;this.textContent='';this.width=0;this.height=0;all.push(this)}setAttribute(k,v){this.attrs.set(k,v);if(k==='width'||k==='height')this[k]=Number(v)}append(...x){this.els.push(...x)}remove(){}getContext(){return{setTransform(){},strokeText(){},measureText(s){return{width:s.length*7}},createImageData:(w,h)=>({data:new Uint8Array(w*h*4)}),putImageData(){},drawImage(){draws++},rotate(x){rotations.push(x)},save(){},restore(){},translate(){},fillText(){},beginPath(){},moveTo(){},lineTo(){},closePath(){},fill(){},stroke(){},setLineDash(){}}}}
globalThis.document={createElement:tag=>new E(tag),body:new E('body')};let stored=new Map();globalThis.localStorage={getItem:k=>stored.get(k),setItem:(k,v)=>stored.set(k,v)};
const state={x:0,z:0,heading:0},fixture=createFlightChart({view:{coastCode(){coastSamples++;return 0}},flight:{airfields:[]},route:()=>null});const buttons=all.filter(e=>e.tag==='button'),canvas=all.find(e=>e.tag==='canvas');
globalThis.devicePixelRatio=2;canvas.clientWidth=131;
fixture.update(state,1000);assert.equal(draws,0);assert.equal(coastSamples,0);
buttons[0].dispatchEvent(new Event('click'));assert.equal(coastSamples,192*192);assert.equal(draws,1);assert.equal(canvas.width,262);
buttons[2].dispatchEvent(new Event('click'));assert.equal(coastSamples,192*192+272*272);assert.equal(draws,2);assert.equal(stored.get('aster-coast-chart-heading-up'),'true');
fixture.update({...state,heading:Math.PI/2},1600);assert.equal(coastSamples,192*192+272*272);assert.equal(draws,3);assert(Math.abs(rotations.at(-1))<1e-12);
fixture.update({...state,heading:Math.PI/3},1800);assert.equal(draws,3,'2 Hz update ceiling');
canvas.clientWidth=200;fixture.update({...state,heading:Math.PI/3},2200);assert.equal(draws,4);assert.equal(canvas.width,384);assert.equal(coastSamples,192*192+272*272,'backing resize must reuse raster');
buttons[1].dispatchEvent(new Event('click'));assert.equal(draws,5);assert.equal(coastSamples,192*192+272*272+227*227);
buttons[0].dispatchEvent(new Event('click'));fixture.update({...state,x:40000},3000);assert.equal(draws,5);assert.equal(coastSamples,192*192+272*272+227*227);
for(const h of [0,Math.PI/2,-Math.PI/2,Math.PI]){const [a,b]=runwayEndpoints({x:125,z:-46,heading:h,runwayLength:800});assert(Math.abs(Math.hypot(a.x-b.x,a.z-b.z)-800)<1e-9)}
assert(Math.abs(airportNavigation({x:0,z:0,heading:0},{x:0,z:-1852}).distanceNm-1)<1e-12);
console.log('PASS projected heading alignment, exact runway length and NM, bounded DPI, cached dense raster, 2 Hz ceiling, hidden no work, heading-only and resize reuse');
