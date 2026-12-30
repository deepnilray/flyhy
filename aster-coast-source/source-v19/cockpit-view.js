// First-person camera composition: never changes state, flight physics, or the
// measured world. Three sightlines share the same aircraft-local eye point.
export const COCKPIT_VIEWS=Object.freeze(['wide','clear','panel']);
export function cockpitComposition({profile='prop',sourced=false,eye,aspect=1.8,view='wide',agl,phase,runwayDistance}={}){
 const selected=COCKPIT_VIEWS.includes(view)?view:'wide',portrait=aspect<.8;
 const original=eye??(profile==='jet'?[-.26,.65,-3.10]:[0,1.16,.20]);
 const pos=original.slice();
 let fov=portrait?88:profile==='concorde'?70:sourced?74:64;
 let near=sourced||profile==='concorde'?.045:.42;
 let elevation=profile==='concorde'?-34:profile==='jet'&&sourced?-20:profile==='jet'?-8:-3;
 const distance=profile==='concorde'?120:120;
 if(selected!=='panel'){
  // Small head movement within cabin plus horizon-biased sightline, keeping
  // the dashboard lower instead of filling the forward window with avionics.
  if(profile==='jet'&&sourced){
   // Lean forward inside the seat envelope. Raising the head too far reveals
   // the overhead console; moving forward makes the windscreen occupy more.
   pos[1]+=.018;pos[2]-=.18;
  }else if(profile==='prop'){pos[1]+=.035;pos[2]-=.10;}
  else if(profile==='concorde'){pos[1]+=.015;pos[2]-=.13;}
  else {pos[1]+=.025;pos[2]-=.08;}
  elevation=profile==='jet'&&sourced?-10.5:-5.6;
  fov=portrait?83:profile==='concorde'?68:sourced?64:66;
  // AC-07's physical anti-glare brow and long taildragger nose hide the
  // runway at positive ground pitch from the old low eye point. A pilot can
  // sit taller and lean slightly left into the protected windshield envelope on takeoff
  // and landing. Blend out gradually with height (no teleport or attitude
  // compensation); the original cruise seat remains intact.
  if(profile==='prop'){
   const runway=['parked','taxi','takeoff','landed'].includes(phase),t=Number.isFinite(agl)?Math.max(0,Math.min(1,(agl-50)/130)):1;
   const distanceWeight=Number.isFinite(runwayDistance)?Math.max(0,Math.min(1,(runwayDistance-1800)/1400)):1;
   const weight=runway?1:(1-t*t*(3-2*t))*(1-distanceWeight*distanceWeight*(3-2*distanceWeight));
   pos[0]-=.28*weight;pos[1]+=.225*weight;pos[2]-=.22*weight;
   elevation-=13.6*weight;if(!portrait)fov+=7*weight;
   // The raised eye is still behind the windshield arch. Keep its real
   // near structure visible at the slightly closer first-person seat.
   if(weight>.001)near=.24;
  }
 }
 // PANEL is an instrument sightline, but the original low seat hid the
 // complete runway during the taildragger ground roll. Keep the actual
 // aircraft-local panel and gauges in frame by raising the pilot's head
 // inside the canopy, modestly looking down and widening the view. The
 // same runway proximity/height transition preserves the original cruise
 // Panel sightline. WIDE/CLEAR and all other aircraft remain unchanged.
 if(selected==='panel'&&profile==='prop'){
  const runway=['parked','taxi','takeoff','landed'].includes(phase),t=Number.isFinite(agl)?Math.max(0,Math.min(1,(agl-50)/130)):1;
  const distanceWeight=Number.isFinite(runwayDistance)?Math.max(0,Math.min(1,(runwayDistance-1800)/1400)):1;
  const weight=runway?1:(1-t*t*(3-2*t))*(1-distanceWeight*distanceWeight*(3-2*distanceWeight));
  pos[0]-=.14*weight;pos[1]+=.30*weight;pos[2]-=.08*weight;
  elevation-=11*weight;if(!portrait)fov+=19*weight;
  near-=.18*weight;
 }
 if(selected==='clear'){
  // Accessibility sightline: same eye and body attitude, no interior mesh.
  // Slightly tighter framing gives runway/terrain useful apparent size.
  fov=portrait?80:61;
 }
 return {eye:pos,look:[pos[0],pos[1]+elevation,pos[2]-distance],fov,near,interior:selected!=='clear',view:selected};
}
