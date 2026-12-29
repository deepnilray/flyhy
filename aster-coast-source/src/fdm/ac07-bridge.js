import {toProjected,toWorld} from '../data/world-frame.js';
const files=['aircraft/ac07/ac07.xml','engine/ac07_engine.xml','engine/ac07_prop.xml'];
const FT=1/.3048,KNOT=.5144444444444445,DEG=180/Math.PI,DT=1/60;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),move=(a,b,d)=>a+clamp(b-a,-d,d);
export function makeProjection(proj4){
 const utm=proj4('EPSG:4326','+proj=utm +zone=33 +datum=WGS84 +units=m +no_defs');
 const fromWorld=(x,z)=>{const {east,north}=toProjected(x,z);const [lon,lat]=utm.inverse([east,north]);return {lon,lat}};
 const fromGeo=(lon,lat)=>{const [e,n]=utm.forward([lon,lat]);return toWorld(e,n)};
 function axes(lon,lat){const p=fromGeo(lon,lat),n=fromGeo(lon,lat+1e-5),e=fromGeo(lon+1e-5,lat);
  let nx=n.x-p.x,nz=n.z-p.z,ex=e.x-p.x,ez=e.z-p.z,nn=Math.hypot(nx,nz),en=Math.hypot(ex,ez);
  return {nx:nx/nn,nz:nz/nn,ex:ex/en,ez:ez/en};}
 function fromTrueHeading(lon,lat,heading){const a=axes(lon,lat),n=Math.cos(heading),e=Math.sin(heading);return Math.atan2(n*a.nx+e*a.ex,-(n*a.nz+e*a.ez));}
 function toTrueHeading(x,z,heading){const g=fromWorld(x,z),a=axes(g.lon,g.lat),wx=Math.sin(heading),wz=-Math.cos(heading);return Math.atan2(wx*a.ex+wz*a.ez,wx*a.nx+wz*a.nz);}
 return {fromWorld,fromGeo,fromTrueHeading,toTrueHeading};
}
export async function createCivilianFdmBridge({projection,surfaceHeight,loadFile,JSBSimSdk,moduleFactory,wasmModuleUrl,wasmBinaryUrl,controlFrame='core-solver'}){
 if(typeof surfaceHeight!=='function'||!projection||!['pilot','core-solver'].includes(controlFrame))throw TypeError('Measured surface/projection/control convention required');
 const sdk=await JSBSimSdk.create({moduleFactory,moduleUrl:wasmModuleUrl,wasmUrl:wasmBinaryUrl,log:{console:false}});
 // SDK beta calls a nonexistent module.destroy in this embind build. Release
 // the native FGFDMExec explicitly as well as cleaning up wrapper listeners.
 let closed=false;
 function close(){if(closed)return;closed=true;const handle=sdk.exec;sdk.destroy();if(handle?.isDeleted?.()===false)handle.delete()}
 const sourceErrors=[];sdk.on('stderr',e=>sourceErrors.push(e.message));
 try{for(const file of files)sdk.writeDataFile(file,await loadFile(file));if(!sdk.loadModel('ac07'))throw Error('Original AC-07 XML load failed')}catch(e){close();throw e}
 const set=(k,v)=>sdk.setPropertyValue(k,v),get=k=>sdk.getPropertyValue(k);
 sdk.setDt(DT);
 let initialized=false,state=null,phase='parked',airTicks=0,groundTicks=0,airborneBefore=false,controls={pitch:0,roll:0,rudder:0,throttle:0,flaps:0,trimPitch:0},last=null;
 function terrainAt(x,z){const h=Number(surfaceHeight(x,z));if(!Number.isFinite(h))throw Error('Invalid core terrain sample');return Math.max(0,h)}
 function read(){
  const lon=get('position/long-gc-deg'),lat=get('position/lat-geod-deg'),p=projection.fromGeo(lon,lat);
  const trueHeading=get('attitude/heading-true-rad'),wow=get('gear/wow')!==0,ground=terrainAt(p.x,p.z),y=get('position/h-sl-ft')*.3048;
  const roll=get('attitude/roll-rad'),pitch=get('attitude/pitch-rad'),ias=get('velocities/vc-kts'),tas=get('velocities/vtrue-kts'),gs=get('velocities/vg-fps')*.3048,vertical=get('velocities/h-dot-fps')*.3048;
  const te=get('velocities/v-east-fps'),tn=get('velocities/v-north-fps');
  const v={...p,y,ground,near:y-ground,heading:projection.fromTrueHeading(lon,lat,trueHeading),trueHeadingDeg:(trueHeading*DEG+360)%360,trueTrackDeg:gs>.15?(Math.atan2(te,tn)*DEG+360)%360:(trueHeading*DEG+360)%360,mach:get('velocities/mach'),trimNorm:controls.trimPitch,flapTarget:controls.flaps,
   pitch,roll:-roll,fdmRoll:roll,fdmYawRate:get('velocities/r-rad_sec'),fdmPitchRate:get('velocities/q-rad_sec'),fdmRollRate:get('velocities/p-rad_sec'),
   alpha:get('aero/alpha-rad'),beta:get('aero/beta-rad'),gamma:Math.atan2(vertical,Math.max(.1,gs)),speed:tas*KNOT,tas:tas*KNOT,ias:ias*KNOT,iasKnots:ias,tasKnots:tas,groundSpeed:gs,vertical,vy:vertical,worldGeo:{lat,lon},
   time:get('simulation/sim-time-sec'),wow,rpm:get('propulsion/engine/engine-rpm'),gear:1,flaps:get('fcs/flap-pos-norm'),throttle:controls.throttle,
   controlPitch:controls.pitch,controlRoll:controlFrame==='core-solver'?-controls.roll:controls.roll,controlRudder:controls.rudder,
   elevatorPos:get('fcs/elevator-pos-norm'),aileronPos:get('fcs/left-aileron-pos-norm'),rudderPos:get('fcs/rudder-pos-norm'),
   contacts:[0,1,2].map(i=>{const prefix=i?'gear/unit['+i+']/':'gear/unit/';return {wow:get(prefix+'WOW')!==0,compressionMetres:get(prefix+'compression-ft')*.3048}})};
  if(![v.x,v.y,v.z,v.speed,v.pitch,v.roll,v.vertical].every(Number.isFinite))throw Error('Civilian FDM returned nonfinite state');
  if(last){v.vx=(v.x-last.x)/DT;v.vz=(v.z-last.z)/DT;v.dist=(state?.dist??0)+Math.hypot(v.x-last.x,v.z-last.z);}
  else {v.vx=Math.sin(v.heading)*gs;v.vz=-Math.cos(v.heading)*gs;v.dist=0}
  if(wow){groundTicks++;airTicks=0;}else{airTicks++;groundTicks=0;}
  // Contact chatter on spring gear is not a teleport or automatic airborne transition.
  if(airTicks>=12&&v.near>(phase==='landed'?2.5:1.6)){airborneBefore=true;phase='airborne';}
  else if(airborneBefore&&groundTicks>=9&&phase==='airborne')phase='landed';
  else if(!airborneBefore&&wow)phase=gs<1?'parked':gs<8?'taxi':'takeoff';
  v.phase=phase;v.track=gs>.15?Math.atan2(v.vx,-v.vz):v.heading;last=v;return v;
 }
 return Object.freeze({
  // Initial conditions use the project's existing fictional tailwheel geometry.
  // One sandbox flight only; production reset/migration still requires QA.
  initialize({x,z,y,heading=0,speedKnots=90,onGround=false,pitchDeg=3,gammaDeg=0,levelTrim=false,throttle=.55,flaps=0}){
   if(initialized)throw Error('Create new isolated civilian engine for a different flight');
   const geo=projection.fromWorld(x,z),ground=terrainAt(x,z);
   const init={'ic/lat-geod-deg':geo.lat,'ic/long-gc-deg':geo.lon,'ic/psi-true-deg':projection.toTrueHeading(x,z,heading)*DEG,
     'ic/terrain-elevation-ft':ground*FT,'ic/phi-deg':0,'ic/theta-deg':onGround?10.9:pitchDeg};
   if(onGround)Object.assign(init,{'ic/h-agl-ft':3.78,'ic/u-fps':0,'ic/v-fps':0,'ic/w-fps':0});
   else Object.assign(init,{'ic/h-sl-ft':y*FT,'ic/vc-kts':speedKnots,'ic/gamma-deg':gammaDeg});
   for(const[k,v] of Object.entries(init))set(k,v);
   if(!sdk.runIc())throw Error('Civilian initial conditions failed');
   controls.throttle=clamp(throttle,0,1);controls.flaps=clamp(flaps,0,1);airborneBefore=!onGround;phase=onGround?'parked':'airborne';
   set('fcs/mixture-cmd-norm',1);set('propulsion/set-running',-1);set('fcs/throttle-cmd-norm',controls.throttle);set('fcs/flap-cmd-norm',controls.flaps);
   if(levelTrim&&!onGround){
    // The coast preset begins in genuine aerodynamic equilibrium, once. This
    // is native JSBSim initialization, not a level-flight pilot or a force.
    sdk.doTrim(1); // pinned upstream TrimMode.tFull
    if(get('simulation/trim-completed')!==1)throw Error('AC-07 coast initial trim did not converge');
    controls.throttle=clamp(get('fcs/throttle-cmd-norm'),0,1);
    for(const [axis,primary] of [['pitch','elevator'],['roll','aileron'],['yaw','rudder']]){
     const k='fcs/'+axis+'-trim-cmd-norm',control='fcs/'+primary+'-cmd-norm';
     const bias=clamp(get(k)+get(control),-1,1);set(k,bias);set(control,0);
     if(axis==='pitch')controls.trimPitch=-bias;
    }
   }
   initialized=true;state=read();return {...state};
  },
  step(command,dt=DT){
   if(!initialized||Math.abs(dt-DT)>1e-9)throw Error('Civilian FDM requires fixed 60Hz initialized clock');
   const roll=clamp(Number(command.roll)||0,-1,1),rudder=clamp(Number(command.rudder)||0,-1,1),pitch=clamp(Number(command.pitch)||0,-1,1);
   controls.pitch=move(controls.pitch,pitch,dt*3);controls.roll=move(controls.roll,controlFrame==='core-solver'?-roll:roll,dt*3);controls.rudder=move(controls.rudder,rudder,dt*3);
   controls.throttle=Number.isFinite(command.throttleSet)?clamp(command.throttleSet,0,1):Number.isFinite(command.powerNudge)?clamp(controls.throttle+command.powerNudge,0,1):clamp(controls.throttle+(Number(command.throttle)||0)*dt*.65,0,1);
   controls.trimPitch=clamp(controls.trimPitch+(Number(command.trim)||0)*dt*.22,-.6,.6);
   if(Number.isFinite(command.flaps))controls.flaps=clamp(command.flaps,0,1);else if(command.flapsToggle)controls.flaps=(Math.round(controls.flaps*2)+1)%3/2;
   const brake=clamp(Number(command.brake)||0,0,1);
   set('fcs/elevator-cmd-norm',-controls.pitch);set('fcs/pitch-trim-cmd-norm',-controls.trimPitch);set('fcs/aileron-cmd-norm',controls.roll);set('fcs/rudder-cmd-norm',-controls.rudder);set('fcs/steer-cmd-norm',-controls.rudder);
   set('fcs/throttle-cmd-norm',controls.throttle);set('fcs/flap-cmd-norm',controls.flaps);set('fcs/left-brake-cmd-norm',clamp(Number.isFinite(command.leftBrake)?command.leftBrake:brake,0,1));set('fcs/right-brake-cmd-norm',clamp(Number.isFinite(command.rightBrake)?command.rightBrake:brake,0,1));
   // Current published SDK permits scalar terrain elevation, but not a
   // custom per-wheel normal/height callback. Never claim wheel-scale DEM.
   const w=command.wind;if(w&&[w.x,w.y,w.z].every(Number.isFinite)){const h=Math.hypot(w.x,w.z),bearing=h?projection.toTrueHeading(state.x,state.z,Math.atan2(w.x,-w.z)):0;set('atmosphere/wind-north-fps',h*Math.cos(bearing)*FT);set('atmosphere/wind-east-fps',h*Math.sin(bearing)*FT);set('atmosphere/wind-down-fps',-w.y*FT);}
   set('position/terrain-elevation-asl-ft',terrainAt(state.x,state.z)*FT);
   if(!sdk.run())throw Error('Civilian FDM run stopped unexpectedly');
   state=read();return {...state};
  },
  dispose:close,
  state:()=>state?structuredClone(state):null,
  info:()=>({engine:'JSBSim 1.2.4 WASM',model:'Original Aster Coast AC-07 tailwheel private evaluation',contact:'JSBSim wheels + measured center terrain scalar; no per-wheel callback',controlFrame,sourceErrors:[...sourceErrors]})
 });
}
