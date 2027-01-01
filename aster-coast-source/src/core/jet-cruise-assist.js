// Aster Coast's fictional civilian J-12 game controller: capture existing
// airborne heading, altitude and speed. No navigation, takeoff or landing.
const D=Math.PI/180,clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),wrap=x=>Math.atan2(Math.sin(x),Math.cos(x));
const finite=(...x)=>x.every(Number.isFinite);
const moved=m=>Math.abs(m.pitch||0)>.001||Math.abs(m.roll||0)>.001||Math.abs(m.rudder||0)>.001||m.brake||m.throttle||m.trim||m.gearToggle||m.flapsToggle||Number.isFinite(m.throttleSet)||Number.isFinite(m.powerNudge);
const basic=s=>s?.aircraft==='jet'&&s.fdmModel!=='ac07-jsbsim'&&s.phase==='airborne'&&finite(s.x,s.z,s.y,s.near,s.heading,s.speed,s.roll,s.pitch,s.vertical,s.throttle,s.time)&&!s.stall&&!s.stallGuard&&!s.forwardRisk&&!s.boundaryLimited&&!s.boundaryWarning;
const clean=s=>s.physicsMode!=='full'||(s.gear<.1&&s.flaps<.1);
const stable=s=>basic(s)&&clean(s)&&s.near>=180&&s.speed>=80&&s.speed<=170&&Math.abs(s.roll)<=12*D&&Math.abs(s.pitch)<=10*D&&Math.abs(s.vertical)<=4;
const safe=s=>basic(s)&&clean(s)&&s.near>=100&&s.speed>=70&&s.speed<=180&&Math.abs(s.roll)<=30*D&&Math.abs(s.pitch)<=20*D&&Math.abs(s.vertical)<=15;
export function createJetCruiseAssist(){
 let target=null,enabled=false,throttleI=0,altitudeI=0,lastTime=0,reason='';
 const cancel=()=>{enabled=false;target=null;throttleI=0;altitudeI=0};
 return {get enabled(){return enabled},get phase(){return reason||'cruise'},get used(){return false},get target(){return target},available:stable,reset(){cancel();reason=''},cancel,
 toggle(s){if(enabled){cancel();return false}if(!stable(s))return false;target=Object.freeze({heading:s.heading,altitude:s.y,speed:s.speed,throttle:s.throttle});enabled=true;lastTime=s.time;throttleI=0;altitudeI=0;reason='cruise';return true},
 command(s,manual={}){
  if(!enabled)return manual;
  if(moved(manual)){cancel();reason='manual';return manual}
  if(!safe(s)){cancel();reason='unavailable';return manual}
  const dt=clamp(s.time-lastTime,0,.05);lastTime=s.time;
  const hErr=wrap(target.heading-s.heading), altErr=target.altitude-s.y;
  // Use the existing game control interfaces rather than mutating state.
  altitudeI=clamp(altitudeI+altErr*.0008*dt,-2,2);
  const bank=clamp(-hErr*.65,-14*D,14*D),vTarget=clamp(altErr*.07+altitudeI,-4,4);
  const speedErr=target.speed-s.speed;
  throttleI=clamp(throttleI+speedErr*.0009*dt,-.18,.18);
  const throttleSet=clamp(target.throttle+speedErr*.018+throttleI,0,1);
  let pitch,roll,rudder=0;
  if(s.physicsMode==='full'){
   const pitchTarget=clamp((s.trimAlpha||0)+Math.atan2(vTarget,Math.max(60,s.speed))+.012*(vTarget-s.vertical),-.13,.15);
   pitch=clamp(2.8*(pitchTarget-s.pitch)-.8*(s.pitchRate||0),-.4,.4);
   roll=clamp(2.6*(bank-s.roll)-.75*(s.rollRate||0),-.45,.45);
   rudder=clamp(-.2*(s.beta||0)-.08*(s.yawRate||0),-.15,.15);
  }else{
   pitch=clamp(Math.atan2(vTarget,Math.max(60,s.speed))/(vTarget>=0?10*D:8*D)+.035*(vTarget-s.vertical),-.75,.75);
   roll=bank/(30*D);
  }
  return {pitch,roll,rudder,throttleSet};
 }};
}
