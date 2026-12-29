// Flyhy Ultra: bounded local aircraft effects, independent of the persistent contrail history.
// Weather/temperature are the application's illustrative presets, not live observations.
import * as T from './vendor/three.module.min.js';
import {clamp,inAirfield,onRunway,AIRFIELD} from './world.js';
const smooth=(a,b,x)=>{const q=clamp((x-a)/(b-a),0,1);return q*q*(3-2*q)};
const ground=f=>['parked','taxi','takeoff','landed'].includes(f.phase);
const TYPES=Object.freeze({wing:0,heat:1,cold:2,spray:3,dust:4});
const PROFILES={
 jet:{tips:[[-5.85,.18,1.12],[5.85,.18,1.12]],exhaust:[[-1.18,.51,2.78],[1.18,.51,2.78]],wheels:[[-1.72,-1.41,.69],[1.72,-1.41,.69],[0,-1.41,-3.74]]},
 prop:{tips:[[-5.30,1.56,-.86],[5.30,1.56,-.86]],exhaust:[[-.52,-.36,-2.2],[.52,-.36,-2.2]],wheels:[[-.89,-1.23,-.5],[.89,-1.23,-.5]]}
};
export function aircraftEffectStrengths(f,{quality='ultra',weather='clear',wetness=0,agl=100,startAge=99}={}){
 wetness=clamp(Number(wetness)||0,0,1);
 const humidity={clear:.48,overcast:.82,rain:.95,snow:.86,storm:.98}[weather]??.48;
 const surfaceTemp=weather==='snow'||weather==='storm'?-4:3,temp=surfaceTemp-.0065*f.y;
 const parked=ground(f),valid=quality!=='low'&&f.phase!=='crashed';
 const speed=f.speed||0,throttle=f.throttle||0,load=f.load||0;
 if(!valid)return{wing:0,heat:0,cold:0,spray:0,dust:0,temp,humidity};
 // Condensation requires humid air AND lift load: not constantly streaming at wing tips.
 const wing=!parked?smooth(.64,.86,humidity)*smooth(1.18,1.90,load)*smooth(55,95,speed)*smooth(6800,5300,f.y):0;
 // No claim of actual refraction: transparent exhaust turbulence is a subtle local analog.
 // A cold-start vapor pulse (3.8 simulated seconds) is separate from continuous thermal wake.
 const coldAir=smooth(8,-4,temp);
 const cold=parked&&speed<15&&startAge<3.8?coldAir*(.38+.62*humidity)*(1-smooth(1.0,3.8,startAge))*(1-smooth(.46,.75,throttle)):0;
 const heat=f.aircraft!=='prop'?smooth(.05,.55,throttle)*(.34+.66*smooth(30,95,speed))*(1-cold*.45):0;
 // Wet pavement throws a little wheel spray; dry dust can only originate on loose shoulder.
 const nearGround=parked&&agl<2.6&&inAirfield(f.x,f.z,0);
 const spray=nearGround&&wetness>.22?smooth(.22,.76,wetness)*smooth(3,20,speed):0;
 const shoulder=nearGround&&!onRunway(f.x,f.z,0);
 const dust=shoulder&&weather==='clear'&&wetness<.08?smooth(3,22,speed)*(1-wetness*10):0;
 return{wing,heat,cold,spray,dust,temp,humidity};
}
const MAX=440, VERT=`
attribute float aSize,aAlpha,aAge,aType,aSeed;
uniform float uPixelScale,uAspect;
uniform vec3 uWakeDir;
varying float vAlpha,vAge,vType,vSeed;
varying vec2 vDirection;
void main(){
 vAlpha=aAlpha;vAge=aAge;vType=aType;vSeed=aSeed;
 vec4 mv=modelViewMatrix*vec4(position,1.);
 gl_Position=projectionMatrix*mv;
 vec4 wake=projectionMatrix*(mv+viewMatrix*vec4(uWakeDir*5.,0.));
 vec2 projected=(wake.xy/max(.0001,wake.w)-gl_Position.xy/max(.0001,gl_Position.w))*vec2(uAspect,1.);
 vDirection=length(projected)>.0001?normalize(projected):vec2(1.,0.);
 float stretch=aType<.5?3.8:aType<1.5?2.:1.;
 gl_PointSize=clamp(aSize*stretch*uPixelScale/max(.35,-mv.z),1.,84.);
 if(aAlpha<.0008||mv.z>-.35)gl_Position=vec4(2.,2.,2.,1.);
}
`,FRAG=`
varying float vAlpha,vAge,vType,vSeed;
varying vec2 vDirection;
uniform vec3 uSun,uSky;
uniform float uTime;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7))+vSeed*18.17)*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
void main(){
 vec2 q=vec2(gl_PointCoord.x*2.-1.,1.-gl_PointCoord.y*2.);
 if(vType<1.5){float along=dot(q,vDirection),cross=dot(q,vec2(-vDirection.y,vDirection.x));q=vec2(along*(vType<.5?1.0:.92),cross*(vType<.5?3.7:1.9));}
 float radius=length(q);
 float noise=n(q*3.2+vec2(uTime*.48,-uTime*.28))+0.40*n(q*9.1+1.5);
 float soft=1.-smoothstep(.18,.99,radius+.17*(noise-.67));
 float core=exp(-dot(q,q)*4.3);
 float alpha=vAlpha*soft*(.44+.43*noise);
 vec3 white=mix(vec3(.34,.48,.67),vec3(1.10,1.14,1.20),smoothstep(-.14,.38,uSun.y));
 vec3 col=white;
 if(vType<.5){ // humid wing-tip vorticity, fine feathered edges
   alpha*=.64+.36*core;
 }else if(vType<1.5){ // subtle turbulent warm-air plume, not opaque smoke nor fake refraction
   float fold=sin(q.y*12.+q.x*4.+noise*5.+uTime*12.+vSeed*9.)*.5+.5;
   col=mix(uSky,white,.16+.18*fold);alpha*=.19+.60*fold;
 }else if(vType<2.5){ // cold-start localized condensed vapor
   alpha*=.52+.48*core;
 }else if(vType<3.5){ // wet wheel spray and small droplets
   float drop=exp(-dot(q*vec2(1.2,.67),q*vec2(1.2,.67))*5.0);
   col=mix(vec3(.40,.51,.61),white,.62+noise*.16);alpha*=max(drop,.48*soft);
 }else{ // dust, only dry unpaved shoulder
   col=mix(vec3(.29,.25,.19),vec3(.62,.55,.42),smoothstep(-.1,.5,uSun.y));
   alpha*=.5+.5*noise;
 }
 if(alpha<.005)discard;
 gl_FragColor=vec4(col,clamp(alpha,0.,.88));
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`;
export function makeAircraftEffects(){
 const root=new T.Group();root.name='Ultra local aircraft vapor and wheel particles';
 const pos=new Float32Array(MAX*3),size=new Float32Array(MAX),alpha=new Float32Array(MAX),age=new Float32Array(MAX),type=new Float32Array(MAX),seed=new Float32Array(MAX);
 const geometry=new T.BufferGeometry();
 for(const [k,a,n]of[['position',pos,3],['aSize',size,1],['aAlpha',alpha,1],['aAge',age,1],['aType',type,1],['aSeed',seed,1]])geometry.setAttribute(k,new T.BufferAttribute(a,n).setUsage(T.DynamicDrawUsage));
 geometry.setDrawRange(0,0);
 const material=new T.ShaderMaterial({transparent:true,depthWrite:false,vertexShader:VERT,fragmentShader:FRAG,uniforms:{uSun:{value:new T.Vector3(.2,.6,.1)},uSky:{value:new T.Vector3(.44,.58,.72)},uPixelScale:{value:480},uAspect:{value:1},uWakeDir:{value:new T.Vector3(0,0,1)},uTime:{value:0}}});
 const points=new T.Points(geometry,material);points.frustumCulled=false;points.renderOrder=4;points.visible=false;root.add(points);
 const particles=Array.from({length:MAX},()=>({x:0,y:0,z:0,vx:0,vy:0,vz:0,age:99,life:0,strength:0,type:0,base:0,expand:0,seed:0,gravity:0,ground:false}));
 let rng=761271,sweep=0,last=null,startClock=-Infinity,previousThrottle=0,emitClock=[0,0,0,0,0],stats={enabled:false,total:0,wing:0,heat:0,cold:0,spray:0,dust:0,strengths:null};
 const forward=new T.Vector3(),right=new T.Vector3(),up=new T.Vector3(),origin=new T.Vector3(),velocity=new T.Vector3();
 const rand=()=>{rng=(1664525*rng+1013904223)>>>0;return rng/4294967296};
 function clear(){for(const p of particles)p.life=0;geometry.setDrawRange(0,0);points.visible=false;emitClock.fill(0);sweep=0;last=null;stats={enabled:false,total:0,wing:0,heat:0,cold:0,spray:0,dust:0,strengths:null};startClock=-Infinity;previousThrottle=0}
 function spawn(local,typeId,strength,airframe,f,opts){
  const p=particles[sweep++%MAX],q=rand(),r=rand(),s=rand();
  origin.fromArray(local).applyMatrix4(airframe.matrixWorld);
  origin.addScaledVector(right,(q-.5)*opts.jitter);origin.addScaledVector(up,(r-.5)*opts.jitter);
  velocity.copy(forward).multiplyScalar((f.speed||0)*opts.inertia-opts.eject*(.8+.35*s));
  velocity.addScaledVector(right,(q-.5)*opts.spread);
  velocity.addScaledVector(up,opts.rise+(r-.5)*opts.vert);
  p.x=origin.x;p.y=origin.y;p.z=origin.z;p.vx=velocity.x;p.vy=velocity.y;p.vz=velocity.z;
  p.age=0;p.life=opts.life*(.75+.5*rand());p.strength=strength*(.76+.24*rand());p.type=typeId;p.seed=rand();p.base=opts.size*(.8+.4*rand());p.expand=opts.expand;p.gravity=opts.gravity||0;p.ground=opts.ground||false;
 }
 function emit(id,strength,rate,locs,opts,dt,airframe,f){
  if(strength<.014){emitClock[id]=0;return}
  emitClock[id]+=dt*rate*(.30+.70*strength);
  let n=Math.min(4,Math.floor(emitClock[id]));emitClock[id]-=n;
  for(let i=0;i<n;i++)for(let loc of locs)spawn(loc,id,strength,airframe,f,opts);
 }
 function update(f,airframe,camera,{dt=0,quality='high',weather='clear',wetness=0,agl=100,sun,sky,pixelHeight=720,surfaceHeight}={}){
  if(quality==='low'||f.phase==='crashed'||f.phase==='boundary'){if(stats.enabled)clear();return}
  dt=clamp(Number(dt)||0,0,.12);
  const time=f.time||0;
  if(last&&(time<last.t-.001||Math.hypot(f.x-last.x,f.y-last.y,f.z-last.z)>900))clear();
  const parked=ground(f);
  if(parked&&(!last||!last.ground||previousThrottle<.045&&f.throttle>=.045))startClock=time;
  const a=aircraftEffectStrengths(f,{quality,weather,wetness,agl,startAge:Math.max(0,time-startClock)});
  const profile=airframe.userData.assetAnchors||PROFILES[f.aircraft]||PROFILES.prop;
  if(sun)material.uniforms.uSun.value.copy(sun);if(sky)material.uniforms.uSky.value.copy(sky);
  material.uniforms.uTime.value=time;material.uniforms.uPixelScale.value=Math.max(100,pixelHeight)/(2*Math.tan((camera.fov||54)*Math.PI/360))*Math.max(.65,camera.zoom||1);
  // Compute current world transform once, then emit from correct rotated engine/wing/wheel positions.
  airframe.updateMatrixWorld(true);forward.set(0,0,-1).applyQuaternion(airframe.quaternion);right.set(1,0,0).applyQuaternion(airframe.quaternion);up.set(0,1,0).applyQuaternion(airframe.quaternion);material.uniforms.uWakeDir.value.copy(forward);material.uniforms.uAspect.value=camera.aspect||1;
  last={t:time,x:f.x,y:f.y,z:f.z,ground:parked};previousThrottle=f.throttle||0;
  emit(TYPES.wing,a.wing,quality==="ultra"?58:30,profile.tips,{jitter:.15,inertia:.44,eject:0,spread:1.1,rise:-.6,vert:.85,life:1.42,size:.32,expand:1.82},dt,airframe,f);
  emit(TYPES.heat,a.heat,quality==='ultra'?18:12,profile.exhaust,{jitter:.13,inertia:1,eject:95,spread:2.4,rise:.8,vert:1.1,life:.38,size:.43,expand:3.8},dt,airframe,f);
  emit(TYPES.cold,a.cold,30,profile.exhaust,{jitter:.18,inertia:.65,eject:f.aircraft!=='prop'?7:3,spread:1.6,rise:1.4,vert:1.15,life:1.24,size:.43,expand:1.65},dt,airframe,f);
  // Filter actual wheel positions on paved runway vs shoulder, not aircraft centre alone.
  if(a.spray>.014){const paved=profile.wheels.filter(p=>{origin.fromArray(p).applyMatrix4(airframe.matrixWorld);return onRunway(origin.x,origin.z,0)});if(paved.length)emit(TYPES.spray,a.spray,quality==="ultra"?60:30,paved,{jitter:.12,inertia:.22,eject:3,spread:7.2,rise:2.1,vert:3.8,life:.64,size:.14,expand:1.7,gravity:8,ground:true},dt,airframe,f);}
  if(a.dust>.014){const locs=profile.wheels.filter(p=>{origin.fromArray(p).applyMatrix4(airframe.matrixWorld);return !onRunway(origin.x,origin.z,0)&&inAirfield(origin.x,origin.z,0)});
   if(locs.length)emit(TYPES.dust,a.dust,25,locs,{jitter:.18,inertia:.30,eject:1.2,spread:2.7,rise:.9,vert:1.2,life:1.0,size:.26,expand:1.9,gravity:.38,ground:true},dt,airframe,f);}
  let n=0,counts=[0,0,0,0,0];
  for(const p of particles){if(p.life<=0)continue;p.age+=dt;if(p.age>=p.life){p.life=0;continue}
   const t=p.age/p.life;
   p.x+=(p.vx+Math.sin(p.age*5+p.seed*16)*(.7+t))*dt;p.z+=(p.vz+Math.cos(p.age*4+p.seed*21)*(.5+t))*dt;
   p.vy-=p.gravity*dt;p.y+=p.vy*dt+(p.type===TYPES.heat?Math.sin(p.age*30+p.seed*12)*.5*dt:0);
   if(p.ground&&surfaceHeight){const y=surfaceHeight(p.x,p.z)+.028;if(p.y<y){p.y=y;p.vy=0;if(p.type===TYPES.spray)p.age+=dt*1.7}}
   const fIn=p.type===TYPES.spray?.55+.45*smooth(0,.12,t):smooth(0,.16,t);
   const fo=1-smooth(.24,1,t);let opacity=p.strength*fIn*fo;
   opacity*=[.78,.10,.61,.78,.53][p.type];
   if(opacity<.005)continue;
   pos.set([p.x,p.y,p.z],n*3);size[n]=p.base+p.expand*Math.pow(t,.84);alpha[n]=opacity;age[n]=t;type[n]=p.type;seed[n]=p.seed;
   counts[p.type]++;n++;
  }
  geometry.setDrawRange(0,n);for(const a of Object.values(geometry.attributes))a.needsUpdate=true;points.visible=n>0;
  stats={enabled:true,total:n,wing:counts[0],heat:counts[1],cold:counts[2],spray:counts[3],dust:counts[4],strengths:a,drawCalls:n?1:0,limit:MAX,heatMode:'transparent turbulent plume; not scene refraction'};
 }
 return{root,update,clear,info:()=>({...stats})};
}
