// Optional star-linked asterism guides, only in night sky on explicit request.
import * as T from './vendor/three.module.min.js';
import {ASTERISM_ARCS} from './constellation-data.js';
const D=Math.PI/180;
const unit=(ra,dec)=>new T.Vector3(Math.cos(dec*D)*Math.cos(ra*D),Math.cos(dec*D)*Math.sin(ra*D),Math.sin(dec*D));
export function makeConstellationOverlay(scene,uniforms){
 const data=[];
 for(const [r1,d1,r2,d2] of ASTERISM_ARCS){
  let a=unit(r1,d1),b=unit(r2,d2),omega=a.angleTo(b),N=Math.max(2,Math.ceil(omega/(1.5*D))),sin=Math.sin(omega);if(!sin)continue;
  const at=t=>a.clone().multiplyScalar(Math.sin((1-t)*omega)/sin).addScaledVector(b,Math.sin(t*omega)/sin).normalize();
  for(let k=0;k<N;k++){let p=at(k/N),q=at((k+1)/N);data.push(p.x,p.y,p.z,q.x,q.y,q.z);}
 }
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(data,3));
 const m=new T.ShaderMaterial({uniforms,transparent:true,depthWrite:false,depthTest:true,vertexShader:`
uniform mat3 uEQJ;varying vec3 vDir;void main(){vDir=normalize(uEQJ*position);gl_Position=projectionMatrix*viewMatrix*vec4(cameraPosition+vDir*46500.,1.);}
`,fragmentShader:`
uniform float uWeatherCloud,uTime;uniform highp sampler3D uCloudNoise;varying vec3 vDir;
void main(){vec3 d=normalize(vDir);if(d.y<.025)discard;vec2 p=d.xz/(d.y+.24)*.43+vec2(uTime*.0008,-uTime*.0004);float a=texture(uCloudNoise,vec3(p*vec2(.61,2.1),.24)).r,b=texture(uCloudNoise,vec3(p*vec2(1.9,7.2)+.27,.66)).r;float cirrus=smoothstep(.58,.81,a*.67+b*.33)*smoothstep(.008,.18,d.y);float alpha=.24*smoothstep(.025,.10,d.y)*(1.-uWeatherCloud*.97)*(1.-cirrus*.80);gl_FragColor=vec4(vec3(.26,.46,.72),alpha);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}
`});
 const lines=new T.LineSegments(geo,m);lines.name='Optional 13 constellation asterisms';lines.frustumCulled=false;lines.renderOrder=1;lines.visible=false;scene.add(lines);
 return{lines,linkCount:ASTERISM_ARCS.length,dispose(){scene.remove(lines);geo.dispose();m.dispose();}};
}
