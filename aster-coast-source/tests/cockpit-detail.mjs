import assert from 'node:assert/strict';
import * as T from '../source-v19/vendor/three.module.min.js';
import {makeCockpit} from '../source-v19/aircraft.js';
import {cockpitComposition} from '../source-v19/cockpit-view.js';
const noop=()=>{};globalThis.document={createElement:()=>({width:0,height:0,getContext:()=>new Proxy({},{get:(o,k)=>o[k]??noop})})};
const candidate=makeCockpit(),detail=candidate.group.getObjectByName('AC07 interior detailing');assert(detail);candidate.group.updateMatrixWorld(true);
const stats={meshes:0,triangles:0,geometryBytes:0};detail.traverse(o=>{if(!o.isMesh)return;stats.meshes++;stats.triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;stats.geometryBytes+=Object.values(o.geometry.attributes).reduce((a,b)=>a+b.array.byteLength,0)+(o.geometry.index?.array.byteLength??0);assert(!o.material.transparent);assert(Object.values(o.geometry.attributes).every(a=>Array.from(a.array).every(Number.isFinite)))});
assert(stats.meshes<=3);assert(stats.triangles<5000);assert(stats.geometryBytes<400000);
const raycaster=new T.Raycaster(),angles=[0,.05,-.05,.12,-.12,.25,-.25],distances=[25,50,75,100,150,200,300];let checked=0;
for(const aspect of [.56,1.77,2.75])for(const phase of ['parked','takeoff','airborne'])for(const pitch of [0,4,10.89,14])for(const roll of [-10,0,10])for(const view of ['wide','panel']){
 const comp=cockpitComposition({profile:'prop',aspect,phase,view,agl:phase==='airborne'?250:1.5,runwayDistance:100});const eye=new T.Vector3(...comp.eye),cam=new T.PerspectiveCamera(comp.fov,aspect,comp.near,65000);cam.position.copy(eye);cam.lookAt(new T.Vector3(...comp.look));cam.updateMatrixWorld();const q=new T.Quaternion().setFromEuler(new T.Euler(pitch*Math.PI/180,0,roll*Math.PI/180,'YXZ')).invert();
 for(const d of distances)for(const a of angles){let target=new T.Vector3(Math.tan(a)*d,-(phase==='airborne'?250:1.5),-d).applyQuaternion(q);const ndc=target.clone().project(cam);if(Math.abs(ndc.x)>=1||Math.abs(ndc.y)>=1||Math.abs(ndc.z)>=1)continue;raycaster.set(eye,target.sub(eye).normalize());raycaster.near=comp.near;raycaster.far=d;const hits=raycaster.intersectObject(candidate.group,true);const isDetail=o=>o===detail||o.parent===detail;const firstOpaque=hits.find(h=>!h.object.material.transparent);if(firstOpaque&&isDetail(firstOpaque.object)){// Any additional detail must sit behind an existing opaque dashboard/strut, not hide outside world.
 const originalOpaque=hits.find(h=>!h.object.material.transparent&&!isDetail(h.object));assert(originalOpaque,'detail blocks clear view');
 }checked++;
 }
}
// Existing needle pivots and dynamic panel are retained; nonzero pilot input still animates actual needles.
const needles=candidate.group.children.filter(o=>o.isGroup&&o.children.length===1&&Math.abs(o.position.y-.83)<1e-8);assert.equal(needles.length,3);const previous=needles.map(o=>o.rotation.z);candidate.update({rpm:1800,propPhase:1,controlRoll:.2,controlPitch:.3,instrumentReadout:{speedKind:'IAS',speedKnots:80,altitudeFeet:1500,verticalFpm:200,headingDeg:42}},1/60);assert(needles.every((o,i)=>o.rotation.z!==previous[i]));console.log(JSON.stringify({...stats,checkedScreenRays:checked,needlePivots:needles.map(o=>o.position.toArray()),needleAngles:needles.map(o=>o.rotation.z)}));
