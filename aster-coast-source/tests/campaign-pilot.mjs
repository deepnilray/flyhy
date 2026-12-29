// Test-only feedback pilot. Inputs are in the same axes as the on-screen
// stick, before pilotCommand. Based on verification/native-fdm/route-audit.
const D=Math.PI/180,clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),wrap=v=>Math.atan2(Math.sin(v),Math.cos(v));
export function pilot(airfields,ground,departure,aircraft){
 const out=departure==='airport',a=airfields[out?1:0],jet=aircraft==='jet';
 const cs=Math.cos(a.heading),sn=Math.sin(a.heading);
 const ap=(along,alt,radius)=>[a.x-along*sn,a.z+along*cs,alt,radius];
 const route=out?[[0,-1000,70,300],[850,-1600,140],[1500,2000,320],[-2000,7000,500],[-12000,11000,800],[-25000,18000,800],[-36000,24000,800],...(jet?[[-38000,28000,655,1100],[-41900,27800,520,1250]]:[])]:
 [[-40500,17700,110],[-38500,15300,340],[-34000,14400,650],[-27000,17500,900],[-14000,12500,900],[-4500,9100,jet?440:740]];
 const points=[...route,ap(7500,jet?450:510,jet?1450:700),ap(3500,210,260),ap(1100,65,140)];
 let idx=0,phase='takeoff',touch=false,lastX,lastZ;
 function fly(s){
  let [x,z,alt,radius=450]=points[idx];
  const cross=(s.x-a.x)*cs+(s.z-a.z)*sn,along=-(s.x-a.x)*sn+(s.z-a.z)*cs;
  const track=jet&&phase==='approach'&&lastX!=null?Math.atan2(s.x-lastX,lastZ-s.z):jet?s.heading:s.track,err=wrap(a.heading-s.heading);
  lastX=s.x;lastZ=s.z;
  let pitch=0,roll=0,rudder=0,flapsToggle=false,throttleSet=1,brake=0;
  if(phase==='takeoff'){
   brake=s.time<2?1:0;throttleSet=brake?0:1;
   pitch=jet?(s.speed>=53?.65:0):s.iasKnots>55?.85:0;
   if(s.phase==='airborne'&&s.near>27)phase='nav';
  }else if(phase==='nav'){
   if(Math.hypot(x-s.x,z-s.z)<radius&&idx+1<points.length)[x,z,alt]=points[++idx];
   if(jet&&idx>route.length||idx===points.length-1&&along<1200&&Math.abs(cross)<100&&Math.abs(err)<15*D){phase='approach';flapsToggle=!jet}
   const trackError=wrap(Math.atan2(x-s.x,s.z-z)-track),bank=clamp(trackError*.8,-23*D,23*D);
   const targetV=clamp((alt-s.y)*.07,jet?-6:-3.2,jet?7:2.6);
   pitch=clamp(Math.atan2(targetV,Math.max(20,jet?s.speed:s.groundSpeed))/((jet&&targetV>0?10:8)*D),-1,1);
   roll=bank/(30*D);
   if(jet)throttleSet=clamp(.3+.06*((idx>=route.length?74:93)-s.speed),0,1);
   else{
    rudder=clamp(-s.fdmYawRate*.08-s.beta*.32,-.3,.3);
    throttleSet=clamp(.82+.035*((idx>route.length?82:88)-s.iasKnots)+.055*Math.max(0,targetV),0,1);
   }
  }else{
   touch ||= s.wow||s.phase==='landed';
   const bank=jet?clamp(1.5*(wrap(a.heading-track)-Math.atan2(cross,Math.max(530,along*.26))),-.48,.48):!touch?clamp(1.25*(wrap(a.heading-track)-Math.atan2(cross,100)),-.17,.17):clamp(.8*err-.003*cross,-.15,.15);
   rudder=jet?0:!touch&&s.near>12?clamp(-s.beta*.35-s.fdmYawRate*.12,-.35,.35):clamp(4*(err*2-cross*.018-s.fdmYawRate*.25),-.95,.95);
   if(!touch){
    const slope=Math.tan(3*D),v=jet?s.speed:s.groundSpeed;
    const g=ground(a.x-300*sn,a.z+300*cs)+1.3+Math.max(0,along-(jet?490:300))*slope;
    const vt=jet&&s.near<9?clamp(-s.near*.5,-3.3,-2.5):along<540&&s.near<12?clamp(-.16*s.near,-1.35,-.8):clamp(-v*slope+(g-s.y)*.5,jet?-9:-4,1.5);
    pitch=clamp(Math.atan2(vt,Math.max(20,v))/(8*D),-1,1);roll=bank/(30*D);
    throttleSet=jet?clamp(.23+.075*(67-s.speed),0,1):along>500?clamp(.48+.035*(80-s.iasKnots),0,1):clamp(.32+.04*(73-s.iasKnots),0,.65);
   }else{
    pitch=jet?0:clamp(3*(.09-s.pitch)-s.fdmPitchRate*.45,-.45,.32);throttleSet=0;brake=1;
    roll=jet?0:clamp(1.4*(bank-s.fdmRoll)-s.fdmRollRate*.35,-.45,.45);
   }
  }
  return {pitch,roll,rudder,flapsToggle,throttleSet,brake};
 }
 fly.info=()=>({phase,idx,touch});
 return fly;
}
