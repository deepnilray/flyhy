import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as T from '../source-v19/vendor/three.module.min.js';
import {cockpitComposition as before} from './camera-composition-reference.mjs';
import {cockpitComposition as after} from '../source-v19/cockpit-view.js';
import {makeFlightRelease} from '../src/adapters/flight-release.js';
import {createAccessibleController} from '../src/core/accessible-command.js';
import {createRuntime} from '../src/fdm/ac07-runtime.js';
import {makeProjection} from '../src/fdm/ac07-bridge.js';
import {JSBSimSdk} from '../public/fdm/sdk/index.js';
import moduleFactory from '../public/fdm/sdk/wasm/jsbsim_wasm.mjs';
import '../public/fdm/proj4.js';
const flight=makeFlightRelease();await flight.prepare({manifest:JSON.parse(await readFile('./public/data/full-terrain-manifest.json')),pack:new Blob([await readFile('./public/lofoten10m.fdtpack')]),baseURL:'file:///unused/'});
const model=await moduleFactory({wasmBinary:await readFile('./public/fdm/sdk/wasm/jsbsim_wasm.wasm'),print(){},printErr(){}});
const deps={JSBSimSdk,moduleFactory:async()=>model,projection:makeProjection(globalThis.proj4),loadFile:n=>readFile('public/fdm/original-ac07/'+n,'utf8'),controlFrame:'core-solver'};
const world=flight.campaignWorld();
const panel=new T.Box3(new T.Vector3(-.52,.465,-1.26),new T.Vector3(.52,1.043,-.89)),noseCenter=new T.Vector3(0,.56,-2.47),noseRadius=new T.Vector3(.43,.22,1.39),sphere=new T.Sphere(new T.Vector3(),1);
const inView=(cam,target)=>{const p=target.clone().project(cam);return Math.abs(p.x)<1&&Math.abs(p.y)<1&&Math.abs(p.z)<1};
const quaternion=f=>new T.Quaternion().setFromEuler(new T.Euler(f.pitch,-f.heading,f.roll||0,'YXZ'));
function localCamera(c,f,aspect){const cam=new T.PerspectiveCamera(c.fov,aspect,c.near,65000),origin=new T.Vector3(...c.eye),look=new T.Vector3(...c.look);
 if(!(f.roll!==0||Math.abs(f.pitch)>Math.PI/4))cam.up.applyQuaternion(quaternion(f).invert());
 cam.position.copy(origin);cam.lookAt(look);cam.updateMatrixWorld();return cam}
function oldOrNew(fn,f,air,aspect){
 const agl=f.y-flight.surfaceHeight(f.x,f.z),runwayDistance=Math.min(...flight.airfields.map(a=>Math.hypot(a.x-f.x,a.z-f.z))),c=fn({profile:'prop',view:'panel',aspect,agl,phase:f.phase,runwayDistance});
 const origin=new T.Vector3(...c.eye),cam=localCamera(c,f,aspect),bodyQ=quaternion(f).invert();
 const local=(x,z)=>new T.Vector3(x,flight.surfaceHeight(x,z)+.03,z).sub(new T.Vector3(f.x,f.y,f.z)).applyQuaternion(bodyQ);
 const test=(target)=>{const d=target.clone().sub(origin),len=d.length(),ray=new T.Ray(origin,d.normalize()),p=ray.intersectBox(panel,new T.Vector3());if(p&&p.distanceTo(origin)<len)return false;const so=origin.clone().sub(noseCenter).divide(noseRadius),e=target.clone().sub(noseCenter).divide(noseRadius).sub(so),l=e.length(),s=new T.Ray(so,e.normalize()).intersectSphere(sphere,new T.Vector3());if(s&&s.distanceTo(so)<l)return false;return inView(cam,target)};
 const cos=Math.cos(air.heading),sin=Math.sin(air.heading),axis={x:sin,z:-cos},right={x:cos,z:sin},half=air.runwayLength/2-3;
 let endSigns=[-1,1].sort((a,b)=>(b-a)*(axis.x*Math.sin(f.heading)-axis.z*Math.cos(f.heading))),far=[];
 for(const side of [-1,0,1]){let a=endSigns[0]*half,w=side*air.runwayWidth*.40;far.push(test(local(air.x+axis.x*a+right.x*w,air.z+axis.z*a+right.z*w)))}
 let near=0,total=0;
 for(const d of [25,50,75,100,150,200,300]){const x=f.x+Math.sin(f.heading)*d,z=f.z-Math.cos(f.heading)*d;if(!world.onRunway(x,z,0))continue;total++;if(test(local(x,z)))near++;}
 const gauges=[[-.30,.83,-.909],[0,.83,-.909],[.30,.83,-.909],[0,.59,-.895]].map(p=>inView(cam,new T.Vector3(...p)));
 return {far:far.filter(Boolean).length,near,total,gauges:gauges.filter(Boolean).length,eye:c.eye,fov:c.fov,nearPlane:c.near};
}
let rows=[];
function record(f,air,mode,label){for(const aspect of [1849/731,924/366,390/844]){let a=oldOrNew(before,f,air,aspect),b=oldOrNew(after,f,air,aspect);rows.push({airport:air.id,mode,label,aspect,phase:f.phase,agl:f.y-flight.surfaceHeight(f.x,f.z),pitch:f.pitch*180/Math.PI,a,b})}}
for(const air of flight.airfields)for(const mode of ['accessible','full','native']){
 const f=flight.spawn({departure:air.id,mode:mode==='native'?'accessible':mode,aircraft:'prop'}),control=createAccessibleController(a=>world.aircraftProfiles[a]);let native=null;
 if(mode==='native'){f.physicsMode='accessible';native=await createRuntime(f,world,deps)}
 record(f,air,mode,'parked');let rolling=false,airborne=false;
 for(let i=0;i<4800;i++){
  const command={pitch:native?(f.iasKnots>65?.35:0):(f.speed>41?.83:0),roll:0,rudder:0,brake:false,throttleSet:1,weather:'clear',surfaceHeight:flight.surfaceHeight};
  if(native)native.step(f,command,1/60);else flight.step(f,control(f,command),1/60);
  if(!rolling&&f.phase!=='airborne'&&f.speed>26){record(f,air,mode,'rolling');rolling=true}
  if(!airborne&&f.phase==='airborne'&&f.y-flight.surfaceHeight(f.x,f.z)>3){record(f,air,mode,'liftoff');airborne=true;break}
  if(f.phase==='crashed')break;
 }
 native?.dispose();
}
assert.equal(rows.length,54);for(const row of rows){assert(row.b.far>=row.a.far);assert.equal(row.b.gauges,4);assert(row.b.near>=row.a.near);if(row.label!=='liftoff'||row.mode==='native')assert.equal(row.b.far,3);assert(row.b.eye[0]>-.41&&row.b.eye[1]<1.54&&row.b.eye[2]>-.49);assert(row.b.nearPlane>=.24-1e-12)}
for(const profile of ['prop','jet','concorde'])for(const view of ['wide','clear','panel'])for(const a of [2,0.46]){
 const c={profile,view,aspect:a,phase:'airborne',agl:250,runwayDistance:5000};
 if(profile!=='prop'||view==='clear'||view==='wide'&&a<.8){assert.deepEqual(before(c),after(c));assert.deepEqual(before({...c,phase:'parked',agl:1}),after({...c,phase:'parked',agl:1}));}
 else assert.deepEqual(after(c),after({...c,phase:'parked',agl:1}));
}
console.log(JSON.stringify({rows,summary:{cases:rows.length,beforeFar:rows.reduce((s,r)=>s+r.a.far,0),afterFar:rows.reduce((s,r)=>s+r.b.far,0),beforeNear:rows.reduce((s,r)=>s+r.a.near,0),afterNear:rows.reduce((s,r)=>s+r.b.near,0),beforeGauges:rows.reduce((s,r)=>s+r.a.gauges,0),afterGauges:rows.reduce((s,r)=>s+r.b.gauges,0),bad:rows.filter(r=>r.b.far<3||r.b.gauges<4).map(r=>[r.airport,r.mode,r.label,r.aspect,r.b.far,r.b.gauges])}}));