// Local cockpit flood approximates light from the small practical above the
// instrument panel. Existing materials carry the same texture/albedo; no new
// world lights, shader samplers, render pass, or environment exposure changes.
export function installAC07PanelFlood(materials){
 const intensity={value:0};
 for(const m of materials){
  if(!m?.isMeshStandardMaterial)continue;
  const old=m.onBeforeCompile,key=m.customProgramCacheKey;
  m.onBeforeCompile=function(s,r){old.call(this,s,r);s.uniforms.uAC07Flood=intensity;
   s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vAC07CabinPoint;').replace('#include <begin_vertex>','#include <begin_vertex>\nvAC07CabinPoint=position;');
   s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nuniform float uAC07Flood;varying vec3 vAC07CabinPoint;').replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
    // Near-field reflected contribution from a small warm instrument hood lamp.
    // Smooth inverse-square approximation is intentionally localized to the cabin.
    vec3 ac07Lamp=vec3(0.,1.045,-.79)-vAC07CabinPoint;
    float ac07Falloff=.11/(.11+dot(ac07Lamp,ac07Lamp));
    totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.73,.52)*(uAC07Flood*ac07Falloff);`);
  };m.customProgramCacheKey=function(){return key.call(this)+'|ac07-local-panel-flood-v1';};
 }
 return {intensity,update(light){intensity.value=light==='night'?.48:light==='polar'?.38:light==='dusk'?.14:0;}};
}
