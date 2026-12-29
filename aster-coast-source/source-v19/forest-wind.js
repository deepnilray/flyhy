// Vertex-only, close forest movement. No new textures, passes or draws; retain LOD/dither.
export function installForestWind(material){
 const time={value:0},range={value:0};
 const prev=material.onBeforeCompile,key=material.customProgramCacheKey.bind(material);
 material.customProgramCacheKey=()=>key()+'|flyhy-forest-wind-v1';
 material.onBeforeCompile=function(s,renderer){
  prev.call(this,s,renderer);
  s.uniforms.uForestWindTime=time;s.uniforms.uForestWindRange=range;
  s.vertexShader=s.vertexShader.replace('#include <common>',`#include <common>\nuniform float uForestWindTime,uForestWindRange;`)
   .replace('#include <begin_vertex>',`#include <begin_vertex>\n#ifdef USE_INSTANCING
   if(uForestWindRange>0.){
    vec3 root=(modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz;
    float dist=distance(cameraPosition,root);
    if(dist<uForestWindRange){
     float fade=1.-smoothstep(uForestWindRange*.58,uForestWindRange,dist);
     float flex=max(position.y-.12,0.);flex*=flex;
     float phase=dot(root.xz,vec2(.014,.009));
     float gust=sin(uForestWindTime*1.17+phase)*.042+sin(uForestWindTime*2.41+phase*1.73)*.013;
     float swing=sin(uForestWindTime*.81+phase*.75)*.031;
     transformed.x+=gust*flex*fade;
     transformed.z+=swing*flex*fade;
    }
   }
#endif`);
 };
 return {
  update(t,quality){time.value=Number.isFinite(t)?t%6000:0;range.value=quality==='high'?950:0},
  // Max bend <0.5m at current max scale (8.2m). 1.25m safely covers variation.
  expandBounds(mesh){if(mesh.boundingSphere)mesh.boundingSphere.radius+=1.25;if(mesh.boundingBox){mesh.boundingBox.min.x-=1.25;mesh.boundingBox.min.z-=1.25;mesh.boundingBox.max.x+=1.25;mesh.boundingBox.max.z+=1.25}}
 };
}
