import {build,createWalker,plan,makeApron,marks,Registry,cast,story} from '../../runtime-v23/rig-qa.mjs';
import {E as height,c as init} from '../../runtime-v23/world.js';
import {terrainManifest} from './terrain-pack-source.js';
const baseURL=new URL('../../',location.href).href;
await init({manifest:terrainManifest,baseURL});
const apron=makeApron(height),manifest={...cast,...story},reg=new Registry({manifest,baseURL});
for(const role of Object.keys(manifest)){
 await reg.load(role);
 const mark=marks[role]??marks.pilot,partner=marks[mark.partner],yaw=Math.atan2(partner.x-mark.x,partner.z-mark.z)+(role==='traveler'?.13:.06);
 const vis=build(reg,role),actor=new vis.root.constructor();actor.add(vis.root);
 const walker=createWalker(vis.root,vis.footProbes,actor,role);
 const bones={};actor.traverse(b=>{if(b.isBone)bones[b.name.replace(/[^a-zA-Z0-9]/g,'')]=b});
 let range={},last={},max=0,peak='',drift=0,prev={},walkFrames=0;
 for(let i=0;i<=210;i++){
  let t=i/30,walk=plan(role,mark,t,apron,(x,z)=>Number.isFinite(apron.at(x,z)));
  let head=yaw;if(walk){walkFrames++;walk.delta=Math.atan2(Math.sin(yaw-walk.heading),Math.cos(yaw-walk.heading));head=walk.heading+walk.delta*walk.turn**2*(3-2*walk.turn)}
  const x=walk?.xx??mark.x,z=walk?.zz??mark.z,y=apron.at(x,z);
  actor.position.set(x,y+.01,z);actor.rotation.y=head;actor.updateMatrixWorld(true);
  vis.update(t,{walk,speaking:t>4.35,listening:t<=4.35,cueTime:t>4.35?t-4.35:t,secs:2.65});let state=walker.update(walk);
  for(const side of ['L','R']){
   const foot=state?.feet[side],old=prev[side];
   if(foot?.plant&&walk.turn===0){if(old)drift=Math.max(drift,Math.hypot(old[0]-foot.position[0],old[2]-foot.position[2]));prev[side]=foot.position}else prev[side]=null;
   for(let limb of ['UpperArm','Forearm','Hand','Thigh','Calf','Foot']){
    let k=side+limb,q=bones['Bip01'+k].quaternion;
    const step=last[k]?.angleTo(q)*180/Math.PI||0;
    if(step>max){max=step;peak=k+' '+i}
    last[k]=q.clone();range[k]??={initial:q.clone(),range:0};
    range[k].range=Math.max(range[k].range,range[k].initial.angleTo(q)*180/Math.PI)
   }
  }
 }
 const record={role,walkFrames,peak,max,drift,armRange:[range.LUpperArm.range,range.RUpperArm.range]};
 document.querySelector('pre').textContent+=JSON.stringify(record)+'\n';
 if(!(max<18 && drift<.001 && Math.min(...record.armRange)>3))throw Error('Out of range on '+role);
 if(['pilot','mechanic','traveler'].includes(role)&&walkFrames<75)throw Error('No walk on '+role);
}
if(Object.keys(manifest).length!==8)throw Error('Expected eight cast members');
document.querySelector('pre').textContent+='PASS';
