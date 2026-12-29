import{clamp,terrainHeight,safeBeacon,BEACONS,AIRFIELD,LEKNES,nearestAirfield,localRunway,worldRunway,inAirfield,onRunway,airfieldSurface,airfieldObstacle,insideLofoten,clampToLofoten}from'./world.js';
import{toProjected,REGION_BOUNDS}from'./lofoten-terrain.js';
const DEG=Math.PI/180;export const KNOT=1.943844,FT=3.28084;
export const SPAWN={x:-1100,y:360,z:3000,heading:-1.167,speed:67,throttle:.64};
export const GROUND_PITCH=.19;
export const AIRCRAFT=Object.freeze({
 prop:Object.freeze({name:'AC-07 Touring Prop',groundPitch:.19,cruise:67,max:120,min:18,stall:35,span:5.34,nose:4.35,tail:3.9,rotation:46,landing:76,groundAccel:2.75,groundDrag:.00040,brake:7,thrust:2.02,idle:.47,drag1:.82,drag2:.61,rollAuthority:1.30,pitchAuthority:.71,gear:[[-.89,-1.255,-.5],[.89,-1.255,-.5],[0,-.515,3.32]]}),
 jet:Object.freeze({name:'Citation X · adapted jet',groundPitch:-.0274,cruise:106,max:190,min:31,stall:53,span:5.879,nose:6.075,tail:6.075,rotation:53,landing:92,groundAccel:4.25,groundDrag:.00021,brake:8.5,thrust:3.7,idle:.20,drag1:.72,drag2:.70,rollAuthority:1.22,pitchAuthority:.67,gear:[[-.827,-1.43,-.388],[.827,-1.43,-.388],[0,-1.30536,-4.93857]]}),
 // Civilian Concorde scenic arcade envelope (NOT actual certified performance).
 // Source model real meters, nose -Z; no gear geometry/ground operations.
 concorde:Object.freeze({name:'Concorde · airborne arcade',airborneOnly:true,groundPitch:0,cruise:200,max:350,min:75,stall:87,span:12.322402,nose:31.70722,tail:30.06188,length:61.76910,height:9.50685,maxAltitude:7200,thrust:3.0,idle:.18,drag1:.40,drag2:.60,rollAuthority:.57,pitchAuthority:.40,rotation:0,landing:0,gear:Object.freeze([[0,-2.01755,0]]),bounds:Object.freeze({min:[-12.322402,-2.01755,-31.70722],max:[12.319844,7.48930,30.06188]})})
});
const profile=f=>AIRCRAFT[f.aircraft]||AIRCRAFT.prop;

export const wrapAngle=a=>Math.atan2(Math.sin(a),Math.cos(a)),damp=(v,t,k,dt)=>t+(v-t)*Math.exp(-k*dt);
// ISA-inspired display helper only: IAS proxy is equivalent airspeed, not a
// calibrated pitot/compressibility model. TAS is the simulator velocity.
export function flightInstruments(f){
 const tas=Math.max(0,Number.isFinite(Number(f?.speed))?Number(f.speed):0),h=clamp(Number.isFinite(Number(f?.y))?Number(f.y):0,-500,20000),t=288.15-.0065*Math.min(h,11000),rho0=1.225,rho=rho0*Math.pow(t/288.15,4.25588)*Math.exp(-Math.max(0,h-11000)/6341.6),sound=Math.sqrt(1.4*287.05*t),eas=tas*Math.sqrt(rho/rho0);
 return{tas,ias:eas,eas,mach:tas/sound,density:rho,densityRatio:rho/rho0,speedOfSound:sound,iasKnots:eas*KNOT,tasKnots:tas*KNOT};
}
const smooth01=t=>{t=clamp(t,0,1);return t*t*(3-2*t)};
const cAlpha=17.5*DEG;
function concordeAero(f){const cfg=AIRCRAFT.concorde,inst=flightInstruments(f),q=Math.max(.08,inst.densityRatio*(f.speed/cfg.cruise)**2),liftCoefficient=clamp(.46+2.55*(f.pitch-f.gamma),-.22,1.40),cl=liftCoefficient*(f.alpha>cAlpha?Math.max(.35,1-(f.alpha-cAlpha)*2.9):1),drag=cfg.drag1*q+cfg.drag2*q*(cl/.46)**2+.25*q*smooth01((inst.mach-.72)/.29),available=cfg.thrust*(.69+.31*Math.sqrt(inst.densityRatio));return {q,cl,drag,available,inst};}
function concordeTrim(f){const {q}=concordeAero(f);return clamp((.46/Math.max(.35,q*Math.cos(f.roll))-.46)/2.55,-.13,.18);}
function concordeSpawn(base,departure){
 const high=departure==='high',cruise=departure==='cruise',adjust=departure==='airport'||departure==='leknes',h=cruise?6850:high?5400:1800,sp=cruise?295:high?245:200;
 Object.assign(base,{y:Math.max(h,terrainHeight(base.x,base.z)+550),speed:sp,phase:'airborne',airborneOnly:true,spawnMode:cruise?'cruise':high?'high':'coast',departureAdjusted:adjust,warning:'',boundaryEnded:false,boundaryWarning:false,boundaryDistance:0,boundarySeconds:Infinity,gear:0,engineSpool:.3,rpm:2100,propPhase:0});
 base.pitch=concordeTrim(base);base.alpha=base.pitch;const {drag,available}=concordeAero(base);base.throttle=clamp((drag-AIRCRAFT.concorde.idle)/available,0,1);base.engineSpool=base.throttle;const edge=concordeBoundaryCue(base);base.boundaryDistance=edge.distance;base.boundarySeconds=Number.isFinite(edge.seconds)?edge.seconds:0;base.boundaryWarning=edge.warning;updateConcordeInstruments(base);
 return base;
}
function updateConcordeInstruments(f){const inst=flightInstruments(f);f.ias=inst.ias;f.mach=inst.mach;f.tas=inst.tas;}
export const CONCORDE_CONTACTS=Object.freeze([
 [0,0,-31.70722],[0,0,30.06188],[-12.322402,-.863371,14.38533],[12.319844,-.87719,15.05879],
 [0,-1.45,-16],[0,-1.60,0],[-6.08946,-2.01755,16.38895],[-4.77425,-2.01755,16.38913],[4.75902,-2.01755,16.38913],[6.07424,-2.01755,16.38895],[0,-1.25,23]
]);
// Source mesh extent samples and conservative underside bound. No false
// gear contact: Concorde starts with gear stowed and cannot land locally.
function concordeImpactFloor(f,rendered){const sh=Math.sin(f.heading),ch=Math.cos(f.heading),cp=Math.cos(f.pitch),sp=Math.sin(f.pitch),cr=Math.cos(f.roll),sr=Math.sin(f.roll);let floor=rendered(f.x,f.z)+2.01755;for(let [x,y,z]of CONCORDE_CONTACTS){let x1=x*cr-y*sr,y1=x*sr+y*cr,y2=y1*cp-z*sp,z2=y1*sp+z*cp;floor=Math.max(floor,rendered(f.x+x1*ch-z2*sh,f.z+x1*sh+z2*ch)-y2);}return floor;}
export function concordeBoundaryCue(f,margin=1200){
 const p=toProjected(f.x,f.z),q=toProjected(f.x+Math.sin(f.heading),f.z-Math.cos(f.heading)),de=q.east-p.east,dn=q.north-p.north,b=REGION_BOUNDS;
 const minE=b.minE+margin,maxE=b.maxE-margin,minN=b.minN+margin,maxN=b.maxN-margin;
 const dist=Math.max(0,Math.min(p.east-minE,maxE-p.east,p.north-minN,maxN-p.north));
 const along=[de>1e-6?(maxE-p.east)/de:de<-1e-6?(minE-p.east)/de:Infinity,dn>1e-6?(maxN-p.north)/dn:dn<-1e-6?(minN-p.north)/dn:Infinity].filter(t=>t>=0);
 const seconds=along.length?Math.min(...along)/Math.max(1,Number(f.speed)||1):0;
 return{distance:dist,seconds,warning:dist<Math.max(3500,f.speed*16)||seconds<Math.max(38,Math.min(70,f.speed*.19))};
}

// Actual source model: main wheel centers ±.89,-1,-.5 with radius .255; tail 0,-.4,3.32 radius .115.
// Use their bottom-most contact points transformed by current arcade aircraft attitude.
export function gearHeight(pitch=GROUND_PITCH,roll=0,aircraft='prop'){
 let cp=Math.cos(pitch),sp=Math.sin(pitch),sr=Math.sin(roll),cr=Math.cos(roll),h=0;
 for(let [x,y,z]of(AIRCRAFT[aircraft]||AIRCRAFT.prop).gear)h=Math.max(h,-((x*sr+y*cr)*cp-z*sp));
 return h;
}
export function freshFlight(departure='coast',aircraft='prop'){
 aircraft=Object.hasOwn(AIRCRAFT,aircraft)?aircraft:'prop';const cfg=AIRCRAFT[aircraft];
 const base={...SPAWN,aircraft,speed:cfg.cruise,throttle:aircraft==='jet'?.33:SPAWN.throttle,roll:0,pitch:0,vertical:0,gamma:0,rpm:2120,propPhase:0,rollRate:0,pitchRate:0,yawRate:0,load:1,alpha:0,dist:0,time:0,stall:false,stallGuard:false,controlRoll:0,controlPitch:0,near:0,discovered:[],warning:'',collided:false,crashes:0,cam:'chase',zoom:1,pause:false,phase:'airborne',departed:false,landings:0,brake:false,landingSample:null};
 if(cfg.airborneOnly)return concordeSpawn(base,departure);
 if(departure==='airport'||departure==='leknes'){const a=departure==='leknes'?LEKNES:AIRFIELD,pos=worldRunway(a,0,a.spawnZ);Object.assign(base,{...pos,y:airfieldSurface(pos.x,pos.z)+gearHeight(cfg.groundPitch,0,aircraft),heading:a.heading,speed:0,throttle:0,pitch:cfg.groundPitch,rpm:850,phase:'parked'});}
 else if(departure==='cruise')Object.assign(base,{x:-1100,z:3000,y:6850,heading:-1.167,speed:aircraft==='jet'?159:90,throttle:aircraft==='jet'?.37:.72});
 else if(departure==='high')Object.assign(base,{x:-1100,z:3000,y:1400,heading:-1.167});
 else if(departure==='cloud')Object.assign(base,{x:-1100,z:3000,y:700,heading:-1.167});
 else if(departure==='ridge')Object.assign(base,{x:-2100,z:1500,y:920,heading:-.47});
 else if(departure==='highland')Object.assign(base,{x:900,z:-1800,y:500,heading:0});
 if(base.phase==='airborne')base.y=Math.max(base.y,terrainHeight(base.x,base.z)+175);
 return base;
}
export const isGround=f=>['parked','taxi','takeoff','landed'].includes(f.phase);
function spin(f,dt,stopped=false){const target=stopped?0:850+2050*f.throttle+clamp((f.speed-58)*7,-150,210);f.rpm=damp(f.rpm,stopped?0:clamp(target,850,3050),2.1,dt);f.propPhase=(f.propPhase+f.rpm*Math.PI/30*dt)%(Math.PI*2);}
function crash(f){if(f.phase==='crashed')return;f.phase='crashed';f.collided=true;f.crashes++;f.speed=0;f.throttle=0;f.roll=f.pitch=f.vertical=f.gamma=f.rollRate=f.pitchRate=f.yawRate=0;f.stall=false;f.stallGuard=false;f.alpha=0;f.load=0;f.warning='FLIGHT ENDED — RETRY';f.y=airfieldSurface(f.x,f.z)+gearHeight(f.pitch,f.roll,f.aircraft);}
const OBSTACLE_POINTS=[[0,-.55,-1.8],[0,-1.19,-4.02],[-1.32,.13,-4.02],[1.32,.13,-4.02],[0,.13,-4.35],[-.89,-1.255,-.5],[.89,-1.255,-.5],[-5.34,1.57,-.85],[5.34,1.57,-.85],[-4.75,1.57,.25],[4.75,1.57,.25],[-1.95,.16,3.27],[1.95,.16,3.27],[0,-.515,3.32],[0,1.86,3.16],[0,.12,3.95]];
function obstacleFloor(f){if(!inAirfield(f.x,f.z,-6))return -Infinity;let sh=Math.sin(f.heading),ch=Math.cos(f.heading),cp=Math.cos(f.pitch),sp=Math.sin(f.pitch),cr=Math.cos(f.roll),sr=Math.sin(f.roll),floor=-Infinity;for(let [x,y,z]of(f.aircraft==='jet'?[[0,-.22,-6.25],[-5.95,.18,1.12],[5.95,.18,1.12],[0,.42,5.9],...profile(f).gear]:OBSTACLE_POINTS)){let x1=x*cr-y*sr,y1=x*sr+y*cr,y2=y1*cp-z*sp,z2=y1*sp+z*cp,wx=f.x+x1*ch-z2*sh,wz=f.z+x1*sh+z2*ch,o=airfieldObstacle(wx,wz);if(o>0)floor=Math.max(floor,airfieldSurface(wx,wz)+o-y2);}return floor;}
function groundStep(f,input,dt,r,p,rudder){
 const cfg=profile(f);
 f.brake=!!input.brake;f.warning='';f.stall=false;f.stallGuard=false;f.vertical=f.gamma=f.roll=0;f.load=1;f.alpha=0;f.rollRate=f.pitchRate=0;
 let rawSteer=clamp(rudder-r,-1,1),dead=input.aerobatic?.025:.11,steer=Math.sign(rawSteer)*Math.max(0,(Math.abs(rawSteer)-dead)/(1-dead)),authority=clamp(f.speed/2,0,1),speedFactor=1/(1+f.speed*.08);
 let assist=0;if(!input.aerobatic&&f.speed>12&&onRunway(f.x,f.z,0)&&Math.abs(rawSteer)<.22){const a=nearestAirfield(f.x,f.z),local=localRunway(a,f.x,f.z),north=Math.cos(f.heading-a.heading)>=0,base=a.heading+(north?0:Math.PI),aim=base+clamp(-local.x/100,-.22,.22)*(north?1:-1);assist=clamp(wrapAngle(aim-f.heading)*.85,-.14,.14)*(1-Math.abs(rawSteer)/.22)}
 f.yawRate=damp(f.yawRate,steer*.54*authority*speedFactor+assist,5,dt);f.heading=wrapAngle(f.heading+f.yawRate*dt);
 let accel=cfg.groundAccel*f.throttle-.25-cfg.groundDrag*f.speed*f.speed-(f.brake?cfg.brake:0);
 f.speed=clamp(f.speed+accel*dt,0,cfg.landing+10);if(f.speed<.05&&accel<=0)f.speed=0;
 f.x+=Math.sin(f.heading)*f.speed*dt;f.z-=Math.cos(f.heading)*f.speed*dt;f.dist+=f.speed*dt;f.time+=dt;
 if(!inAirfield(f.x,f.z,5)||obstacleFloor(f)>f.y){crash(f);f.y=Math.max(f.y,obstacleFloor(f));return f;}
 f.pitch=damp(f.pitch,f.speed>24?(cfg.groundPitch+Math.max(0,p)*clamp((f.speed-24)/(cfg.rotation-24),0,1)*.13):cfg.groundPitch,3,dt);
 const runway=onRunway(f.x,f.z,2),aligned=Math.abs(Math.sin(f.heading-nearestAirfield(f.x,f.z).heading))<.36;
 f.y=airfieldSurface(f.x,f.z)+gearHeight(f.pitch,0,f.aircraft);
 const old=f.phase;
 // Keep the 'landed' status until new deliberate power brings the aircraft back to taxi.
 if(old==='landed'&&f.throttle<.25)f.phase='landed';else f.phase=f.speed<.05?'parked':f.speed>=24&&runway&&aligned?'takeoff':'taxi';
 if(!f.brake&&runway&&aligned&&f.speed>=cfg.rotation&&p>.20){
  f.phase='airborne';f.departed=true;f.pitch=f.aircraft==='jet'?.17:.23;f.gamma=.055;f.vertical=f.speed*Math.sin(f.gamma);f.y=airfieldSurface(f.x,f.z)+gearHeight(f.pitch,0,f.aircraft)+.22;f.warning='';
 }
 spin(f,dt);return f;
}
// Civilian scenic arcade dynamics. Smooth throttle spool and profile-sized
// control rates are deliberately designed for this map, not actual flight training.
function simulateConcorde(f,input,dt){
 const cfg=AIRCRAFT.concorde;if(f.pause||f.phase==='boundary')return f;if(f.phase==='crashed'){f.engineSpool=damp(f.engineSpool||0,0,.8,dt);spin(f,dt,true);return f;}
 if(f.phase!=='airborne')return concordeSpawn(f,'coast');
 dt=clamp(dt,0,.065);
 let r=clamp(Number(input.roll)||0,-1,1),p=clamp(Number(input.pitch)||0,-1,1),rudder=clamp(Number(input.rudder)||0,-1,1),acro=!!input.aerobatic,sensitivity=clamp(Number(input.sensitivity)||1,.55,1.35);
 f.controlRoll=damp(f.controlRoll||0,r,Math.abs(r)<.02?8.2:7.2,dt);f.controlPitch=damp(f.controlPitch||0,p,Math.abs(p)<.02?8.2:6.6,dt);
 f.throttle=clamp(f.throttle+(Number(input.throttle)||0)*dt*.34,0,1);f.engineSpool=damp(f.engineSpool??f.throttle,f.throttle,f.throttle>(f.engineSpool||0)?.76:.54,dt);f.brake=false;
 const {q,inst}=concordeAero(f),authority=clamp(Math.sqrt(q),.42,1)*mixAuthority(q),expo=v=>v*(.72+.28*v*v),rr=expo(f.controlRoll),pp=expo(f.controlPitch);
 const stallSpeed=cfg.stall/Math.sqrt(Math.max(.25,inst.densityRatio)*Math.max(.48,Math.cos(f.roll)));
 f.alpha=wrapAngle(f.pitch-f.gamma);const stalled=f.stall?!(f.speed>stallSpeed*1.09&&f.alpha<12*DEG):f.speed<stallSpeed||f.alpha>cAlpha;
 f.stall=stalled;if(acro||p<.15)f.stallGuard=false;else if(stalled)f.stallGuard=true;
 const bankLimit=(acro?63:48)*DEG;
 const trim=concordeTrim(f)+f.gamma*.25;
 let rollDemand=clamp(rr*cfg.rollAuthority*sensitivity+(acro?0:-f.roll*.80*(1-Math.abs(rr))),-.65,.65)*authority;
 let pitchDemand=clamp(pp*cfg.pitchAuthority*sensitivity+(acro?0:(trim-f.pitch)*1.2*(1-Math.abs(pp))),-.48,.46)*authority;
 if(!acro&&(stalled||f.stallGuard))pitchDemand=Math.min(pitchDemand,clamp((f.gamma-.075-f.pitch)*1.45,-.44,-.025)*authority);
 f.rollRate=damp(f.rollRate,rollDemand,4.5,dt);f.pitchRate=damp(f.pitchRate,pitchDemand,4.1,dt);
 f.roll=clamp(f.roll+f.rollRate*dt,-bankLimit,bankLimit);f.pitch=clamp(f.pitch+f.pitchRate*dt,-26*DEG,25*DEG);
 if(Math.abs(f.roll)>=bankLimit&&Math.sign(f.rollRate)===Math.sign(f.roll))f.rollRate=0;
 if((f.pitch>=25*DEG&&f.pitchRate>0)||(f.pitch<=-26*DEG&&f.pitchRate<0))f.pitchRate=0;
 f.alpha=wrapAngle(f.pitch-f.gamma);
 const state=concordeAero(f),lift=9.81*state.q*state.cl/.46,drag=state.drag+(stalled?1.05:0)+.15*Math.abs(rudder),thrust=cfg.idle+state.available*f.engineSpool;
 f.speed=clamp(f.speed+(thrust-drag-9.81*Math.sin(f.gamma))*dt,cfg.min,cfg.max);
 const gd=(lift*Math.cos(f.roll)-9.81*Math.cos(f.gamma))/Math.max(70,f.speed)-(acro?.045:.20)*f.gamma;
 f.gamma=clamp(f.gamma+gd*dt,-.55,.43);f.load=lift/9.81;f.vertical=f.speed*Math.sin(f.gamma);
 const yawTarget=-lift*Math.sin(f.roll)/Math.max(70,f.speed*Math.cos(f.gamma))+rudder*.075*authority;
 f.yawRate=damp(f.yawRate,clamp(yawTarget,-.24,.24),2.2,dt);f.heading=wrapAngle(f.heading+f.yawRate*dt);
 const h=f.speed*Math.cos(f.gamma),nx=f.x+Math.sin(f.heading)*h*dt,nz=f.z-Math.cos(f.heading)*h*dt;
 // A map limit is a safe end of this arcade flight, NOT a crash/impact. Never
 // teleport or slide along the raster edge; preserve last in-bounds pose.
 if(!insideLofoten(nx,nz,1200)){f.phase='boundary';f.boundaryEnded=true;f.boundaryWarning=true;f.boundaryDistance=concordeBoundaryCue(f).distance;f.boundarySeconds=0;f.warning='MAPPED SCENERY LIMIT — RESTART';f.speed=0;f.throttle=0;f.vertical=0;f.engineSpool=0;updateConcordeInstruments(f);return f;}
 f.x=nx;f.z=nz;f.y+=f.vertical*dt;f.dist+=h*dt;f.time+=dt;f.rpm=850+2050*f.engineSpool;f.propPhase=0;f.gear=0;
 if(f.y>cfg.maxAltitude){f.y=cfg.maxAltitude;if(f.vertical>0){f.vertical=0;f.gamma=Math.min(0,f.gamma);}}
 const rendered=(x,z)=>inAirfield(x,z)?airfieldSurface(x,z):Math.max(airfieldSurface(x,z),input.surfaceHeight?.(x,z)??-Infinity);
 const floor=concordeImpactFloor(f,rendered),sh=Math.sin(f.heading),ch=Math.cos(f.heading);f.near=Math.max(0,f.y-floor);let ahead=-Infinity;
 for(const t of [2,4,7])ahead=Math.max(ahead,rendered(f.x+sh*h*t,f.z-ch*h*t));
 const edge=concordeBoundaryCue(f);f.boundaryWarning=edge.warning;f.boundaryDistance=edge.distance;f.boundarySeconds=edge.seconds;
 f.warning=f.stall?'LOW AIRSPEED — LOWER NOSE':f.near<80||ahead>f.y-60?'TERRAIN AHEAD — CLIMB':edge.warning?'MAPPED SCENERY EDGE — TURN BACK':f.speed>cfg.max*.94?'ARCADE SPEED LIMIT':f.y>cfg.maxAltitude-90?'ARCADE ALTITUDE LIMIT':'';
 if(f.y<=floor){crash(f);f.y=Math.max(f.y,floor);f.engineSpool=0;updateConcordeInstruments(f);return f;}
 for(let i=0;i<BEACONS.length;i++){let b=safeBeacon(BEACONS[i]);if(!f.discovered.includes(i)&&Math.hypot(f.x-b.x,f.y-b.y,f.z-b.z)<190)f.discovered.push(i);}
 updateConcordeInstruments(f);return f;
}
function mixAuthority(q){return 1-.29*smooth01((q-1.45)/1.20);}
export function simulate(f,input,dt){
 if(f.aircraft==='concorde')return simulateConcorde(f,input,dt);
 if(f.pause)return f;dt=clamp(dt,0,.065);if(f.phase==='crashed'){spin(f,dt,true);return f;}
 const r=clamp(input.roll||0,-1,1),p=clamp(input.pitch||0,-1,1),rudder=clamp(input.rudder||0,-1,1),acro=!!input.aerobatic;
 f.controlRoll=damp(f.controlRoll,r,8,dt);f.controlPitch=damp(f.controlPitch,p,8,dt);f.throttle=clamp(f.throttle+(input.throttle||0)*dt*.40,0,1);f.brake=!!input.brake;
 if(isGround(f))return groundStep(f,input,dt,r,p,rudder);
 const cfg=profile(f),air=clamp(Math.exp(-(f.y-445)/8700),.38,1.12),q=air*(f.speed/cfg.cruise)**2,authority=clamp(q,.32,1),bankMax=(acro?85:62)*DEG;
 const sensitivity=clamp(Number(input.sensitivity)||1,.55,1.35),expo=v=>v*(.76+.24*v*v),rollCmd=expo(r),pitchCmd=expo(p);
 const stallSpeed=cfg.stall/Math.sqrt(air*Math.max(.34,Math.cos(f.roll))),alphaLimit=18*DEG;
 f.alpha=wrapAngle(f.pitch-f.gamma);
 const stalled=f.stall?!(f.speed>stallSpeed*1.09&&f.alpha<13*DEG):f.speed<stallSpeed||f.alpha>alphaLimit;
 f.stall=stalled;
 if(acro||p<.15)f.stallGuard=false;else if(stalled)f.stallGuard=true;
 const rollDemand=clamp(rollCmd*cfg.rollAuthority*sensitivity+(acro?0:-f.roll*.95*(1-Math.abs(r))),-1.3,1.3)*authority;
 const trimPitch=acro?0:clamp((.46/Math.max(.33,q*Math.cos(f.roll))-.46)/3.2+f.gamma*.25,-.135,.16);
 let pitchDemand=clamp(pitchCmd*cfg.pitchAuthority*sensitivity+(acro?0:(trimPitch-f.pitch)*1.15*(1-Math.abs(p))),-.74,.74)*authority;
 if(!acro&&(stalled||f.stallGuard)){const recovery=stalled?clamp(f.gamma+6*DEG,-.5,-.07):0;pitchDemand=Math.min(pitchDemand,clamp((recovery-f.pitch)*1.9,-.64,.22)*authority)}
 f.rollRate=damp(f.rollRate,rollDemand,6.6,dt);f.pitchRate=damp(f.pitchRate,pitchDemand,5.2,dt);
 const maxUp=(acro?38:32)*DEG,maxDown=(acro?37:34)*DEG;
 f.roll=clamp(f.roll+f.rollRate*dt,-bankMax,bankMax);f.pitch=clamp(f.pitch+f.pitchRate*dt,-maxDown,maxUp);
 if((f.roll>=bankMax&&f.rollRate>0)||(f.roll<=-bankMax&&f.rollRate<0))f.rollRate=0;
 if((f.pitch>=maxUp&&f.pitchRate>0)||(f.pitch<=-maxDown&&f.pitchRate<0))f.pitchRate=0;
 f.alpha=wrapAngle(f.pitch-f.gamma);
 const cl=clamp(.46+3.2*f.alpha,-.25,1.44)*(f.alpha>alphaLimit?Math.max(.35,1-(f.alpha-alphaLimit)*2.8):1);
 const lift=9.81*q*cl/.46,drag=cfg.drag1*q+cfg.drag2*q*(cl/.46)**2+.22*Math.abs(rudder)+(stalled?1.3:0);
 spin(f,dt);
 const thrust=(cfg.thrust*f.throttle+cfg.idle)*(1.15-.15*clamp(f.speed/cfg.cruise,.2,1.8));
 f.speed=clamp(f.speed+(thrust-drag-9.81*Math.sin(f.gamma))*dt,cfg.min,cfg.max);
 const gammaDot=(lift*Math.cos(f.roll)-9.81*Math.cos(f.gamma))/Math.max(24,f.speed)-(acro?.05:.30)*(f.gamma-f.pitch);
 f.gamma=clamp(f.gamma+gammaDot*dt,-.82,.66);f.load=lift/9.81;f.vertical=f.speed*Math.sin(f.gamma);
 const yawTarget=-lift*Math.sin(f.roll)/Math.max(24,f.speed*Math.cos(f.gamma))+rudder*.22*authority;
 f.yawRate=damp(f.yawRate,clamp(yawTarget,-.65,.65),3.7,dt);f.heading=wrapAngle(f.heading+f.yawRate*dt);
 const h=f.speed*Math.cos(f.gamma);f.x+=Math.sin(f.heading)*h*dt;f.z-=Math.cos(f.heading)*h*dt;f.y+=f.vertical*dt;f.dist+=h*dt;f.time+=dt;
 const rendered=(x,z)=>inAirfield(x,z)?airfieldSurface(x,z):Math.max(airfieldSurface(x,z),input.surfaceHeight?.(x,z)??-Infinity);const floor=rendered(f.x,f.z)+gearHeight(f.pitch,f.roll,f.aircraft),obstacle=airfieldObstacle(f.x,f.z);
 const sh=Math.sin(f.heading),ch=Math.cos(f.heading),cp=Math.cos(f.pitch),sp=Math.sin(f.pitch),cr=Math.cos(f.roll),sr=Math.sin(f.roll);
 // Model-derived body sample points, transformed with the same local attitude
 // and heading as the displayed aircraft; high-wing prop no longer uses old low wing points.
 const contacts=f.aircraft==='jet'?[[0,-.22,-6.25],[-5.95,.18,1.12],[5.95,.18,1.12],[0,.42,5.9],...cfg.gear]:OBSTACLE_POINTS;
 let impactFloor=floor;
 for(const [x,y,z] of contacts){let x1=x*cr-y*sr,y1=x*sr+y*cr,y2=y1*cp-z*sp,z2=y1*sp+z*cp;impactFloor=Math.max(impactFloor,rendered(f.x+x1*ch-z2*sh,f.z+x1*sh+z2*ch)-y2);}
 const ahead=rendered(f.x+sh*f.speed*3,f.z-ch*f.speed*3);
 f.near=Math.max(0,f.y-impactFloor);let landingApproach=onRunway(f.x,f.z,2)&&Math.abs(Math.sin(f.heading-nearestAirfield(f.x,f.z).heading))<.50&&Math.abs(f.roll)<.28&&f.vertical>=-7.5&&f.vertical<=.25&&f.speed<=cfg.landing&&f.pitch>-.24;let lowClearance=f.near<35&&!(inAirfield(f.x,f.z)&&f.vertical>0&&f.departed)&&!landingApproach;f.warning=f.stall?(f.speed<stallSpeed*1.04?'LOW AIRSPEED':'STALL — LOWER NOSE'):f.stallGuard?(lowClearance?'RELEASE CLIMB · PULL UP':'RELEASE CLIMB INPUT'):lowClearance?'PULL UP':ahead>f.y-35&&!landingApproach?'TERRAIN AHEAD':'';
 if(obstacleFloor(f)>f.y){crash(f);f.y=Math.max(f.y,obstacleFloor(f));return f;}
 if(f.y<=impactFloor){
  const gentle=onRunway(f.x,f.z,2)&&Math.abs(Math.sin(f.heading-nearestAirfield(f.x,f.z).heading))<.50&&Math.abs(f.roll)<.28&&f.vertical>=-7.5&&f.vertical<=.25&&f.speed<=cfg.landing&&f.pitch>-.24;
  if(gentle){const a=nearestAirfield(f.x,f.z),rw=localRunway(a,f.x,f.z),north=Math.cos(f.heading-a.heading)>=0,runwayHeading=wrapAngle(a.heading+(north?0:Math.PI));f.landingSample=Object.freeze({time:f.time,x:f.x,y:f.y,z:f.z,aircraft:f.aircraft,runway:a.id,runwayName:a.name,speed:f.speed,tas:f.speed,sinkRate:Math.max(0,-f.vertical),vertical:f.vertical,bank:f.roll,pitch:f.pitch,heading:f.heading,headingError:wrapAngle(f.heading-runwayHeading),lateralOffset:rw.x,thresholdDistance:(a.threshold||a.runwayLength/2)-(north?rw.z:-rw.z)});f.phase='landed';f.landings++;f.throttle=0;f.y=airfieldSurface(f.x,f.z)+gearHeight(cfg.groundPitch,0,f.aircraft);f.speed=Math.max(0,h*.96);f.pitch=cfg.groundPitch;f.roll=f.vertical=f.gamma=f.rollRate=f.pitchRate=f.yawRate=0;f.warning='';f.stall=false;f.stallGuard=false;f.load=1;}
  else{crash(f);f.y=Math.max(f.y,impactFloor);return f;}
 }
 if(!insideLofoten(f.x,f.z,1800))f.warning='MAPPED SCENERY EDGE — TURN BACK';if(!insideLofoten(f.x,f.z,1000)){const q=clampToLofoten(f.x,f.z,1000);f.x=q.x;f.z=q.z;}
 // Prevent sudden heading reversals. Soft boundary keeps the aircraft at the edge and allows player to turn back.
 
 if(f.y>7200){f.y=7200;if(f.vertical>0){f.vertical=0;f.gamma=Math.min(0,f.gamma);}}
 for(let i=0;i<BEACONS.length;i++){const b=safeBeacon(BEACONS[i]);if(!f.discovered.includes(i)&&Math.hypot(f.x-b.x,f.y-b.y,f.z-b.z)<190)f.discovered.push(i)}
 return f;
}
export function nearestBeacon(f){let best=null;for(let i=0;i<BEACONS.length;i++){if(f.discovered.includes(i))continue;let b=safeBeacon(BEACONS[i]),d=Math.hypot(b.x-f.x,b.y-f.y,b.z-f.z);if(!best||d<best.d)best={...b,d,index:i}}return best}
