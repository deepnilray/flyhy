export const HELLE_POINTS=Object.freeze({
 start:[-95.40,-267.30],
 ingrid:[-98.45,-266.60],
 cargo:[-95.30,-263.80],
 eirik:[-98.50,-259.00]
});
const turn=(a,b)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const angle=(a,b)=>Math.atan2(b[0]-a[0],b[1]-a[1]);
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
export function createGroundMotion({points=HELLE_POINTS,valid=()=>true}={}){
 const state={x:points.start[0],z:points.start[1],yaw:angle(points.start,points.ingrid),pitch:0,bob:0,elapsed:0,collected:false};
 let goal=null,walking=false,held=new Set();
 const pos=()=>[state.x,state.z];
 const obstacle=(x,z)=>['ingrid','cargo','eirik'].some(k=>Math.hypot(x-points[k][0],z-points[k][1])<.80);
 const allowed=(x,z)=>valid(x,z)&&!obstacle(x,z);
 function tick(dt,lookTarget=null,targetPitch=0){
  dt=clamp(dt,0,.08);state.elapsed+=dt;
  let dx=0,dz=0;
  if(goal){const d=dist(pos(),goal);if(d<=1.75){goal=null;}else{const desired=angle(pos(),goal);state.yaw+=clamp(turn(state.yaw,desired),-dt*2.5,dt*2.5);state.pitch+=clamp(-state.pitch,-dt*1.2,dt*1.2);
   const move=Math.min(d-1.75,dt*1.8);dx=(goal[0]-state.x)/d*move;dz=(goal[1]-state.z)/d*move;}}
  else if(held.size){const forward=Number(held.has('forward'))-Number(held.has('back')),right=Number(held.has('right'))-Number(held.has('left'));
   if(held.has('turnL'))state.yaw+=dt*1.7;if(held.has('turnR'))state.yaw-=dt*1.7;
   const n=Math.max(1,Math.hypot(forward,right)),m=1.65*dt/n;
   dx=(Math.sin(state.yaw)*forward-Math.cos(state.yaw)*right)*m;
   dz=(Math.cos(state.yaw)*forward+Math.sin(state.yaw)*right)*m;}
  if((dx||dz)&&allowed(state.x+dx,state.z+dz)){state.x+=dx;state.z+=dz;walking=true;}
  else{walking=false;if(goal&&(dx||dz))goal=null;}
  if(lookTarget&&dist(pos(),lookTarget)>.6){const desired=angle(pos(),lookTarget),delta=turn(state.yaw,desired);state.yaw=Math.abs(delta)<1e-7?desired:state.yaw+clamp(delta,-dt*2,dt*2);state.pitch+=clamp(targetPitch-state.pitch,-dt*1.3,dt*1.3);}
  state.bob=walking?Math.sin(state.elapsed*10)*.022:state.bob*Math.exp(-dt*10);
 }
 return {state,tick,hold(k,on){if(on){goal=null;held.add(k)}else held.delete(k)},release(){held.clear();goal=null;walking=false},go(target){held.clear();goal=target.slice()},look(dx,dy){goal=null;state.yaw+=dx;state.pitch=clamp(state.pitch+dy,-.48,.38)},distance:target=>dist(pos(),target),get walking(){return walking},get moving(){return !!goal||walking}};
}
