// Constrained WebGL2 devices must never lose the world to an optional shader sampler.
export function terrainProfile({fragmentSamplers=16,mobile=false,software=false,requested='auto'}={}){
 const units=Number.isFinite(fragmentSamplers)?Math.max(0,fragmentSamplers):16;
 // A full terrain receiver can require 17+ active fragment samplers. WebGL2
 // guarantees only 16, and mobile drivers can be less tolerant of large variants.
 const forced=requested==='portable'||units<24||mobile||(software&&requested!=='full');
 return {mode:forced?'portable':'full',units,reason:units<24?'fragment sampler budget':mobile?'mobile compatibility':requested==='portable'?'requested compatibility':software&&requested!=='full'?'software rendering':'full renderer'};
}
// Emergency terrain is the SAME measured mesh + collision geometry with its
// original vertex colors and a minimal standard lighting shader. No optional
// atlas, coastal discard, GI, parallax, or complex relight can make land vanish.
export function installEmergencyTerrain(material,leknes){
 const heading=leknes.heading||0,cs=Math.cos(heading),sn=Math.sin(heading);
 material.userData.emergencyTerrain=true;
 material.onBeforeCompile=shader=>{
  shader.uniforms.uEmergencyLeknes={value:{x:leknes.x,y:leknes.z,z:cs,w:sn}};
  shader.uniforms.uEmergencyRunway={value:{x:leknes.runwayWidth*.5-.02,y:leknes.runwayLength*.5-.05}};
  shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vEmergencyWorld;').replace('#include <begin_vertex>','#include <begin_vertex>\nvEmergencyWorld=(modelMatrix*vec4(position,1.)).xyz;');
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vEmergencyWorld;uniform vec4 uEmergencyLeknes;uniform vec2 uEmergencyRunway;').replace('#include <color_fragment>',`#include <color_fragment>
   if(abs(vEmergencyWorld.x)<14.98&&abs(vEmergencyWorld.z)<474.45)discard;
   vec2 local=vEmergencyWorld.xz-uEmergencyLeknes.xy;
   if(abs(dot(local,uEmergencyLeknes.zw))<uEmergencyRunway.x&&abs(dot(local,vec2(-uEmergencyLeknes.w,uEmergencyLeknes.z)))<uEmergencyRunway.y)discard;`);
 };
 material.customProgramCacheKey=()=> 'terrain-emergency-measured-v1';material.needsUpdate=true;
}
