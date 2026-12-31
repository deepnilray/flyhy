import assert from 'node:assert/strict';
import {makeFlightRelease} from '../src/adapters/flight-release.js';
import {createConcordeControls} from '../src/core/concorde-controls.js';
import {toWorld} from '../src/data/world-frame.js';
import {readFile} from 'node:fs/promises';
const dt=1/60,D=180/Math.PI,ctrl=createConcordeControls(),base={aircraft:'concorde',phase:'airborne'};
const direct={roll:-.6,pitch:.8,rudder:.3,throttleSet:.7,brake:false,trim:0};
for(const s of [{...base,aircraft:'prop'},{...base,aircraft:'jet'},{...base,physicsMode:'full'},{...base,phase:'crashed'}])assert.equal(ctrl(s,direct,dt),direct);
const state={...base};let c;
for(let i=0;i<180;i++)c=ctrl(state,{...direct,roll:-1,pitch:1},dt);
assert.equal(c.roll,-1);assert.equal(c.pitch,1);assert.equal(c.rudder,.3);assert.equal(c.throttleSet,.7);
for(let i=0;i<60;i++)c=ctrl(state,{roll:0,pitch:0},dt);
assert.equal(c.roll,0);assert.equal(c.pitch,0);
const f=makeFlightRelease();await f.prepare({manifest:JSON.parse(await readFile('./public/data/full-terrain-manifest.json')),pack:new Blob([await readFile('./public/lofoten10m.fdtpack')]),baseURL:'file:///unused/'});
const step=(s,c={})=>f.step(s,{...c,weather:'clear',surfaceHeight:f.surfaceHeight},dt);
for(const dep of ['airport','leknes']){const s=f.spawn({departure:dep,aircraft:'concorde',mode:'accessible'});assert.equal(s.phase,'airborne');assert(s.departureAdjusted);}
for(const dep of ['coast','high','cruise']){
 for(const [name,command] of [['bank',{roll:-1}],['pitch-up',{pitch:1}],['pitch-down',{pitch:-1}],['neutral',{}],['trim-up',{trim:1}]]){
  const s=f.spawn({departure:dep,aircraft:'concorde',mode:'accessible'}),init={pitch:s.pitch,y:s.y,throttle:s.throttle};
  let maxBank=0,maxPitchDelta=0,maxVertical=0;
  for(let i=0;i<60*12;i++){const t=i/60,active=t>=1&&t<(name==='trim-up'?4:2);step(s,active?command:{});maxBank=Math.max(maxBank,Math.abs(s.roll*D));maxPitchDelta=Math.max(maxPitchDelta,Math.abs((s.pitch-init.pitch)*D));maxVertical=Math.max(maxVertical,Math.abs(s.vertical));}
  assert.equal(s.phase,'airborne');assert.equal(s.throttle,init.throttle);
  if(name==='bank')assert(maxBank>10&&maxBank<18&&Math.abs(s.roll*D)<1);
  if(name.startsWith('pitch'))assert(maxPitchDelta>4&&maxPitchDelta<7&&maxVertical>2&&maxVertical<6.5);
  if(name==='neutral')assert(Math.abs(s.y-init.y)<.1&&maxBank<.01);
  if(name==='trim-up'){assert(Math.abs(s.trimNorm-.15)<1e-6);assert(s.y-init.y>15);for(let i=0;i<180;i++)step(s,{trim:-1});assert(Math.abs(s.trimNorm)<1e-6);}
  console.log(JSON.stringify({dep,name,maxBank,maxPitchDelta,maxVertical,altitude:s.y-init.y,phase:s.phase}));
 }
}
for(const east of [491000,494000,496000]){
 const s=f.spawn({departure:'coast',aircraft:'concorde',mode:'accessible'}),p=toWorld(east,7567000),q=toWorld(east+1,7567000);
 Object.assign(s,p,{heading:Math.atan2(q.x-p.x,-(q.z-p.z))});let maxBank=0;
 for(let i=0;i<300;i++){step(s);maxBank=Math.max(maxBank,Math.abs(s.roll));}
 assert(maxBank<1e-10);assert(s.boundaryWarning);assert.match(s.warning,/ATC/);if(east===496000)assert(s.boundaryLimited);
}
const stall=f.spawn({departure:'coast',aircraft:'concorde',mode:'accessible'});stall.speed=75;for(let i=0;i<3;i++)step(stall,{pitch:1});assert(stall.stall);
console.log('PASS deliberate full control, trim independent, no automatic boundary bank, collision/low-energy warnings retained, airborne-only starts.');
