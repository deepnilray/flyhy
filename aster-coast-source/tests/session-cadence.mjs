import assert from 'node:assert/strict';
import {createSession} from '../src/core/session.js';

const listeners=()=>({addEventListener(){},removeEventListener(){}});
let now=0,queue,nextId=0;
Object.defineProperty(globalThis,'performance',{configurable:true,value:{now:()=>now}});
globalThis.document={...listeners(),hidden:false};
globalThis.window=listeners();
globalThis.requestAnimationFrame=fn=>{let id=++nextId;queue.set(id,fn);return id};
globalThis.cancelAnimationFrame=id=>queue.delete(id);

function rig(){
 now=0;queue=new Map();let steps=0,huds=0;const draws=[],advisories=[];
 const state={phase:'airborne',time:0,aircraft:'prop',physicsMode:'full',x:0,y:100,z:0,near:100};
 const session=createSession({initialState:state,input:{read:()=>({}),releaseAll(){},dispose(){}},
   flight:{step(s,c,dt){steps++;s.time+=dt;s.x+=dt},instruments(){return{}},terrainInfo(){}},
   view:{draw(){draws.push(now)},info(){},dispose(){}},
   hud:{update(){huds++},setRunning(){}},onStep(s,t){advisories.push(t)}})
 function frame(ms){now=ms;const pending=[...queue.values()];queue.clear();assert.equal(pending.length,1);pending[0](ms)}
 return {session,frame,draws,advisories,get counts(){return {steps,huds}}}
}
for(const hz of [60,90,120]){
 const r=rig();r.session.start();for(let n=0;n<hz*10;n++)r.frame(n*1000/hz);
 console.log(hz+'Hz:',r.draws.length+' draws',r.counts.steps+' physics ticks',r.counts.huds+' HUD updates');
 assert.equal(r.draws.length,300);assert.equal(r.counts.steps,Math.floor((hz*10-1)*60/hz+1e-7));
 assert.equal(r.counts.huds,hz*10);assert.equal(r.advisories.length,r.counts.steps);
 for(let i=1;i<r.draws.length;i++)assert.ok(Math.abs(r.draws[i]-r.draws[i-1]-1000/30)<1e-6);
 r.session.dispose();
}
{
 const r=rig();r.session.start();
 for(let n=0;n<600;n++)r.frame(n*1000/60+Math.sin(n*1.3)*0.7);
 assert.ok(r.draws.length>=299&&r.draws.length<=300);console.log('60Hz jitter:',r.draws.length+' draws');
 r.frame(12000);const after=r.draws.length;r.frame(12016);assert.equal(r.draws.length,after);r.frame(12034);assert.equal(r.draws.length,after+1);
 r.session.togglePause();r.frame(12050);const paused=r.draws.length,stepPaused=r.counts.steps;
 r.frame(12100);r.frame(12300);assert.equal(r.draws.length,paused);assert.equal(r.counts.steps,stepPaused);
 r.session.togglePause();r.frame(12316);assert.equal(r.draws.length,paused+1);
 assert.equal(r.counts.steps,stepPaused);r.frame(12333);assert.ok(r.counts.steps>stepPaused);
 r.session.dispose();console.log('stall and pause/resume: PASS')
}
