// Isolated Aster Coast game-only demonstration for the existing Leknes practice preset.
const D=Math.PI/180,clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),wrap=v=>Math.atan2(Math.sin(v),Math.cos(v)),slope=Math.tan(3*D);
export function createLandingPracticeAssist(flight){
const a=flight.airfields[1],weather='clear',mode='full',trackPilot=false;
const cs=Math.cos(a.heading),sn=Math.sin(a.heading),ground=(x,z)=>flight.campaignWorld().terrainHeight(x,z);

let phase='approach',touch=false,priorWow=false,enabled=false,used=false;
return {get enabled(){return enabled},get phase(){return touch?'rollout':phase}, get used(){return used}, available(s,env){return !!s&&s.fdmModel==='ac07-jsbsim'&&s.physicsMode===mode&&s.time<=2&&s.phase==='airborne'&&!s.wow&&!used&&(!env||env.weather==='clear')}, reset(){phase='approach';touch=false;priorWow=false;enabled=false;used=false},toggle(state){if(enabled){enabled=false;return false}if(used||state.fdmModel!=='ac07-jsbsim'||state.physicsMode!==mode||state.time>2||state.phase!=='airborne'||state.wow)return false;used=enabled=true;priorWow=state.wow;return true},cancel(){enabled=false},command(s,manual={}){
if(!enabled)return manual;
if(s.phase==='crashed'||Math.abs(manual.pitch||0)>.05||Math.abs(manual.roll||0)>.05||Math.abs(manual.rudder||0)>.05||manual.brake||manual.throttle||manual.trim||manual.gearToggle||manual.flapsToggle||Number.isFinite(manual.throttleSet)||Number.isFinite(manual.powerNudge)){enabled=false;return manual}
if(phase==='approach'&&!touch&&s.wow&&!priorWow)touch=true;
priorWow=s.wow;
let cross=(s.x-a.x)*cs+(s.z-a.z)*sn,along=-(s.x-a.x)*sn+(s.z-a.z)*cs,err=wrap(a.heading-s.heading),pitch=0,roll=0,rudder=0,flaps=0,throttleSet=1,brake=0,targetBank=0;
 const trackErr=wrap(a.heading-s.track),target=trackPilot&&!touch?clamp(1.25*(trackErr-Math.atan2(cross,100)),-.17,.17):clamp(.8*err-.003*cross,-.15,.15);targetBank=target;roll=clamp(1.4*(target-s.fdmRoll)-s.fdmRollRate*.35,-.45,.45);rudder=trackPilot&&!touch&&s.near>12?clamp(-s.beta*.35-s.fdmYawRate*.12,-.35,.35):clamp((weather==='maritime'?4:1)*(err*2-cross*.018-s.fdmYawRate*.25),-.95,.95);flaps=.5;
 if(!touch){const g=ground(a.x-300*sn,a.z+300*cs)+1.3+Math.max(0,along-300)*slope,flare=along<540&&s.near<15,vt=flare?clamp(-.065*s.near,-.8,-.45):clamp(-s.groundSpeed*slope+(g-s.y)*.5,-4,1.5),pt=flare?clamp(.115+.1*(vt-s.vertical),.07,.18):clamp(.09+.1*(vt-s.vertical),-.08,.19);pitch=clamp((flare?.4:.12)+5*(pt-s.pitch)-.55*s.fdmPitchRate,-.55,.95);throttleSet=along>500?clamp(.48+.035*(80-s.iasKnots),0,1):clamp(.32+.04*(73-s.iasKnots),0,.65);
 if(mode==='accessible'){pitch=clamp(Math.atan2(vt,Math.max(20,s.groundSpeed))/(8*D),-1,1);roll=targetBank/(30*D)}}
 else {pitch=clamp(3*(.09-s.pitch)-s.fdmPitchRate*.45,-.45,.32);throttleSet=0;brake=.45;;}

return {pitch,roll:-roll,rudder,flaps,throttleSet,brake};
}};
}
