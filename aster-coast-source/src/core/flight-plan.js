import {FRAME} from '../data/world-frame.js';

const deg=180/Math.PI, wrap=d=>((d%360)+360)%360;
export const bearing=d=>String(Math.round(wrap(d))%360).padStart(3,'0')+'°';
export const airportCode=id=>({airport:'ENSH',leknes:'ENLK'})[id]??'—';
export function createFlightPlan(fields,play){
 let direct=null;
 const field=()=>fields.find(f=>f.id===direct);
 return {
  setDirect(id){
   if(play.informationRoute()||(id!==null&&!fields.some(f=>f.id===id)))return false;
   direct=id;return true;
  },
  get direct(){return direct},
  route:()=>play.navigation()??(field()?{...field(),destination:direct,type:'airport'}:null),
  information:()=>play.informationRoute()??(direct?{destination:direct,direct:true}:null),
  reset(){direct=null}
 };
}
// Project velocity onto the remaining leg. No optimistic arrival estimate
// when flying across the course, stationary, or tracking away from the field.
export function legData(state,target){
 const dx=target.x-state.x,dz=target.z-state.z,m=Math.hypot(dx,dz);
 const correction=Number.isFinite(state.trueHeadingDeg)?state.trueHeadingDeg-state.heading*deg:FRAME.headingCorrectionDeg;
 const course=m<1?null:wrap(Math.atan2(dx,-dz)*deg+correction);
 const closing=m>0?(dx*state.vx+dz*state.vz)/m:0;
 const seconds=closing>1&&m>=1?Math.round(m/closing):null;
 return {nm:m/1852,course,seconds};
}
export function runwayData(field,wind){
 const axis=wrap(field.heading*deg+FRAME.headingCorrectionDeg);
 const component=wind?Math.cos((wind.fromDeg-axis)/deg)*wind.speedKnots:0;
 const into=component<0?wrap(axis+180):axis;
 return {axis,reverse:wrap(axis+180),into,head:Math.round(Math.abs(component)),
  cross:wind?Math.round(Math.sin((wind.fromDeg-into)/deg)*wind.speedKnots):null};
}
