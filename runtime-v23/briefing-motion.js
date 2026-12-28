// The world is Y-up. Local +Z is the front of the performer.
// World-space walking, eyelines and the camera share one timeline.
const sat=x=>Math.min(1,Math.max(0,x));
function ease(x){x=sat(x);return x*x*(3-2*x)}
const lerp=(a,b,w)=>a+(b-a)*w;
const angle=a=>Math.atan2(Math.sin(a),Math.cos(a));
const eyeHeight={pilot:1.655,instructor:1.60,mechanic:1.62,crew:1.57,traveler:1.635};

export function stage(cast,marks,step,apron,valid,clock,quality,active,context,camera,Vector){
 const frame=new Map();
 for(const person of cast){
  const role=person.role,mark=marks.get(role);
  const walk=active&&!person.holdFallback&&person.rocketbox&&quality!=='low'?step(role,mark,clock,apron,valid):null;
  let x=walk?.xx??mark.x,z=walk?.zz??mark.z;
  if(!valid(x,z)||!Number.isFinite(apron.at(x,z))){x=person.x;z=person.z}
  frame.set(role,{x,z,walk,heading:person.heading,lookAt:null,mark});
 }
 for(const [role,actor] of frame){
  const {mark,x,z,walk}=actor,other=frame.get(mark.partner);
  if(!active||!other)continue;
  const eye=new Vector(other.x,apron.at(other.x,other.z)+(eyeHeight[mark.partner]??1.58),other.z);
  // Keep the stance direction fixed when a partner walks past. The head,
  // chest and eyes track the moving target instead of spinning both shoes.
  const resting=Math.atan2(other.mark.x-mark.x,other.mark.z-mark.z)+(role==='traveler'?.13:.06);
  actor.heading=resting;
  if(walk){
   const turn=ease(walk.turn);
   walk.delta=angle(resting-walk.heading);
   actor.heading=walk.heading+walk.delta*turn;
   // Look down the path on entry, then acquire the partner before stopping.
   const lead=ease((walk.u-.46)/.50);
   const aim=actor.heading+angle(Math.atan2(eye.x-x,eye.z-z)-actor.heading)*(.22+.78*lead);
   eye.set(x+2*Math.sin(aim),lerp(apron.at(x,z)+eyeHeight[role]-.11,eye.y,lead),z+2*Math.cos(aim));
  }
  if(context.addressPlayer&&context.speaker===role){
   const w=ease((context.elapsed-.16)/.74);
   eye.lerp(new Vector(camera.x-.22,camera.y-.035,camera.z+.04),w);
  }
  actor.lookAt=eye;
 }
 return frame;
}

// Delay the chest relative to the eyes. Every frame is a fresh evaluation
// from bind pose, so there is no integration error or frame-rate dependency.
export function upperBody(rawYaw,walking,elapsed,toPlayer){
 const reach=walking?.u!=null?ease((walking.u-.58)/.40):1;
 const follow=toPlayer?ease((elapsed-.28)/.82):1;
 return Math.min(.42,Math.max(-.42,rawYaw*.44))*reach*follow;
}

// Text-driven mouth opening and emphasis. The times are local to each cue.
// These are an approximation for silent subtitles, not audio alignment.
const beats=new Map();
export function delivery(line,t,duration){
 if(!line||duration<=0)return null;
 const key=duration+'|'+line;
 if(!beats.has(key)){
  const pulses=[];let cursor=0;
  for(const token of line.toLowerCase().match(/[a-zøæå’']+|[,.;?!—]/g)||[]){
   if(/^[,.;?!—]/.test(token)){cursor+=token===','?.68:1.17;continue}
   const vowels=token.match(/[aeiouyøæå]+/g)||['e'];
   const closed=/^[pbm]/.test(token);
   if(closed)cursor+=.18;
   for(const [n,vowel] of vowels.entries()){
    const width=.68+Math.min(.46,token.length*.047);
    const force=(/[aoæå]/.test(vowel)?.96:.7)*(n===0?1:.79);
    pulses.push({middle:cursor+width*.46,width,force,round:/[ou]/.test(vowel)});
    cursor+=width;
   }
   cursor+=.14;
  }
  if(beats.size>=64)beats.clear();
  beats.set(key,{pulses,cursor});
 }
 const {pulses,cursor}=beats.get(key),at=(t-.16)/Math.max(.3,duration-.43)*cursor;
 let jaw=0,wide=0,stress=0;
 for(const p of pulses){
  const d=(at-p.middle)/p.width,amount=p.force*ease(1-Math.abs(d)/.61);
  jaw=Math.max(jaw,amount);
  wide=Math.max(wide,amount*(p.round?.32:1));
  stress=Math.max(stress,p.force*ease(1-Math.abs(d+.50)/1.58));
 }
 return {jaw,wide,stress};
}

// Opening two-shot follows the arrival. The second shot stays on the
// mechanic's side of the axis. The last shot is a close address.
const moves=[
 [[-97.1,1.40,-273.15,-100.28,1.01,-268.14,33],[-99.66,1.55,-270.87,-99.38,1.24,-267.12,32]],
 [[-98.48,1.52,-263.64,-99.10,1.24,-259.46,32],[-99.75,1.55,-262.51,-98.90,1.34,-259.30,32]],
 [[-99.59,1.62,-269.58,-98.51,1.37,-266.64,31],[-99.31,1.61,-269.12,-98.44,1.40,-266.61,29]]
];
export function direct(camera,position,target,shot,time,apron,valid,fallback){
 const [start,end]=moves[shot],narrow=sat((1.4-camera.aspect)/.78);
 const progress=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches?.5:ease(time);
 let [x,y,z,tx,ty,tz,fov]=start.map((a,i)=>lerp(a,end[i],progress));
 // In narrow layouts centre the speaker before the pair exceeds the frame.
 const bias=shot===2?0:narrow*.91;
 tx=lerp(tx,shot===0?-98.45:-98.50,bias);tz=lerp(tz,shot===0?-266.60:-259,bias);
 if(!valid(x,z)||!valid(tx,tz)||![apron.at(x,z),apron.at(tx,tz)].every(Number.isFinite)){
  [x,y,z]=fallback.offset;[tx,ty,tz]=fallback.target;fov=fallback.fov;
 }
 position.set(x,apron.at(x,z)+y,z);target.set(tx,apron.at(tx,tz)+ty,tz);
 camera.fov=Math.min(70,fov+narrow*18);
 camera.position.copy(position);camera.up.set(0,1,0);camera.lookAt(target);camera.updateProjectionMatrix();
}

// During a cold start a GLB can finish partway through a walk. Only begin
// blocking after the cast has settled, then hold the chosen detail per role.
export function arrival(){
 let waiting=false,deadline=0;
 function begin(company,panel,advance){
  for(const actor of company.cast)actor.holdFallback=false;
  const roster=company.rocketbox;
  waiting=!!roster&&roster.ready+roster.failed.length<4;
  if(waiting){
   deadline=performance.now()+12000;
   panel.setAttribute('aria-busy','true');
   panel.querySelector('[data-who]').textContent='Preparing the apron';
   panel.querySelector('[data-line]').textContent='Loading the ground crew…';
   advance.disabled=true;
  }
 }
 function ready(company,panel,advance,refresh){
  if(!waiting)return true;
  const roster=company.rocketbox;
  if(roster.ready+roster.failed.length<4&&performance.now()<deadline)return false;
  for(const actor of company.cast)actor.holdFallback=!actor.rocketbox;
  waiting=false;panel.removeAttribute('aria-busy');advance.disabled=false;refresh();
  return true;
 }
 return {begin,ready,get waiting(){return waiting}};
}
