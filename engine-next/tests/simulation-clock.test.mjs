import assert from 'node:assert/strict';
import {SimulationClock,interpolatePose} from '../src/core/clock.js';
import {pathToFileURL} from 'node:url';
const modulePath=process.argv[2];
const model=modulePath?await import(pathToFileURL(modulePath)):null;
const cfg = {
  step(s,c,dt){s.x+=c.v*dt;s.y+=dt;s.time+=dt;s.roll+=.2*dt;},
  state:{x:0,y:150,z:0,heading:0,roll:0,pitch:0,near:150,time:0,phase:'airborne'},
  readCommand:(tick)=>({v:tick%3===0?2:1})
};
function run(hz,actual=false){
 const state=actual?model.N('coast','prop','full'):structuredClone(cfg.state);
 const clock=new SimulationClock(actual?{
  step:model.P,state,
  readCommand:tick=>({roll:tick<120?.1:0,pitch:.04,throttleSet:.65,wind:{x:0,y:0,z:0}})
 }: {...cfg,state});
 clock.advance(0);
 for(let i=1;i<=hz*10;i++)clock.advance(i*1000/hz);
 assert.equal(clock.tick,600);assert.ok(clock.dropped<1e-8);
 return state;
}
const baseline=run(60);
for(const hz of [24,30,45,90,120,144,165])assert.deepEqual(run(hz),baseline,`render cadence ${hz}`);
if(model){const ref=run(60,true);
 for(const hz of [24,30,45,90,120,144])assert.deepEqual(run(hz,true),ref,`actual flight cadence ${hz}`);
 console.log('Actual civilian solver: 7 render cadences / 600 steps each, exact state equality');}
const c=new SimulationClock({...cfg,state:structuredClone(cfg.state)});
c.advance(0);c.advance(10_000);assert.equal(c.tick,15);assert.ok(c.telemetry().totalDroppedSeconds>9.74);
c.setPaused(true,10_000);c.advance(90_000);assert.equal(c.tick,15);
c.setPaused(false,90_000);c.advance(90_100);assert.equal(c.tick,21);
c.advance(90_050);assert.equal(c.tick,21);
c.advance(90_200);assert.equal(c.tick,27);
c.reset(90_200,structuredClone(cfg.state));assert.equal(c.tick,0);
const d=Math.PI/180,prior={phase:'airborne',heading:179*d,roll:179*d,x:0,y:100,near:100};
const next={...prior,heading:-179*d,roll:-179*d,x:2,y:102};
const pose=interpolatePose(prior,next,.5);
assert.equal(pose.x,1);assert.equal(pose.y,101);assert.ok(Math.abs(pose.roll-Math.PI)<1e-12);assert.ok(Math.abs(pose.heading-Math.PI)<1e-12);
assert.equal(interpolatePose(prior,{...next,phase:'landed'},.5).phase,'landed');
assert.equal(interpolatePose(prior,next,.5,()=>false),next);
assert.equal(interpolatePose(prior,{...next,phase:'crashed'},.5).phase,'crashed');
console.log('PASS deterministic cadence, lag cap, pause/resume, reset, backwards timestamp, angle seam, discrete transition, surface-gated pose');
