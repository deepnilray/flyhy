// Fictional AC-07 native JSBSim control assistance. No forces or pose override.
// The actual core-solver input convention uses negative roll for a right bank.
const D=Math.PI/180,clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),num=v=>Number.isFinite(v)?v:0;
const wrap=x=>Math.atan2(Math.sin(x),Math.cos(x));
export function createAc07Assist(world){
 let wasGround=null,departure=false,departedAt=0,departedY=0,bias=0,trimOffset=null,fromGround=false;
 return (s,c,dt)=>{
  const g=s.wow||['parked','taxi','takeoff','landed'].includes(s.phase);
  if(wasGround===null)wasGround=g;
  if(g){
   wasGround=true;departure=false;bias=0;trimOffset=0;fromGround=false;
   const air=world.nearestAirfield(s.x,s.z),yaw=clamp(num(c.rudder),-1,1),stick=clamp(num(c.pitch),-1,1),bank=clamp(num(c.roll),-1,1);
   if(!air||s.phase==='landed'||Math.abs(yaw)>.05||s.brake>.5)return c;
   const h=air.heading+((Math.abs(wrap(s.heading-air.heading))>Math.PI/2)?Math.PI:0);
   const cross=(s.x-air.x)*Math.cos(h)+(s.z-air.z)*Math.sin(h),err=wrap(h-s.heading);
   // Lateral velocity feedback reduces crosswind overshoot without holding
   // the aircraft to a position or preventing deliberate rudder input.
   const crossRate=num(s.vx)*Math.cos(h)+num(s.vz)*Math.sin(h);
   const steering=clamp(4*(err*2-cross*.055-crossRate*.11-num(s.fdmYawRate)*.25),-.95,.95);
   const target=clamp(.6*err-.003*cross,-.15,.15);
   const rollCmd=Math.abs(bank)>.06?bank:-clamp(1.4*(target-num(s.fdmRoll))-num(s.fdmRollRate)*.35,-.45,.45);
   // Hold the tailwheel attitude on the ground, but only a deliberate pull
   // commands rotation; no automatic takeoff, power, or state reposition.
   const base=s.iasKnots>35?.10:.18;
   // Deliberate moderate rotation has too little elevator authority on the
   // native tailwheel at 55+ knots. Calibrated monotonic response preserves
   // neutral/downward intent and every pull >= .85; no automatic rotation.
   const pull=stick>0&&s.iasKnots>55?(stick<=.35?stick*(.75/.35):stick<.85?.75+(stick-.35)*.2:stick):stick;
   const wanted=clamp(base+(s.iasKnots>55?.15:.05)*pull,.02,.25);
   const pitchCmd=clamp(.09+4.5*(wanted-s.pitch)-num(s.fdmPitchRate)*.55,-.7,.9);
   return {...c,rudder:steering,roll:rollCmd,pitch:pitchCmd};
  }
  if(wasGround){departure=true;fromGround=true;departedAt=s.time;departedY=s.y;wasGround=false}
  const stick=clamp(num(c.pitch),-1,1),roll=clamp(num(c.roll),-1,1);
  if(departure&&(s.time-departedAt>=40||s.y-departedY>=115||stick<-.10))departure=false;
  const gamma=num(s.gamma),ias=Math.max(1,s.ias),stall=31.0/Math.sqrt(Math.max(.6,Math.cos(s.roll)));
  const margin=ias/stall,energy=clamp((margin-1.03)/.3,0,1);
  // Accessible only. Blend the low-energy bank envelope instead of dropping
  // 15 degrees of command at a single speed. Schedule feedback about 92 kt.
  const reserve=clamp((margin-1.05)/.15,0,1);
  const bankDemand=-(15+15*reserve*reserve*(3-2*reserve))*D*roll;
  const speedScale=clamp((92*.514444)/ias,.68,1.26);
  const rateDemand=clamp(2.75*(bankDemand-num(s.fdmRoll)),-.6,.6);
  const feedback=.33*speedScale*speedScale*(rateDemand-num(s.fdmRollRate));
  const rollCmd=-clamp(.42*speedScale*rateDemand+feedback,-1,1);
  const neutral=departure?4*D*energy:0;
  let desiredGamma=stick>=0?neutral*(1-stick)+8*D*stick*energy:neutral*(1+stick)+8*D*stick;
  if(margin<1.03)desiredGamma=Math.min(desiredGamma,-3*D*clamp((1.03-margin)/.12,0,1));
  const cl=1450*9.80665/(.5*1.225*ias*ias*17.5*Math.max(.62,Math.cos(s.roll)));
  const alphaTrim=clamp((cl-.24-.2925*num(s.flaps))/4.85,-5*D,13*D);
  const alphaDemand=clamp(alphaTrim+1.25*(desiredGamma-gamma),-6*D,13*D);
  const pitchDemand=clamp(gamma+alphaDemand,-18*D,22*D);
  bias=clamp(bias+clamp(desiredGamma-gamma,-.12,.12)*dt*.22,-.16,.16);
  const nominal=(.62*alphaTrim-.0070981025361712404)/.125-num(s.trimNorm);
  // A coast preset starts in genuine native equilibrium. Preserve its measured trim.
  if(trimOffset===null)trimOffset=!s.approachStart&&Math.abs(gamma)<.01?-nominal:0;
  const feedForward=nominal+trimOffset;
  const pitchCmd=clamp(feedForward+3.0*(pitchDemand-num(s.pitch))-.65*num(s.fdmPitchRate)+bias,-1,1);
  // Coordinate turns in Accessible. Only the prop-power bias tapers out
  // after departure. Manual rudder takes precedence over the assist.
  const yaw=clamp(num(c.rudder),-1,1),fade=fromGround?clamp(1-Math.max(0,s.time-departedAt-35)/15,0,1)*clamp(1-Math.max(0,s.y-departedY-95)/40,0,1):0;
  const desiredYaw=9.80665*Math.tan(clamp(num(s.fdmRoll),-.6,.6))/Math.max(25,ias);
  const coordination=.95*(desiredYaw-num(s.fdmYawRate))+1.45*num(s.beta)-.12*rollCmd;
  const coordinated=Math.abs(yaw)>.05?yaw:clamp(yaw+fade*.04*num(s.throttle)+coordination,-.35,.35);
  return {...c,roll:rollCmd,pitch:pitchCmd,rudder:coordinated};
 };
}

// Full-mode control gearing. No attitude target or automatic rudder. Smooth,
// odd and monotone. Retain full stops, neutral trim and taxi steering. Ease
// in above rotation so touchdown and lift-off do not cause a command step.
export function ac07Manual(s,c){
 const t=clamp((num(s.near)-3)/12,0,1);
 const weight=s.phase==='airborne'&&!s.wow?t*t*(3-2*t):0;
 if(!weight)return c;
 const pitch=clamp(num(c.pitch),-1,1),rudder=clamp(num(c.rudder),-1,1);
 const reserve=clamp((num(s.iasKnots)-65)/20,0,1);
 const authority=pitch>0?reserve*reserve*(3-2*reserve):1;
 return {...c,pitch:pitch*(1+.48*authority*weight*(1-Math.abs(pitch))),
  rudder:rudder*(1-.44*weight*(1-Math.abs(rudder)))};
}
