// Display-only clarification for a normal positive initial climb. The raw
// collision/terrain-warning solver and audio alarms remain unchanged.
export function departureAdvisory(state,view,departedAt){
 if(state.physicsMode==='full'||state.aircraft==='concorde'||state.phase!=='airborne'||state.warning!=='PULL UP'||state.stall||state.stallGuard||!state.departed||!Number.isFinite(departedAt)||state.time-departedAt>40||!(state.vertical>=1)||!(state.near>=2.5))return false;
 const vx=state.vx,vz=state.vz,speed=Math.hypot(vx,vz);
 if(!Number.isFinite(speed)||speed<15)return false;
 const solid=(x,z)=>Math.max(0,view.surfaceHeight(x,z),view.obstacleTop?.(x,z)??-Infinity);
 const g=solid(state.x,state.z);if(!Number.isFinite(g))return false;
 const sideX=-vz/speed,sideZ=vx/speed;
 // Sample wide enough for the wings and conservative additional margin.
 // Do not downgrade a warning if any predicted solid surface rises into
 // the actual clearance trajectory, even when vertical speed is positive.
 for(const t of [.75,1.5,2.5,4,6])for(const lateral of [-12,0,12]){
  const y=solid(state.x+vx*t+sideX*lateral,state.z+vz*t+sideZ*lateral);
  if(!Number.isFinite(y)||state.near+state.vertical*t-(y-g)<Math.max(3,state.near+.35*t))return false;
 }
 return true;
}
