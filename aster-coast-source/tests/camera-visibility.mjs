import assert from 'node:assert/strict';
import {COCKPIT_VIEWS,cockpitComposition} from '../source-v19/cockpit-view.js';
let cases=0;
for(const profile of ['prop','jet','concorde'])for(const aspect of [.56,.75,1.77,2.16,2.75])for(const view of COCKPIT_VIEWS){
 const eye=profile==='jet'?[-.2076326,.152439,-4.330884]:profile==='concorde'?[-.452,1.53,-23.22]:[0,1.16,.20];
 const copy=eye.slice(),p=cockpitComposition({profile,eye,sourced:profile==='jet',aspect,view});
 assert.deepEqual(eye,copy);assert(p.eye.every(Number.isFinite)&&p.look.every(Number.isFinite));
 assert(p.fov>=60&&p.fov<=88);assert(p.look[2]<p.eye[2]-100);assert.equal(p.interior,view!=='clear');assert.equal(p.view,view);
 if(profile==='prop'&&(view==='panel'||view==='wide'&&aspect>=.8)){
  assert(p.eye[0]>-.41&&p.eye[0]<.41&&p.eye[1]>1.10&&p.eye[1]<1.54&&p.eye[2]>-.49&&p.eye[2]<.25);
  for(const [agl,phase,runwayDistance] of [[0,'parked',0],[100,'airborne',1500],[5000,'airborne',5000]])assert.deepEqual(cockpitComposition({profile,eye,sourced:false,aspect,view,agl,phase,runwayDistance}),p);
 }else if(view==='panel')assert.deepEqual(p.eye,eye);else assert(Math.hypot(...eye.map((a,i)=>a-p.eye[i]))<.25);
 cases++;
}
const e=[-.2076326,.152439,-4.330884],wide=cockpitComposition({profile:'jet',sourced:true,eye:e,aspect:2.16}),panel=cockpitComposition({profile:'jet',sourced:true,eye:e,aspect:2.16,view:'panel'});
assert(wide.eye[2]<panel.eye[2]-.15);assert(wide.fov<panel.fov);assert(wide.look[1]-wide.eye[1]>panel.look[1]-panel.eye[1]);
console.log('PASS camera visibility and independent flight-state contracts',cases);
