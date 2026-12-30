// Optional **ground-only** civilian game aid; explicitly selected by the
// player. Never supplies throttle, bank, pitch, trim, brakes, pose or route.
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
const wrap=x=>Math.atan2(Math.sin(x),Math.cos(x));
export function makeManualRunwayAid(world){
 let runway=null,finished=false;
 return (s,command)=>{
  if(finished||s.departed||s.phase==='airborne'||s.phase==='landed'||s.phase==='crashed'){finished=true;return {command,active:false}}
  if(!['parked','taxi','takeoff'].includes(s.phase))return {command,active:false};
  if(!runway){
   const a=world.nearestAirfield(s.x,s.z);
   if(!a||!world.onRunway(s.x,s.z,0))return {command,active:false};
   const h=a.heading+(Math.abs(wrap(s.heading-a.heading))>Math.PI/2?Math.PI:0);
   if(Math.abs(wrap(s.heading-h))>Math.PI/12)return {command,active:false};
   runway={x:a.x,z:a.z,h,cos:Math.cos(h),sin:Math.sin(h),length:a.runwayLength,width:a.runwayWidth};
  }
  const a=runway,off=(s.x-a.x)*a.cos+(s.z-a.z)*a.sin,along=-(s.x-a.x)*a.sin+(s.z-a.z)*a.cos;
  if(Math.abs(off)>a.width*.5||Math.abs(along)>a.length*.5||Math.abs(wrap(s.heading-a.h))>Math.PI/4)return {command,active:false};
  // Even a short digital pedal tap overrides aid: 1.8/60 = .03.
  if(Math.abs(Number(command.rudder)||0)>.015||Math.max(Number(command.brake)||0,Number(command.leftBrake)||0,Number(command.rightBrake)||0)>.05)return {command,active:false};
  const lateral=(Number(s.vx)||0)*a.cos+(Number(s.vz)||0)*a.sin;
  const course=a.h-clamp(Math.atan2(off,Math.max(5,(Number(s.groundSpeed)||0)*2.3)),-.23,.23);
  const yaw=clamp(4*(1.4*wrap(course-s.heading)-.06*lateral-.15*(Number(s.fdmYawRate)||0)),-.95,.95);
  return {command:{...command,rudder:yaw},active:true};
 };
}
