// FLY-017, finite body-rate rotation for the civilian simulator.
// h/p/b: yaw right, pitch nose up, roll right wing up.
// Local basis is +X right, +Y up, +Z backward; forward=-Z.
// One substep applies a constant post-moment angular rate (rad/s).
// Reference: JSBSim FGPropagate.cpp (quaternion exponential integration),
// independently implemented via the equivalent Rodrigues formula.
const MAX_PITCH=85*Math.PI/180;
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
export function bodyAxes(heading,pitch,bank) {
 const sh=Math.sin(heading),ch=Math.cos(heading),sp=Math.sin(pitch),cp=Math.cos(pitch),
       sb=Math.sin(bank),cb=Math.cos(bank);
 const forward=[sh*cp,sp,-ch*cp], right0=[ch,0,sh], up0=[-sh*sp,cp,ch*sp];
 return {
  forward,right:right0.map((x,i)=>x*cb+up0[i]*sb),
  up:up0.map((x,i)=>x*cb+right0[i]*(-sb))
 };
}
export function integrateBodyAttitude(state,dt) {
 const {right,up,forward}=bodyAxes(state.heading,state.pitch,state.roll);
 const px=state.pitchRate*dt,py=-state.yawRate*dt,pz=state.rollRate*dt;
 const angle=Math.hypot(px,py,pz);
 if(!angle)return state;
 const x=px/angle,y=py/angle,z=pz/angle,c=Math.cos(angle),s=Math.sin(angle),v=1-c;
 const localRight=[c+x*x*v,y*x*v+z*s,z*x*v-y*s];
 const localForward=[-x*z*v-y*s,-y*z*v+x*s,-c-z*z*v];
 const world=([a,b,d])=>[
  a*right[0]+b*up[0]-d*forward[0],
  a*right[1]+b*up[1]-d*forward[1],
  a*right[2]+b*up[2]-d*forward[2]
 ];
 const nextRight=world(localRight),nextForward=world(localForward);
 const heading=Math.atan2(nextForward[0],-nextForward[2]);
 const pitch=Math.atan2(nextForward[1],Math.hypot(nextForward[0],nextForward[2]));
 const sh=Math.sin(heading),ch=Math.cos(heading),sp=Math.sin(pitch),cp=Math.cos(pitch);
 state.roll=Math.atan2(-sh*sp*nextRight[0]+cp*nextRight[1]+ch*sp*nextRight[2],
                       ch*nextRight[0]+sh*nextRight[2]);
 state.pitch=clamp(pitch,-MAX_PITCH,MAX_PITCH);
 state.heading=heading;
 return state;
}
