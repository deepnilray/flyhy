// First-person camera composition: never changes state, flight physics, or the
// measured world. Three sightlines share the same aircraft-local eye point.
export const COCKPIT_VIEWS=Object.freeze(['wide','clear','panel']);
export function cockpitComposition({profile='prop',sourced=false,eye,aspect=1.8,view='wide'}={}){
 const selected=COCKPIT_VIEWS.includes(view)?view:'wide',portrait=aspect<.8;
 const original=eye??(profile==='jet'?[-.26,.65,-3.10]:[0,1.16,.20]);
 const pos=original.slice();
 let fov=portrait?88:profile==='concorde'?70:sourced?74:64;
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
 }
 if(selected==='clear'){
  // Accessibility sightline: same eye and body attitude, no interior mesh.
  // Slightly tighter framing gives runway/terrain useful apparent size.
  fov=portrait?80:61;
 }
 return {eye:pos,look:[pos[0],pos[1]+elevation,pos[2]-distance],fov,interior:selected!=='clear',view:selected};
}
