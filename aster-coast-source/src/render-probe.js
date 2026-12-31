import {toProjected,toWorld} from './data/world-frame.js';
export const CAMERA_LIMIT_M=100000;
export const MAP_BOUNDS=Object.freeze([415200,7528200,498000,7588200]);
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v)),finite=(v,d=0)=>Number.isFinite(v)?v:d;
const wrap=v=>((finite(v)+Math.PI)%(2*Math.PI)+2*Math.PI)%(2*Math.PI)-Math.PI;
export const PRESETS=Object.freeze({mountains:2400,clouds:5200,cruise:11000,stratosphere:20000});
export function createProbe(x,z,heading=0,altitude=PRESETS.mountains){
 const p=toProjected(finite(x),finite(z)),[minE,minN,maxE,maxN]=MAP_BOUNDS,w=toWorld(clamp(p.east,minE+250,maxE-250),clamp(p.north,minN+250,maxN-250));
 return {...w,altitude:clamp(finite(altitude,PRESETS.mountains),100,CAMERA_LIMIT_M),heading:wrap(heading),elapsed:0,edge:false,numericGuard:false};
}
export function advanceProbe(state,command,seconds){
 const dt=clamp(finite(seconds),0,.10),speed=clamp(finite(command.speed),0,3000),vertical=clamp(finite(command.vertical),-1200,1200),turn=clamp(finite(command.turn),-1,1);
 const heading=wrap(state.heading+turn*dt*Math.PI/2);
 const projected=toProjected(state.x+Math.sin(heading)*speed*dt,state.z-Math.cos(heading)*speed*dt),[minE,minN,maxE,maxN]=MAP_BOUNDS;
 const east=clamp(projected.east,minE+250,maxE-250),north=clamp(projected.north,minN+250,maxN-250),w=toWorld(east,north),rawAlt=state.altitude+vertical*dt;
 return {...w,altitude:clamp(rawAlt,100,CAMERA_LIMIT_M),heading,elapsed:state.elapsed+dt,edge:east!==projected.east||north!==projected.north,numericGuard:rawAlt>=CAMERA_LIMIT_M};
}
export function setProbeAltitude(state,requested){return {...state,altitude:clamp(finite(requested,state.altitude),100,CAMERA_LIMIT_M),numericGuard:false};}
export function renderProbePose(seed,state,{view='chase',look=0,beacons=[]}={}){
 // A visual camera position only. The civilian silhouette and its existing
 // visual animation use the seeded display state; no aerodynamic solver,
 // controls, roll/pitch dynamics, mission, or persistence are involved.
 return {...seed,aircraft:'concorde',phase:'airborne',cam:view==='cinema'?'cinema':'chase',cockpitView:'wide',
  x:state.x,y:state.altitude,z:state.z,heading:state.heading,pitch:clamp(finite(look),-35,35)*Math.PI/180,roll:0,zoom:1,
  time:state.elapsed,vertical:0,near:state.altitude,photoMode:false,routeNext:null,discovered:beacons.map((_,i)=>i)};
}
