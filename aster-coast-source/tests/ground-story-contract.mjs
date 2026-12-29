import assert from 'node:assert/strict';
import {createGroundMotion,HELLE_POINTS} from '../src/story/ground-motion.js';
import {createFlightSoundState,flightSoundFrame} from '../source-v19/flight-audio.js';
const motion=createGroundMotion({valid:(x,z)=>x>-100&&x<-94&&z>-270&&z<-257});
for(const name of ['ingrid','cargo','eirik']){
 const p=HELLE_POINTS[name];motion.go(p);
 for(let i=0;i<600&&motion.distance(p)>1.76;i++)motion.tick(1/60);
 assert.ok(motion.distance(p)<=1.76&&motion.distance(p)>=1.74,name+' should be reached without overlapping a character or prop');
 motion.release();
}
const before={...motion.state};motion.hold('forward',true);motion.tick(2);motion.release();
 assert.ok(Math.hypot(motion.state.x-before.x,motion.state.z-before.z)<=.133,'oversized interval bounded');
const immobile=createGroundMotion({valid:()=>false});
 immobile.go(HELLE_POINTS.ingrid);for(let i=0;i<120;i++)immobile.tick(1/60);
 assert.equal(immobile.state.x,HELLE_POINTS.start[0]);assert.equal(immobile.state.z,HELLE_POINTS.start[1]);assert.equal(immobile.moving,false);
const manual=createGroundMotion();
 manual.state.yaw=0;manual.hold('right',true);manual.tick(.05);manual.release();assert.ok(manual.state.x<HELLE_POINTS.start[0],'right matches camera +z view');
 manual.hold('turnR',true);manual.tick(.05);manual.release();assert.ok(manual.state.yaw<0);
const sound=createFlightSoundState(),f={aircraft:'prop',phase:'parked',rpm:850,speed:0,time:0,y:9};
const frame=flightSoundFrame(sound,f,{active:true,dt:.05,storyGround:{walking:true}});
 assert.ok(frame.active&&frame.windGain>0&&frame.propGain===0&&frame.jetFanGain===0&&frame.events.some(e=>e.type==='footstep'));
 let later=flightSoundFrame(sound,f,{active:true,dt:.05,storyGround:{walking:false}});assert.ok(!later.events.length);
 later=flightSoundFrame(sound,f,{active:true,dt:.05});assert.ok(later.propGain>0&&!later.events.some(e=>e.type==='footstep'));
 console.log('PASS bounded movement, three reachable targets, safe refusal, camera-relative steering, footsteps and exterior ambience, no flight-audio leakage');
