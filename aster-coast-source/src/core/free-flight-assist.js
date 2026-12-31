// Optional scripted civilian game flight on the existing AC-07 route.
// This controller is a demonstration, not a general aircraft autopilot.
const D=Math.PI/180,clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),wrap=v=>Math.atan2(Math.sin(v),Math.cos(v)),slope=Math.tan(3*D);
export function createFreeFlightAssist(flight){
const a=flight.airfields[1],origin=flight.airfields[0],weather='clear',mode='full',trackPilot=false;
const cs=Math.cos(a.heading),sn=Math.sin(a.heading),ground=(x,z)=>flight.campaignWorld().terrainHeight(x,z);
const waypoint=(x,z,alt,radius=450)=>({x,z,alt,radius}),ap=(along,alt,radius)=>waypoint(a.x-along*sn,a.z+along*cs,alt,radius);
const points=[waypoint(0,-1000,70,300),waypoint(850,-1600,140),waypoint(1500,2000,320),waypoint(-2000,7000,500),waypoint(-12000,11000,800),waypoint(-25000,18000,800),waypoint(-36000,24000,800),ap(7500,510,700),ap(3500,210,260),ap(1100,65,140)];

const available=(s,environment={})=>environment.weather==='clear'&&s?.aircraft==='prop'&&s.fdmModel==='ac07-jsbsim'&&s.physicsMode===mode&&['parked','taxi'].includes(s.phase)&&Number.isFinite(s.time)&&s.time<=120&&Number.isFinite(s.groundSpeed)&&s.groundSpeed<=5&&Number.isFinite(s.x)&&Number.isFinite(s.z)&&Math.abs(s.x-origin.x)<4&&s.z>origin.z+origin.runwayLength/2-102&&s.z<origin.z+origin.runwayLength/2+8&&Math.abs(wrap(s.heading-origin.heading))<.1&&s.throttle<=.05;
let idx=0,phase='takeoff',touch=false,priorWow=false,enabled=false,used=false,startedAt=0;
return {get enabled(){return enabled},get phase(){return phase}, get used(){return used}, available, reset(){idx=0;phase='takeoff';startedAt=0;touch=false;priorWow=false;enabled=false;used=false},toggle(state,environment){if(enabled){enabled=false;return false}if(used||!available(state,environment))return false;used=enabled=true;startedAt=state.time;priorWow=state.wow;return true},cancel(){enabled=false},command(s,manual={}){
if(!enabled)return manual;
if(s.phase==='crashed'||s.aircraft!=='prop'||s.fdmModel!=='ac07-jsbsim'||s.physicsMode!==mode||Math.abs(manual.pitch||0)>.001||Math.abs(manual.roll||0)>.001||Math.abs(manual.rudder||0)>.001||manual.brake||manual.throttle||manual.trim||manual.gearToggle||manual.flapsToggle||Number.isFinite(manual.throttleSet)||Number.isFinite(manual.powerNudge)){enabled=false;return manual}
if(s.phase==='landed'&&s.landings>0&&s.groundSpeed<.2){enabled=false;phase='complete';return manual}
if(phase==='approach'&&!touch&&s.wow&&!priorWow)touch=true;
priorWow=s.wow;
let p=points[idx],cross=(s.x-a.x)*cs+(s.z-a.z)*sn,along=-(s.x-a.x)*sn+(s.z-a.z)*cs,err=wrap(a.heading-s.heading),pitch=0,roll=0,rudder=0,flaps=0,throttleSet=1,brake=0,targetBank=0;
if(phase==='takeoff'){
 const err0=wrap(-s.heading);brake=s.time-startedAt<2?1:0;throttleSet=brake?0:1;pitch=brake?0:clamp(.09+4.5*((s.iasKnots>55?.22:s.iasKnots>35?.10:.18)-s.pitch)-s.fdmPitchRate*.55,-.7,.9);rudder=clamp((weather==='maritime'?4:1)*(err0*2-s.x*.018-s.fdmYawRate*.25),-.95,.95);targetBank=clamp(.6*err0-.003*s.x,-.15,.15);roll=clamp(1.4*(targetBank-s.fdmRoll)-s.fdmRollRate*.35,-.45,.45);if(mode==='accessible'){pitch=s.iasKnots>55?.85:0;rudder=roll=0}if(s.phase==='airborne'&&s.near>27){phase='nav';}
}else if(phase==='nav'){
 let distance=Math.hypot(p.x-s.x,p.z-s.z);
 if(distance<p.radius&&idx+1<points.length){idx++;p=points[idx];}
 if(idx===points.length-1&&along<1200&&Math.abs(cross)<100&&Math.abs(err)<15*D){phase='approach';}
 const desiredHeading=Math.atan2(p.x-s.x,-(p.z-s.z)),trackError=wrap(desiredHeading-s.track),bank=clamp(trackError*.8,-23*D,23*D);
 targetBank=bank;roll=clamp(1.5*(bank-s.fdmRoll)-s.fdmRollRate*.38,-.65,.65);rudder=clamp(-s.fdmYawRate*.08-s.beta*.32,-.3,.3);
 const targetIAS=idx>=8?82:88, targetV=clamp((p.alt-s.y)*.07,-3.2,2.6),v=Math.max(30,s.ias),alpha=clamp((2*1450*9.80665/(1.225*v*v*17.5*Math.max(.75,Math.cos(bank)))-.24)/4.85,-.05,.16),targetPitch=clamp(alpha+Math.atan2(targetV,Math.max(30,s.groundSpeed))+.045*(targetV-s.vertical),-.1,.20);
 pitch=clamp(.09+4.5*(targetPitch-s.pitch)-s.fdmPitchRate*.55,-.55,.8);throttleSet=clamp(.82+.035*(targetIAS-s.iasKnots)+.055*Math.max(0,targetV),0,1);
 if(mode==='accessible'){pitch=clamp(Math.atan2(targetV,Math.max(20,s.groundSpeed))/(8*D),-1,1);roll=targetBank/(30*D)}
}else if(phase==='approach'){
 const trackErr=wrap(a.heading-s.track),target=trackPilot&&!touch?clamp(1.25*(trackErr-Math.atan2(cross,100)),-.17,.17):clamp(.8*err-.003*cross,-.15,.15);targetBank=target;roll=clamp(1.4*(target-s.fdmRoll)-s.fdmRollRate*.35,-.45,.45);rudder=trackPilot&&!touch&&s.near>12?clamp(-s.beta*.35-s.fdmYawRate*.12,-.35,.35):clamp((weather==='maritime'?4:1)*(err*2-cross*.018-s.fdmYawRate*.25),-.95,.95);flaps=.5;
 if(!touch){const g=ground(a.x-300*sn,a.z+300*cs)+1.3+Math.max(0,along-300)*slope,flare=along<540&&s.near<15,vt=flare?clamp(-.065*s.near,-.8,-.45):clamp(-s.groundSpeed*slope+(g-s.y)*.5,-4,1.5),pt=flare?clamp(.115+.1*(vt-s.vertical),.07,.18):clamp(.09+.1*(vt-s.vertical),-.08,.19);pitch=clamp((flare?.4:.12)+5*(pt-s.pitch)-.55*s.fdmPitchRate,-.55,.95);throttleSet=along>500?clamp(.48+.035*(80-s.iasKnots),0,1):clamp(.32+.04*(73-s.iasKnots),0,.65);
 if(mode==='accessible'){pitch=clamp(Math.atan2(vt,Math.max(20,s.groundSpeed))/(8*D),-1,1);roll=targetBank/(30*D)}}
 else {pitch=clamp(3*(.09-s.pitch)-s.fdmPitchRate*.45,-.45,.32);throttleSet=0;brake=.45;;}
}

return {pitch,roll:-roll,rudder,flaps,throttleSet,brake};
}};
}
