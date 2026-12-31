import {createCivilianFdmBridge,makeProjection} from './ac07-bridge.js';
import {createAc07Assist} from './ac07-assist.js';
import {assessFieldPatch,assessFieldTouchdown} from './free-field-contact.js';
import {toProjected} from '../data/world-frame.js';
const url=p=>new URL(p,new URL('fdm/',document.baseURI)).href;
let deps=null;
async function load(){
 const [sdk]=await Promise.all([import(/* @vite-ignore */ url('sdk/index.js')),import(/* @vite-ignore */ url('proj4.js'))]);
 const xml=new Map(await Promise.all(['aircraft/ac07/ac07.xml','engine/ac07_engine.xml','engine/ac07_prop.xml'].map(async name=>{const r=await fetch(url('original-ac07/'+name));if(!r.ok)throw Error('AC-07 asset unavailable: '+name);return [name,await r.text()]})));
 // Reuse a single compiled module/memory. Each flight still gets its own
 // FGFDMExec and command/terrain state; the aircraft files are immutable.
 const moduleUrl=url('sdk/wasm/jsbsim_wasm.mjs'),wasmUrl=url('sdk/wasm/jsbsim_wasm.wasm');
 const module=await sdk.loadJSBSimModule({moduleUrl,wasmUrl,log:{console:false}});
 const moduleFactory=async()=>module;
 return {JSBSimSdk:sdk.JSBSimSdk,moduleFactory,wasmModuleUrl:url('sdk/wasm/jsbsim_wasm.mjs'),wasmBinaryUrl:url('sdk/wasm/jsbsim_wasm.wasm'),projection:makeProjection(globalThis.proj4),loadFile:name=>xml.get(name),controlFrame:'core-solver'};
}

const D=Math.PI/180,wrap=x=>Math.atan2(Math.sin(x),Math.cos(x));
const winds={overcast:[3,0,-1.5,.5],rain:[5,.1,-3,1],snow:[4,-.1,-2,.8],maritime:[6,0,-4,1.8],clear:[0,0,0,0]};
// AC-07 XML structural locations (right,up,aft) in metres, not the legacy mesh.
const contacts=[[-5.34,1.57,-.85],[5.34,1.57,-.85],[0,.13,-4.35],[0,.12,3.95]],wheels=[[-.89,-1.255,-.5],[.89,-1.255,-.5],[0,-.515,3.32]];
const inside=(x,z)=>{const p=toProjected(x,z);return p.east>=415200&&p.east<498000&&p.north>=7528200&&p.north<7588200};
function runwayLocal(a,x,z){const dx=x-a.x,dz=z-a.z,s=Math.sin(a.heading),c=Math.cos(a.heading);return{x:dx*c+dz*s,z:dz*c-dx*s}}
function runwayGeometry(s,a){const p=runwayLocal(a,s.x,s.z),v=runwayLocal(a,a.x+s.vx,a.z+s.vz);
 const dir=v.z<0?1:-1,heading=a.heading+(dir===1?0:Math.PI);return{p,v,dir,heading,headingError:Math.abs(wrap(s.heading-heading)),trackError:Math.abs(Math.atan2(v.x,Math.abs(v.z))),entry:Math.max(0,p.z*dir-a.runwayLength*.5+2),remaining:p.z*dir+a.runwayLength*.5-2};}
function contactLocations(s,geometry=contacts){const cr=Math.cos(s.roll),sr=Math.sin(s.roll),cp=Math.cos(s.pitch),sp=Math.sin(s.pitch),ch=Math.cos(s.heading),sh=Math.sin(s.heading);
 return geometry.map(([u,v,w])=>{const dx=u*cr-v*sr,dy=u*sr+v*cr,h=dy*cp-w*sp,l=dy*sp+w*cp;return [dx*ch-l*sh,dx*sh+l*ch,h]});}
function obstacle(cmd,x,z){return cmd.obstacleTop?.(x,z)??-Infinity}
export async function createRuntime(s,world,providedDeps=null,{allowFieldLanding=false}={}){
 const surfaceHeight=world.terrainHeight,dep=providedDeps??await(deps??=load().catch(e=>{deps=null;throw e})),bridge=await createCivilianFdmBridge({...dep,surfaceHeight});let disposed=false,contact=null,fieldRollout=false,lastFieldCheck=null,introGroundSteeringReleased=false;
 const assist=createAc07Assist(world),mode=s.physicsMode==='accessible'?'accessible':'full';
 function crash(reason){s.phase='crashed';s.crashes=(s.crashes||0)+1;s.warning='SORTIE ENDED · '+reason;s.collided=true;}
 try{const ground=['parked','taxi','takeoff','landed'].includes(s.phase),app=s.approachStart;
 const init=bridge.initialize({x:s.x,z:s.z,y:s.y,heading:s.heading,onGround:ground,speedKnots:ground?0:app?82:92,levelTrim:!ground&&!app,throttle:ground?0:app?.3:Math.max(.4,Math.min(.8,s.throttle)),pitchDeg:ground?10.9:app?5:3,gammaDeg:app?-3:0,flaps:app?.5:0});
 Object.assign(s,init,{fdmModel:'ac07-jsbsim',physicsMode:mode,aircraft:'prop',pause:false,warning:'',departed:!ground,gear:1,gearTarget:1,flapTarget:app?.5:0,landings:0,crashes:0,landingSample:null,brake:false,brakePressure:0,cam:'cockpit',speed:ground?init.groundSpeed:init.tas});
 return {step(s,cmd,dt){if(disposed)throw Error('Released flight engine');if(s.phase==='crashed')return s;
 const [wx,wy,wz,am]=winds[cmd.weather]??winds.clear,t=s.time,wind=cmd.wind??{x:wx+am*Math.sin(.37*t+s.x*.0009),y:wy+.25*am*Math.sin(.71*t+s.z*.0013),z:wz+.7*am*Math.sin(.53*t+s.z*.0006)};
 const before=s.phase,previousWow=s.wow,previousVertical=s.vertical,rot=s.propPhase||0;
 // Introductory Full-mode ground neutral steering only. Explicit lateral
 // input immediately hands complete steering back to the player for this
 // sortie. Pitch, roll, brakes, throttle, native forces and airborne flight
 // remain direct. Accessible mode retains its original flight-assist law.
 if(cmd.introGroundSteering&&(Math.abs(cmd.rudder||0)>.05||Math.abs(cmd.roll||0)>.05))introGroundSteeringReleased=true;
 let controls={...cmd,wind};
 if(mode==='accessible'&&!(allowFieldLanding===true&&s.wow&&!world.inAirfield(s.x,s.z,0)))controls=assist(s,controls,dt);
 else if(mode==='full'&&cmd.introGroundSteering&&!introGroundSteeringReleased&&!s.departed&&s.wow&&!(cmd.brake>.5)){
  controls={...controls,rudder:assist(s,controls,dt).rudder};
 }
 const q=bridge.step(controls,dt);Object.assign(s,q);
 s.propPhase=(rot+q.rpm*Math.PI*2/60*dt)%(Math.PI*2);s.gearTarget=1;s.brakePressure=Math.max(0,Math.min(1,Number(cmd.brake)||0));s.brake=s.brakePressure>0;s.departed ||=q.phase==='airborne';s.maxAlt=Math.max(s.maxAlt||0,s.y);
 s.speed=q.phase==='airborne'?q.tas:q.groundSpeed;s.stall=q.phase==='airborne'&&(q.iasKnots<57||Math.abs(q.alpha)>15*D);s.warning=s.stall?'STALL · REDUCE ANGLE OF ATTACK':'';
 if(!inside(s.x,s.z)){crash('OUTSIDE MEASURED WORLD');return s;}
 const floor=surfaceHeight(s.x,s.z),roof=obstacle(cmd,s.x,s.z),air=world.nearestAirfield(s.x,s.z),rg=runwayGeometry(s,air);
 const points=contactLocations(s);
 for(const [dx,dz,dy] of points){const x=s.x+dx,z=s.z+dz;if(!inside(x,z)){crash('OUTSIDE MEASURED WORLD');return s;}
  if(s.y+dy<Math.max(surfaceHeight(x,z),obstacle(cmd,x,z))-.08){crash('AIRFRAME CONTACT');return s;}}
 if(roof>floor+1&&s.y-.2<roof){crash('OBSTACLE CONTACT');return s;}
 const onAirfield=world.inAirfield(s.x,s.z,0),onRunway=world.onRunway(s.x,s.z,0),fieldEligible=allowFieldLanding===true&&!onAirfield&&floor>=.05;
 // A bounce breaks the consecutive wheel-contact interval. Any subsequent
 // contact must qualify again; previous accepted ground contact does not
 // turn the rest of the island into an unrestricted surface.
 if(q.phase==='airborne'&&!s.wow){contact=null;fieldRollout=false;lastFieldCheck=null;}
 if(fieldRollout&&!s.wow){contact=null;fieldRollout=false;lastFieldCheck=null;}
 if(s.wow&&(floor<.05||!onAirfield)){
  if(!fieldEligible||!s.departed){crash(floor<.05?'WATER CONTACT':'OFF-RUNWAY CONTACT');return s;}
  if(fieldRollout&&(!lastFieldCheck||Math.hypot(s.x-lastFieldCheck.x,s.z-lastFieldCheck.z)>2)){
   const field=assessFieldPatch(world,cmd,s);if(!field.ok){crash(field.reason);return s;}lastFieldCheck={x:s.x,z:s.z};
  }
  if(!fieldRollout&&previousWow){crash('UNVERIFIED FIELD CONTACT');return s;}
 }
 if(s.departed&&s.wow&&!previousWow&&!contact){
  const sink=Math.max(0,-previousVertical);
  if(fieldEligible){
   const field=assessFieldTouchdown(world,cmd,s,sink);if(!field.ok){crash(field.reason);return s;}
   fieldRollout=true;lastFieldCheck={x:s.x,z:s.z};
   contact=Object.freeze({contactTime:s.time,x:s.x,y:s.y,z:s.z,aircraft:s.aircraft,runway:null,runwayName:'Unprepared field',surface:'field',speed:s.groundSpeed,tas:s.tas,ias:s.ias,sinkRate:sink,vertical:previousVertical,bank:s.roll,pitch:s.pitch,heading:s.heading,physicsMode:mode,flaps:s.flaps,gear:s.gear,grade:field.grade,roughness:field.roughness});
  }else{
   if(!onRunway||sink>7.6||Math.abs(s.roll)>15*D||rg.headingError>22*D||rg.trackError>22*D){crash('UNSAFE RUNWAY CONTACT');return s;}
   contact=Object.freeze({contactTime:s.time,x:s.x,y:s.y,z:s.z,aircraft:s.aircraft,runway:air.id,runwayName:air.name,speed:s.groundSpeed,tas:s.tas,ias:s.ias,sinkRate:sink,vertical:previousVertical,bank:s.roll,pitch:s.pitch,heading:s.heading,headingError:rg.headingError,trackError:rg.trackError,lateralOffset:rg.p.x,physicsMode:mode,flaps:s.flaps,gear:s.gear});
  }
 }
 if(q.phase==='landed'&&before==='airborne'){
  if(!contact){crash('UNVERIFIED RUNWAY CONTACT');return s;}
  s.landingSample=Object.freeze({...contact,time:s.time});s.landings++;contact=null;s.warning='';
 }
 // Clearance advisory: native projected path and actual measured terrain are
 // retained. Only accepted physical wheel support or a verified paved approach
 // is exempt from generic clearance cautions; collision checks always run.
 if(q.phase==='airborne'&&!s.stall&&!s.wow){
  const along=Math.abs(rg.v.z),sink=-s.vertical+air.slope*rg.v.z;
  const aligned=rg.headingError<12*D&&rg.trackError<15*D&&Math.abs(s.roll)<9*D&&Math.abs(rg.p.x)<air.runwayWidth*.5-2&&rg.remaining>2&&rg.entry<450&&sink>=-.15&&sink<Math.min(5,along*.095)&&s.iasKnots>57&&s.iasKnots<100;
  const wheelPoints=contactLocations(s,wheels);
  let conflict=false,approachConflict=false,touchdownExpected=false;
  // Stop the prediction only at geometrically valid paved wheel contact.
  // Any actual or forecast conflict with structure or terrain before that
  // moment remains a warning. Native contacts and crash checks never change.
  for(let k=0;k<=6;k+=.125){
   const x=s.x+s.vx*k,z=s.z+s.vz*k,h=s.y+s.vertical*k;
   const center=runwayLocal(air,x,z),onPad=Math.abs(center.x)<air.runwayWidth*.5-2&&Math.abs(center.z)<air.runwayLength*.5-2;
   let wheelContact=false,wheelsSafe=true,structureSafe=true;
   for(const [dx,dz,dy] of points){
    const sx=x+dx,sz=z+dz,top=Math.max(surfaceHeight(sx,sz),obstacle(cmd,sx,sz)),gap=h+dy-top;
    if(!inside(sx,sz)||gap<35)conflict=true;
    if(!inside(sx,sz)||gap<.10)structureSafe=false;
   }
   for(const [dx,dz,dy] of wheelPoints){
    const sx=x+dx,sz=z+dz,terrain=surfaceHeight(sx,sz),top=Math.max(terrain,obstacle(cmd,sx,sz)),gap=h+dy-top,local=runwayLocal(air,sx,sz);
    if(!inside(sx,sz)||gap<35)conflict=true;
    if(!inside(sx,sz)||(gap<.5&&(top>terrain+.05||Math.abs(local.x)>air.runwayWidth*.5||Math.abs(local.z)>air.runwayLength*.5)))wheelsSafe=false;
    if(gap<=.08)wheelContact=true;
   }
   if(!structureSafe||!wheelsSafe){approachConflict=true;break;}
   if(wheelContact){
    if(aligned&&onPad&&sink>-.15){touchdownExpected=true;break;}
    approachConflict=true;break;
   }
  }
  if(approachConflict)s.warning='PULL UP · TERRAIN';else if(conflict&&!touchdownExpected&&!aligned)s.warning='TERRAIN · CLIMB';
 }else if(s.wow&&!s.stall)s.warning='';
 return s;},dispose(){if(!disposed){disposed=true;bridge.dispose()}}};
 }catch(e){bridge.dispose();throw e}
}
