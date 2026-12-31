import {coastalWind} from '../core/coastal-weather.js';
import {createFullFlightDynamics} from '../core/full-flight-dynamics.js';
import {instrumentReadout} from "../core/instruments.js";
// Transitional opaque V48 / FLY-017 solver; all callers see the named contract.
// This module is deliberately the only caller of minified release exports.
import * as release from './release-physics/chunk-Z7LI7W3I.js';
import {MAP_SCALE} from './release-physics/world-units.js';
import {toProjected,toWorld} from '../data/world-frame.js';
const EXPECTED_MANIFEST_HASH='346c6b4c598f60ab3e4cb60a1c1a63816becd5f17b899d543a0959405cf24a50';
async function getJson(url){const r=await fetch(url);if(!r.ok)throw Error('Required data '+r.status+' '+url);return r.json();}
async function sha(b){return [...new Uint8Array(await crypto.subtle.digest('SHA-256',b))].map(n=>n.toString(16).padStart(2,'0')).join('')}
export function makeFlightRelease(){
 if(MAP_SCALE!==1||release.a(1)!==1||release.b(1)!==1)throw Error('Solver coordinate contract mismatch');
 let initialized=false,campaignSurface=null;const fullFlight=createFullFlightDynamics(release);
 const jsb=new WeakMap();let jsbModule,nativeCreated=0,nativeDisposed=0;
 const adapter={
  name:'Editable full-flight dynamics + V48 geometry/accessible bridge',
  async prepare({baseURL=document.baseURI,manifest,pack,onProgress}={}){
   if(initialized)throw Error('World is already finalized');
   manifest??=await getJson(new URL('data/full-terrain-manifest.json',baseURL));
   if(await sha(new TextEncoder().encode(JSON.stringify(manifest)))!==EXPECTED_MANIFEST_HASH)throw Error('Terrain manifest provenance check failed');
   await release.c({manifest,pack,baseURL,version:'engine-rebuild-48',onProgress});
   const info=release.d();
   if(info.mode!=='full'||!info.complete||!info.verified||!info.ridgePatch?.active)throw Error('Verified full terrain with ridge is required for engine prototype');
   initialized=true;
   return info;
  },
  terrainInfo:()=>release.d(),
  rawHeight:(x,z)=>release.o.lofotenHeight(x,z),
  surfaceHeight:(x,z)=>release.E(x,z),
  mappedSurface:(x,z)=>release.n(x,z),
  detailResolution:(x,z)=>release.l(x,z),
  sampleProjected(e,n){const p=toWorld(e,n);return release.o.lofotenHeight(p.x,p.z)},
  worldToProjected:(x,z)=>toProjected(x,z),
  spawn({departure='coast',aircraft='jet',mode='accessible'}={}){
   if(!initialized)throw Error('Prepare terrain before spawning aircraft');
   return mode==='full'?fullFlight.initialize(release.seedFlight(departure,aircraft),release.geometryPolicy):release.N(departure,aircraft,mode);
  },
  async spawnAc07(opts){
   if(!initialized||opts.aircraft!=='prop'||opts.fdm!=='jsbsim')throw Error('JSBSim requires AC-07');
   const app=opts.departure==='approach-helle'||opts.departure==='approach-leknes',air=opts.departure==='approach-leknes'||opts.departure==='leknes'?release.p:release.x;
   const f=this.spawn({...opts,departure:app?air.id:opts.departure});f.physicsMode=opts.mode;
   if(app){const sn=Math.sin(air.heading),cs=Math.cos(air.heading);Object.assign(f,{x:air.x-1000*sn,z:air.z+1000*cs,y:release.E(air.x-300*sn,air.z+300*cs)+1.3+700*Math.tan(Math.PI/60),heading:air.heading,phase:'airborne',approachStart:true})}
   jsbModule??=import('../fdm/ac07-runtime.js').catch(e=>{jsbModule=null;throw e});const {createRuntime}=await jsbModule;
   jsb.set(f,await createRuntime(f,this.campaignWorld()));nativeCreated++;return f;
  },
  disposeState(s){const r=jsb.get(s);if(r){r.dispose();jsb.delete(s);nativeDisposed++}},
  runtimeInfo:()=>({nativeCreated,nativeDisposed,nativeLive:nativeCreated-nativeDisposed}),
  step(state,cmd,dt){if(jsb.has(state))return jsb.get(state).step(state,cmd,dt);if(state.fdmModel==='ac07-jsbsim')throw Error('Native flight state has no live runtime');if(!initialized)throw Error('Prepare terrain before stepping');if(state.physicsMode==='full')return fullFlight.step(state,cmd,dt,release.geometryPolicy);
   // Accessible ground steering integrates along heading. At a crosswind
   // touchdown the wheel path starts along the previous ground track.
   // Preserve the contact record and ease the visual crab out independently.
   if(state.phase!=='landed'||!Number.isFinite(state.track))return release.P(state,cmd,dt);
   const delta=state.heading-state.track;
   const crab=Math.atan2(Math.sin(delta),Math.cos(delta));
   if(Math.abs(crab)<1e-6)return release.P(state,cmd,dt);
   state.heading=state.track;
   const next=release.P(state,cmd,dt);
   if(state.phase==='landed'){
    const yaw=state.heading+crab*Math.exp(-4*Math.max(0,dt));
    state.heading=Math.atan2(Math.sin(yaw),Math.cos(yaw));
   }
   return next;},
  // Instruments read committed JSBSim fields, including a detached preview.
  // Never substitute legacy approximations for the same frozen state.
  instruments:state=>state.fdmModel==='ac07-jsbsim'?Object.freeze({...instrumentReadout({...state,physicsMode:'full'},{iasKnots:state.iasKnots,tasKnots:state.tasKnots,mach:state.mach}),headingDeg:state.trueHeadingDeg,trackDeg:state.trueTrackDeg,indicatedApproximate:false}):instrumentReadout(state,state.physicsMode==='full'?fullFlight.instruments(state.tas??state.speed,state.y):release.L(state)),
  setCampaignSurface:sample=>{if(typeof sample!=='function')throw TypeError('Campaign surface sampler required');campaignSurface=sample},
  campaignWorld:()=>Object.freeze({terrainHeight:(x,z)=>campaignSurface?campaignSurface(x,z):release.E(x,z),safeBeacon:release.G,beacons:release.s,
   physicalMetres:release.b,sourceUnits:release.a,inAirfield:release.B,onRunway:release.C,
   surfaceElevation:release.D,nearestAirfield:release.z,aircraftProfiles:release.J,helle:release.x,leknes:release.p}),
  maritimeWeather:state=>release.f({time:state.time,x:state.x,z:state.z}),
  environmentCommand(state,environment){const weather=environment?.weather??'clear';
   if(environment?.stations)return {weather,wind:coastalWind(state,environment.stations),wetness:weather==='rain'?1:0};
   const maritime=weather==='maritime'?release.f({time:state.time,x:state.x,z:state.z}):null;
   return {weather,...(maritime?{wind:maritime.wind,wetness:maritime.wet}:{})};
  },
  airfields: Object.freeze([release.x,release.p]), points:()=>release.s
 };
 return Object.freeze(adapter);
}
