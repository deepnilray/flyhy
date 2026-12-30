import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import * as T from '../source-v19/vendor/three.module.min.js';
import {cockpitComposition,COCKPIT_VIEWS} from '../source-v19/cockpit-view.js';
import {rigidCockpitOffsets,orientRigidCockpit} from '../source-v19/cockpit-camera-rig.js';
import {citationEye} from '../source-v19/citation-cockpit.js';
import {concordeManifest} from '../source-v19/flyhy-assets.js';
const D=Math.PI/180,vec=a=>new T.Vector3(...a),q=(pitch,heading,roll)=>new T.Quaternion().setFromEuler(new T.Euler(pitch*D,-heading*D,roll*D,'YXZ'));
const source=await fs.readFile(new URL('../source-v19/visual.js',import.meta.url),'utf8');assert(source.includes("if(mode==='cockpit'){rigidCockpitOffsets(desired,look,p.quaternion,this.camOffset,this.lookOffset)"));assert(source.includes("if(mode==='cockpit')orientRigidCockpit(this.camera,p.quaternion,target,f.pitch,f.roll)"));
// Extract actual authored shell accessor bounds, not an invented model box.
async function shellBounds(name,meshNames){const b=await fs.readFile(new URL('../public/assets/aircraft/'+name,import.meta.url));const j=JSON.parse(b.subarray(20,20+b.readUInt32LE(12)).toString().trim());const box=new T.Box3();for(const node of j.nodes.filter(n=>meshNames.includes(n.name))){assert(!node.matrix&&!node.translation&&!node.rotation&&!node.scale);for(const primitive of j.meshes[node.mesh].primitives){const a=j.accessors[primitive.attributes.POSITION];box.union(new T.Box3(vec(a.min),vec(a.max)))}}assert(!box.isEmpty());return box;}
const citation=await shellBounds('citationx-cockpit.glb',['static | revetement-cotes.png','static | revetement.png']);
const concorde=await shellBounds('concorde-cockpit-webp.glb',['Cockpit']);
// AC07 local eye/arch checked by existing runway-view-contract.mjs. Conservative
// approved head-seat envelope around both validated cruise/raised eye points.
const prop=new T.Box3(vec([-.41,1.10,-.49]),vec([.41,1.54,.25]));
// Procedural legacy jet's accepted eye is inside its seat, ahead of rear framing;
// the source plane model nose and side rails define the conservative envelope.
const legacyJet=new T.Box3(vec([-.55,.40,-4.16]),vec([.55,.94,-2.90]));
const profiles=[{profile:'prop',bounds:prop,name:'AC07 native/custom (same cockpit)'},{profile:'jet',bounds:citation,sourced:true,eye:citationEye,name:'J12 actual asset'},{profile:'jet',bounds:legacyJet,name:'Legacy jet'},{profile:'concorde',bounds:concorde,eye:concordeManifest.anchors.cockpitEye,name:'Concorde actual asset'}];
const results=[];
for(const a of profiles){let cases=0,oldEscapes=0,maxOldEye=0,maxNewEye=0,maxOldGaze=0,maxNewGaze=0,stableExact=0,maxBodyRotationError=0;
 for(const view of COCKPIT_VIEWS)for(const aspect of [.56,1.77,2.75])for(const [agl,phase,runwayDistance] of [[1.5,'takeoff',100],[95,'airborne',100],[250,'airborne',5000]]){
  const comp=cockpitComposition({...a,view,aspect,agl,phase,runwayDistance}),eye=vec(comp.eye),look=vec(comp.look);assert(a.bounds.containsPoint(eye),`${a.name} ${view} baseline eye not in accepted envelope ${eye.toArray()}`);
  for(const dt of [0,1/120,1/60,1/30,.05]){
   const prior=q(10.89,12,0),oldEye=eye.clone().applyQuaternion(prior),oldLook=look.clone().applyQuaternion(prior),newEye=eye.clone(),newLook=look.clone();
   for(const [pitch,heading,roll] of [[12,12,0],[25,12,45],[-30,15,-60],[55,105,90],[-65,240,-120],[89,359,179],[89,1,-179],[0,12,0],[0,190,0]]){
    const body=q(pitch,heading,roll);oldEye.lerp(eye.clone().applyQuaternion(body),1-Math.exp(-dt*13));oldLook.lerp(look.clone().applyQuaternion(body),1-Math.exp(-dt*6));
    const inv=body.clone().invert(),badEye=oldEye.clone().applyQuaternion(inv),badLook=oldLook.clone().applyQuaternion(inv);
    if(!a.bounds.containsPoint(badEye))oldEscapes++;maxOldEye=Math.max(maxOldEye,badEye.distanceTo(eye));maxOldGaze=Math.max(maxOldGaze,badLook.clone().sub(badEye).angleTo(look.clone().sub(eye))/D);
    rigidCockpitOffsets(eye,look,body,newEye,newLook);const goodEye=newEye.clone().applyQuaternion(inv),goodLook=newLook.clone().applyQuaternion(inv);
    maxNewEye=Math.max(maxNewEye,goodEye.distanceTo(eye));maxNewGaze=Math.max(maxNewGaze,goodLook.clone().sub(goodEye).angleTo(look.clone().sub(eye))/D);
    assert(a.bounds.containsPoint(goodEye));assert(goodEye.distanceTo(eye)<1e-12);assert(goodLook.distanceTo(look)<1e-10);
    const position=vec([120,-30,42]),camera=new T.PerspectiveCamera(comp.fov,aspect,comp.near,65000);camera.position.copy(position).add(newEye);orientRigidCockpit(camera,body,position.clone().add(newLook),pitch*D,roll*D);
    const localCamera=new T.PerspectiveCamera(comp.fov,aspect,comp.near,65000);localCamera.position.copy(eye);localCamera.lookAt(look);const expected=body.clone().multiply(localCamera.quaternion);const angle=expected.angleTo(camera.quaternion);maxBodyRotationError=Math.max(maxBodyRotationError,angle/D);assert(angle<1e-6);
    if(roll===0&&Math.abs(pitch)<=45){const before=new T.PerspectiveCamera(comp.fov,aspect,comp.near,65000);before.position.copy(position).add(eye.clone().applyQuaternion(body));before.up.set(0,1,0);before.lookAt(position.clone().add(look.clone().applyQuaternion(body)));before.rotateZ(0);assert.deepEqual(camera.position.toArray(),before.position.toArray());assert.deepEqual(camera.quaternion.toArray(),before.quaternion.toArray());stableExact++;}
    cases++;
   }
  }
 }
 assert(oldEscapes>0);results.push({aircraft:a.name,cases,oldEscapes,maxOldEye,maxNewEye,maxOldGaze,maxNewGaze,stableExact,maxBodyRotationError,bounds:[a.bounds.min.toArray(),a.bounds.max.toArray()]});
}
console.log(JSON.stringify(results,null,2));
// Actual gameplay generated poses, not just stress fixtures: same original JSBSim
// binary, exact measured terrain and existing custom solver. Drive inputs through
// the production flight adapter; sample visible pose at unequal frame intervals.
const {makeFlightRelease}=await import('../src/adapters/flight-release.js');
const baseURL=new URL('../public/',import.meta.url).href;
Object.defineProperty(globalThis,'document',{value:{baseURI:baseURL},configurable:true});
const originalFetch=globalThis.fetch;globalThis.fetch=async(input,options)=>{const u=new URL(typeof input==='string'?input:input.href??input.url);return u.protocol==='file:'?new Response(await fs.readFile(u)):originalFetch(input,options)};
const flight=makeFlightRelease(),manifest=JSON.parse(await fs.readFile(new URL('data/full-terrain-manifest.json',baseURL),'utf8')),pack=await fs.readFile(new URL('lofoten10m.fdtpack',baseURL));await flight.prepare({manifest,pack:new Blob([pack]),baseURL});
const actual=[];
for(const [aircraft,mode,fdm,profile] of [['prop','accessible',null,profiles[0]],['prop','full',null,profiles[0]],['prop','accessible','jsbsim',profiles[0]],['prop','full','jsbsim',profiles[0]],['jet','accessible',null,profiles[1]],['jet','full',null,profiles[1]],['concorde','accessible',null,profiles[3]]])for(const cadence of ['ordinary','slow']){
 const state=fdm?await flight.spawnAc07({aircraft,mode,fdm,departure:'coast'}):flight.spawn({aircraft,mode,departure:'coast'});const body=()=>new T.Quaternion().setFromEuler(new T.Euler(state.pitch,-state.heading,state.roll,'YXZ'));
 const composition=()=>cockpitComposition({...profile,view:'wide',aspect:1.77,agl:state.y-flight.surfaceHeight(state.x,state.z),phase:state.phase,runwayDistance:Math.min(...flight.airfields.map(a=>Math.hypot(a.x-state.x,a.z-state.z)))});
 let comp=composition(),oldEye=vec(comp.eye).applyQuaternion(body()),oldLook=vec(comp.look).applyQuaternion(body()),newEye=oldEye.clone(),newLook=oldLook.clone(),oldEscapes=0,oldMax=0,newMax=0,oldGazeMax=0,maxRoll=0,maxPitch=0,frames=0,stepsSince=0;
 try{for(let i=0;i<720;i++){const roll=i<180?1:i<360?-1:i<540?1:-1,pitch=i<240?.6:i<480?-.6:.6,rudder=i<360?.8:-.8;
  flight.step(state,{roll,pitch,rudder,throttleSet:.72,weather:'clear',surfaceHeight:flight.surfaceHeight,obstacleTop:()=>-Infinity},1/60);stepsSince++;
  if(state.phase==='crashed'||state.phase==='boundary')break;
  maxRoll=Math.max(maxRoll,Math.abs(state.roll/D));maxPitch=Math.max(maxPitch,Math.abs(state.pitch/D));
  if(stepsSince<(cadence==='slow'?[15,12,15,9][frames%4]:[1,2,3,1][frames%4]))continue;
  const dt=Math.min(.05,stepsSince/60),b=body(),inv=b.clone().invert();stepsSince=0;comp=composition();const e=vec(comp.eye),l=vec(comp.look);
  oldEye.lerp(e.clone().applyQuaternion(b),1-Math.exp(-dt*13));oldLook.lerp(l.clone().applyQuaternion(b),1-Math.exp(-dt*6));
  rigidCockpitOffsets(e,l,b,newEye,newLook);const prev=oldEye.clone().applyQuaternion(inv),next=newEye.clone().applyQuaternion(inv);if(!profile.bounds.containsPoint(prev))oldEscapes++;
  oldMax=Math.max(oldMax,prev.distanceTo(e));oldGazeMax=Math.max(oldGazeMax,oldLook.clone().applyQuaternion(inv).sub(prev).angleTo(l.clone().sub(e))/D);newMax=Math.max(newMax,next.distanceTo(e));assert(profile.bounds.containsPoint(next));assert(next.distanceTo(e)<1e-12);frames++;
 }
 assert(frames>0);actual.push({aircraft,mode,fdm:fdm||'standard',cadence,frames,oldEscapes,oldMax,newMax,oldGazeMax,maxRoll,maxPitch,finalPhase:state.phase});}finally{flight.disposeState(state)}
}
assert(actual.filter(x=>x.cadence==='slow').reduce((n,x)=>n+x.oldEscapes,0)>0,'actual slow browser reproduction');assert(actual.find(x=>x.aircraft==='prop'&&x.fdm==='jsbsim'&&x.mode==='full'&&x.cadence==='slow').oldEscapes>0,'native hard maneuver reproduction');
console.log(JSON.stringify({actualFlightCases:actual},null,2));
