import {f,w,dep,createRuntime} from './native-harness.mjs';
import {createLandingPracticeAssist} from '../../src/core/landing-practice-assist.js';
import assert from 'node:assert/strict';
const a=f.airfields[1],s=f.spawn({aircraft:'prop',mode:'full',departure:a.id}),sn=Math.sin(a.heading),cs=Math.cos(a.heading);
Object.assign(s,{x:a.x-1000*sn,z:a.z+1000*cs,y:f.surfaceHeight(a.x-300*sn,a.z+300*cs)+1.3+700*Math.tan(Math.PI/60),heading:a.heading,phase:'airborne',approachStart:true});
const n=await createRuntime(s,w,dep),ap=createLandingPracticeAssist(f),rows=[];
try{
 assert(ap.toggle(s));let manual={pitch:.5};assert.equal(ap.command(s,manual),manual);assert(!ap.enabled);assert(!ap.toggle(s));ap.reset();assert(ap.toggle(s));
 let sawContact=false,firstContact=null;
 for(let i=0;i<60*120;i++){const cmd=ap.command(s,{});n.step(s,{...f.environmentCommand(s,{weather:'clear'}),...cmd},1/60);if(s.wow&&!sawContact){sawContact=true;firstContact={time:s.time,phase:s.phase}}if(i%60===0)rows.push({time:s.time,phase:s.phase,near:s.near,wow:s.wow,cmd,gs:s.groundSpeed});if(s.phase==='crashed'||sawContact&&s.groundSpeed<.2)break}
 assert(sawContact);assert.equal(s.phase,'landed');assert(s.groundSpeed<.2);assert.equal(s.landingSample.runway,'leknes');
 console.log(JSON.stringify({pass:true,manualOverride:'same tick',restart:'pass',sawContact,firstContact,final:{time:s.time,phase:s.phase,gs:s.groundSpeed,landingSample:s.landingSample,warning:s.warning},rows},null,2));
}finally{n.dispose()}
