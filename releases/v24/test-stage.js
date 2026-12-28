import {makeCast,makeIntro,makeApron,Camera,airport,Vector} from '../../runtime-v23/rig-qa.mjs';
import {E as height,c as init} from '../../runtime-v23/world.js';
import {terrainManifest} from '../v23/terrain-pack-source.js';
const check=(ok,label)=>{if(!ok)throw Error(label)};
await init({manifest:terrainManifest,baseURL:new URL('../../',location.href).href});
const apron=makeApron(height);
const original=location.href;history.replaceState(null,"",new URL("../../",location.href));
const company=makeCast(airport,{apron});
history.replaceState(null,"",original);
for(let n=0;n<240&&company.rocketbox.ready<4;n++)await new Promise(r=>setTimeout(r,50));
check(company.rocketbox.ready===4,'Cast unavailable');
const camera=new Camera(52,location.search.includes("portrait")?9/16:16/9,.1,500),renderer={render(){}};
const intro=makeIntro({apron,getCast:()=>company});
// Simulate a late asset before evaluating the real 18 second scene.
company.rocketbox.ready=3;
check(intro.play(),'Cold start failed');
for(let i=0;i<80;i++)intro.frame(.1,camera,renderer,null,'medium');
check(intro.index===0&&document.querySelector('[data-next]').disabled,'Clock ran before assets were ready');
document.querySelector('[data-skip]').click();
check(!intro.active&&camera.fov===52,'Skip during load failed');
check(intro.play(),'Intro failed to start');
company.rocketbox.ready=4;
const stats={frames:0,minActorSpacing:1e5,minimumGap:1e5,stationaryTurn:0,maximumYawStep:0,peak:'',maxFootJump:0,shots:[0,0,0],framing:[],mouth:{}};
const old=new Map(),pairs=new Map();
for(let frame=0;frame<555&&intro.active;frame++){
 intro.frame(1/30,camera,renderer,null,'medium');
 if(!intro.active)break;
 camera.updateMatrixWorld(true);stats.frames++;stats.shots[intro.index]++;
 stats.minimumGap=Math.min(stats.minimumGap,company.grounding.info().lowestGap);
 for(const a of company.cast){
  const p=a.root.position;
  check(Number.isFinite(p.x+p.y+p.z+apron.at(p.x,p.z)),a.role+' left apron');
  for(const b of company.cast)if(a!==b)stats.minActorSpacing=Math.min(stats.minActorSpacing,p.distanceTo(b.root.position));
  const q=a.root.quaternion;
  if(old.has(a)){
   const delta=q.angleTo(old.get(a))*180/Math.PI;
   if(delta>stats.maximumYawStep){stats.maximumYawStep=delta;stats.peak=a.role+' '+frame}
   if(['instructor','crew'].includes(a.role))stats.stationaryTurn=Math.max(stats.stationaryTurn,delta);
  }
  old.set(a,q.clone());
  if(!a.rocketbox)continue;
  check(a.rocketbox.root.visible,a.role+" switched to fallback during briefing");
  const speaker=a.role===(intro.index===1?'mechanic':'instructor');
  a.rocketbox.root.traverse(node=>{
   if(node.morphTargetDictionary&&speaker){
    for(const [name,i] of Object.entries(node.morphTargetDictionary))if(name.endsWith('JawOpen'))stats.mouth[a.role]=Math.max(stats.mouth[a.role]||0,node.morphTargetInfluences[i]);
   }
   if(node.name==='Bip01Head'||node.name==='Bip01_Head'||node.name==='Bip01 Head'){
    if(!speaker)return;
    const v=node.getWorldPosition(new Vector()).project(camera);
    const f=stats.framing[intro.index]??={x:0,y:0};
    f.x=Math.max(f.x,Math.abs(v.x));f.y=Math.max(f.y,Math.abs(v.y));
   }
   if(!node.isBone||!/[LR]Foot$/.test(node.name.replace(/[^a-zA-Z0-9]/g,'')))return;
   const pos=node.getWorldPosition(new Vector());
   if(pairs.has(node))stats.maxFootJump=Math.max(stats.maxFootJump,pos.distanceTo(pairs.get(node)));
   pairs.set(node,pos);
  })
 }
}
const output=document.querySelector('pre');output.textContent+=JSON.stringify(stats)+'\n';
check(stats.shots.every(n=>n>150)&&stats.frames>=535,'Incomplete scene');
check(stats.minActorSpacing>.75&&stats.minimumGap>-.005,'Contact or clearance failure');
check(stats.maximumYawStep<10&&stats.stationaryTurn<.05,'Unplanted turn');
check(stats.framing.length===3&&stats.framing.every(v=>v.x<.95&&v.y<.95),'Speaker outside frame');
check(stats.mouth.instructor>.15&&stats.mouth.mechanic>.15,'Missing face cues');
check(!intro.active&&camera.fov===52,'Camera not restored');
check(intro.play(),'Replay did not start');intro.frame(.02,camera,renderer,null,'medium');
document.querySelector('[data-next]').click();check(intro.index===1,'Advance failed');
document.querySelector('[data-skip]').click();check(!intro.active&&camera.fov===52,'Skip failed');
output.textContent+='PASS';
