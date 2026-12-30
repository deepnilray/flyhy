import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
// Deliberately inject sequential bridge samples at the actual runtime's bridge
// boundary. This isolates contact receipt bookkeeping from aircraft dynamics;
// native FDM flight tests remain separate.
const sourceURL=new URL('../src/fdm/ac07-runtime.js',import.meta.url);
const src=(await readFile(sourceURL,'utf8'))
 .replace("import {createCivilianFdmBridge,makeProjection} from "+"'./ac07-bridge.js';", "const createCivilianFdmBridge=async dep=>dep.fixtureBridge;")
 .replace("'./ac07-assist.js'",JSON.stringify(new URL('./ac07-assist.js',sourceURL).href))
 .replace("'./manual-runway-aid.js'",JSON.stringify(new URL('./manual-runway-aid.js',sourceURL).href))
 .replace("'../data/world-frame.js'",JSON.stringify(new URL('../data/world-frame.js',sourceURL).href));
const {createRuntime}=await import('data:text/javascript;base64,'+Buffer.from(src).toString('base64'));
const dt=1/60, airfield={id:'fixture',name:'Fixture',x:0,z:0,heading:0,runwayLength:900,runwayWidth:30,slope:0};
const world={terrainHeight:()=>10,nearestAirfield:()=>airfield,inAirfield:()=>true,onRunway:x=>Math.abs(x)<=15};
const base={x:0,z:100,y:12,heading:0,pitch:0,roll:0,vx:0,vz:-39,tas:39,ias:39,iasKnots:80,groundSpeed:39,vertical:-1,rpm:2050,alpha:0,phase:'airborne',wow:false,time:0,gear:1,flaps:.5,throttle:.3};
async function run(name,frames){
 const s={...base,physicsMode:'full'}; let i=0;
 const fixtureBridge={initialize:()=>({...base}),step:()=>({...base,...frames[i],time:++i*dt}),dispose(){}};
 const n=await createRuntime(s,world,{fixtureBridge});
 for(const _ of frames){n.step(s,{weather:'clear'},dt);if(s.phase==='crashed')break;}
 n.dispose(); const result={name,phase:s.phase,landings:s.landings,crashes:s.crashes,warning:s.warning,sink:s.landingSample?.sinkRate,contactTime:s.landingSample?.contactTime,receiptTime:s.landingSample?.time};
 console.log(JSON.stringify(result)); return result;
}
const settle=Array.from({length:9},(_,i)=>({wow:true,vertical:0,phase:i===8?'landed':'airborne'}));
const first={wow:true,vertical:0},bounce=vertical=>({wow:false,vertical});
const check=(r,sink,contact)=>{assert.equal(r.phase,'landed');assert.equal(r.landings,1);assert.equal(r.crashes,0);assert.equal(r.sink,sink);assert.equal(r.contactTime,contact*dt);assert(r.receiptTime>=r.contactTime);};
const ordinary=await run('normal-contiguous',settle),soft=await run('soft-bounce',[first,bounce(-2),...settle]),hard=await run('unsafe-second-touch',[first,bounce(-8),...settle]),go=await run('go-around-reapproach',[first,...Array.from({length:120},(_,i)=>bounce(i===119?-1.5:1)),...settle]);
check(ordinary,1,1);check(soft,2,3);assert.equal(hard.phase,'crashed');assert.equal(hard.warning,'SORTIE ENDED · UNSAFE RUNWAY CONTACT');assert.equal(hard.landings,0);check(go,1.5,122);
const wrongHeading=await run('unsafe-heading-second-touch',[first,bounce(-1),{...settle[0],heading:Math.PI/4},...settle.slice(1)]);
const offPavement=await run('off-pavement-second-touch',[first,bounce(-1),{...settle[0],x:20},...settle.slice(1)]);
const firstHard=await run('unsafe-first-touch',[bounce(-8),...settle]);
for(const r of [wrongHeading,offPavement,firstHard]){assert.equal(r.phase,'crashed');assert.equal(r.warning,'SORTIE ENDED · UNSAFE RUNWAY CONTACT');assert.equal(r.landings,0);}
console.log('PASS: contiguous, soft bounce, rejected unsafe sink/heading/pavement/first touch, fresh go-around receipt');
