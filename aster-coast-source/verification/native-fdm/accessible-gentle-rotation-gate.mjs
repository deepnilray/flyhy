import assert from 'node:assert/strict';
import {f,w,dep,createRuntime} from './native-harness.mjs';
import {readFile,writeFile} from 'node:fs/promises';
const runtimeURL=new URL('../../src/fdm/ac07-runtime.js',import.meta.url),assistURL=new URL('./ac07-assist.js',runtimeURL);
const candidate=await readFile(assistURL,'utf8');
const baseline=candidate.replace(/const pull=stick>0&&s\.iasKnots>55.*?;\n   const wanted=clamp\(base\+\(s\.iasKnots>55\?\.15:\.05\)\*pull,\.02,\.25\);/s,'const wanted=clamp(base+(s.iasKnots>55?.15:.05)*stick,.02,.25);');
assert.notEqual(baseline,candidate);
const source=(await readFile(runtimeURL,'utf8')).replace("'./ac07-bridge.js'",JSON.stringify(new URL('./ac07-bridge.js',runtimeURL).href)).replace("'./free-field-contact.js'",JSON.stringify(new URL('./free-field-contact.js',runtimeURL).href)).replace("'../data/world-frame.js'",JSON.stringify(new URL('../data/world-frame.js',runtimeURL).href));
const url='data:text/javascript;base64,'+Buffer.from(baseline).toString('base64');
const baselineFactory=(await import('data:text/javascript;base64,'+Buffer.from(source.replace("'./ac07-assist.js'",JSON.stringify(url))).toString('base64'))).createRuntime;
const all=[],D=180/Math.PI,wrap=x=>Math.atan2(Math.sin(x),Math.cos(x));
async function run(variant,departure,weather,pull){
 const nFactory=variant==='baseline'?baselineFactory:createRuntime;
 const s=f.spawn({aircraft:'prop',mode:'accessible',departure});s.physicsMode='accessible';const n=await nFactory(s,w,dep),a=departure==='airport'?w.helle:w.leknes,co=Math.cos(a.heading),sn=Math.sin(a.heading),h=s.heading;
 const snap=()=>({t:s.time,phase:s.phase,cross:(s.x-a.x)*co+(s.z-a.z)*sn,along:-(s.x-a.x)*sn+(s.z-a.z)*co,ias:s.iasKnots,alt:s.near,pitch:s.pitch*D,heading:wrap(s.heading-h)*D,track:wrap(s.track-h)*D,warning:s.warning});
 let air=null,max=0,trace=[];
 for(let k=0;k<60*(pull===0?15:75);k++){n.step(s,{pitch:s.iasKnots>=55&&!air?pull:0,roll:0,rudder:0,throttleSet:1,...f.environmentCommand(s,{weather})},1/60);const row=snap();
  if(k%60===0)trace.push(row);if(!air)max=Math.max(max,Math.abs(row.cross));if(!air&&s.phase==='airborne')air=row;if(s.phase==='crashed'||air&&s.time-air.t>=18)break}
 const r={variant,departure,weather,pull,air,maxGround:max,pavedMargin:air?a.runwayLength*.5-Math.abs(air.along):null,final:snap(),trace};all.push(r);console.log(JSON.stringify({...r,trace:undefined}));n.dispose();return {...r,variant:null};
}
for(const departure of ['airport','leknes'])for(const weather of ['clear','overcast','rain','maritime'])for(const pull of [0,.35,.85]){
 const before=await run('baseline',departure,weather,pull),after=await run('candidate',departure,weather,pull);
 if(pull===0||pull===.85)assert.deepEqual(after,before);
 if(pull===.35){assert.equal(after.final.phase,'airborne');assert(after.air);assert(after.pavedMargin>15);assert(after.final.alt>35);assert(Math.abs(after.air.cross)<19)}
}
const old=all.find(s=>s.variant==='baseline'&&s.departure==='leknes'&&s.weather==='maritime'&&s.pull===.35);assert.equal(old.final.phase,'crashed');
await writeFile(new URL('./accessible-gentle-rotation-gate-results.json',import.meta.url),JSON.stringify(all,null,2)+'\n');console.log('PASS: gentle-pull cases eight of eight, zero and strong pull all eight dense sampled traces exact');
