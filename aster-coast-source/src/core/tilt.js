// Local, opt-in motion input. W3C Z-X'-Y' device orientation; yaw is intentionally
// unused, so no absolute compass/magnetometer permission is requested.
const D=Math.PI/180,clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const unit=v=>{const n=Math.hypot(...v);return n>1e-8?v.map(x=>x/n):null};
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
export const screenAngle=target=>Number.isFinite(target.screen?.orientation?.angle)?target.screen.orientation.angle:Number.isFinite(target.orientation)?target.orientation:0;
export function screenGravity(beta,gamma,angle=0){
 if(!Number.isFinite(beta)||!Number.isFinite(gamma)||!Number.isFinite(angle))return null;
 const b=beta*D,g=gamma*D,a=angle*D,x=-Math.cos(b)*Math.sin(g),y=Math.sin(b),z=Math.cos(b)*Math.cos(g);
 return [x*Math.cos(a)+y*Math.sin(a),-x*Math.sin(a)+y*Math.cos(a),z];
}
export function tiltBasis(gravity){
 if(!gravity)return null;
 // Device cannot be calibrated while its side is vertical relative to gravity:
 // the horizontal axis is unobservable. Ask the player to hold it normally.
 const right=unit([1-gravity[0]*gravity[0],-gravity[0]*gravity[1],-gravity[0]*gravity[2]]);
 if(!right||Math.abs(gravity[0])>.94)return null;
 return {normal:gravity,right,pitch:cross(gravity,right)};
}
export function relativeTilt(gravity,basis){
 const n=dot(gravity,basis.normal);
 const roll=clamp(-Math.atan2(dot(gravity,basis.right),n)/(30*D),-1,1),pitch=clamp(Math.atan2(dot(gravity,basis.pitch),n)/(25*D),-1,1);
 return {roll:Math.abs(roll)<1e-10?0:roll,pitch:Math.abs(pitch)<1e-10?0:pitch};
}
const ZERO=Object.freeze({roll:0,pitch:0});
export function createTilt({target=window,onStatus=()=>{},now=()=>target.performance?.now?.()??Date.now()}={}){
 let enabled=false,permissionPending=false,focused=true,basis=null,angle=null,last=null,filtered=ZERO,epoch=0,status='Off',attached=false,centerCandidate=null,centerAnchor=null,centerSince=null,centerSampleAt=null,lastFresh=null,waitingSince=0,centerTimer=null,rotationSinceOrientation=false;
 const announce=s=>{if(status!==s){status=s;onStatus(s,enabled,permissionPending);}};
 const clearCenter=()=>{if(centerTimer!==null){target.clearTimeout?.(centerTimer);centerTimer=null;}};
 const reset=()=>{clearCenter();basis=null;angle=null;last=null;lastFresh=null;rotationSinceOrientation=false;filtered=ZERO;centerCandidate=null;centerAnchor=null;centerSince=null;centerSampleAt=null;waitingSince=now();if(enabled)announce('Hold your phone steady to center');};
 const visible=()=>!target.document?.hidden&&focused;
 function finishCenter(){
  if(!enabled||!visible()||basis||!centerCandidate||now()-centerSince<120||now()-centerSampleAt>500)return false;
  clearCenter();basis=tiltBasis(centerCandidate);last=centerSampleAt;lastFresh=centerSampleAt;filtered=ZERO;announce('Tilt active');return true;
 }
 // DeviceOrientation may coalesce identical samples. A genuinely steady
 // gyroscope heartbeat confirms the prior pose is still current without
 // integrating rotation, storing raw data or reading the magnetometer.
 function motion(event){
  if(!enabled||!visible()||!basis||lastFresh===null||now()-lastFresh>500)return;
  const r=event.rotationRate;if(!r||![r.alpha,r.beta,r.gamma].every(Number.isFinite))return;
  if(Math.hypot(r.alpha,r.beta,r.gamma)>=2.5){rotationSinceOrientation=true;return;}
  // After rotation, only a fresh orientation sample establishes the new
  // pose. A subsequent steady gyro reading must not extend the stale pose.
  if(!rotationSinceOrientation)lastFresh=now();
 }
 function orientation(event){
  if(!enabled||!visible())return;
  const a=screenAngle(target),g=screenGravity(event.beta,event.gamma,a);if(!g)return;
  if(angle!==null&&angle!==a)reset();
  const time=now();rotationSinceOrientation=false;
  if(!basis){
   if(!tiltBasis(g)){clearCenter();centerCandidate=null;centerAnchor=null;centerSince=null;centerSampleAt=null;announce('Hold your phone in a normal flying position');return;}
   if(!centerAnchor||dot(centerAnchor,g)<Math.cos(3*D)||angle!==a){clearCenter();centerAnchor=g;centerSince=time;angle=a;announce('Hold your phone steady to center');}
   centerCandidate=g;centerSampleAt=time;
   if(finishCenter())return;
   if(centerTimer===null&&target.setTimeout)centerTimer=target.setTimeout(()=>{centerTimer=null;finishCenter();},125);
   return;
  }
  const dt=time-last;
  // Fresh sample after a gap re-centres rather than jumping to an old pose.
  if(time-lastFresh>500||dt<0){reset();orientation(event);return;}
  const next=relativeTilt(g,basis),weight=1-Math.exp(-Math.max(5,Math.min(100,dt))/90);
  filtered={roll:filtered.roll+(next.roll-filtered.roll)*weight,pitch:filtered.pitch+(next.pitch-filtered.pitch)*weight};last=time;lastFresh=time;announce('Tilt active');
 }
 const detach=()=>{if(attached){target.removeEventListener('deviceorientation',orientation);target.removeEventListener('devicemotion',motion);attached=false;}};
 function disable(){epoch++;enabled=false;permissionPending=false;detach();reset();announce('Off');onStatus(status,enabled,permissionPending);}
 async function enable(){
  if(enabled||permissionPending)return false;
  if(target.isSecureContext===false||!target.DeviceOrientationEvent){announce('Motion sensors unavailable on this device or page');return false;}
  const turn=++epoch;permissionPending=true;announce('Requesting motion permission');
  try{
   // Safari must invoke requestPermission synchronously from the user's click.
   const request=target.DeviceOrientationEvent.requestPermission;
   if(typeof request==='function'&&await request.call(target.DeviceOrientationEvent)!=='granted'){if(turn===epoch){permissionPending=false;announce('Motion permission denied');}return false;}
   if(turn!==epoch)return false;
   permissionPending=false;enabled=true;target.addEventListener('deviceorientation',orientation);target.addEventListener('devicemotion',motion);attached=true;reset();onStatus(status,enabled,permissionPending);return true;
  }catch{if(turn===epoch){permissionPending=false;announce('Motion permission unavailable');}return false;}
 }
 function read(){
  if(!enabled||!visible())return ZERO;
  if(last===null){finishCenter();if(last===null&&now()-waitingSince>2000)announce('No fresh motion data · hold steady or use touch');return ZERO;}
  if(now()-lastFresh>500){reset();announce('No fresh motion data · hold steady or use touch');return ZERO;}
  return filtered;
 }
 return Object.freeze({enable,disable,read,reset,
  blur(){focused=false;reset()},focus(){focused=true;reset()},
  isEnabled:()=>enabled,state:()=>({enabled,pending:permissionPending,status}),dispose:disable});
}
