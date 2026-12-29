// Aircraft-scale procedural material finish for original fictional civilian J-12.
// No overlay faces, no new geometry, no texture or draw-call overhead.
import * as T from './vendor/three.module.min.js';
const installed=new WeakMap();
const code=`
varying vec3 vJetSurfaceP;
uniform float uJetSurfaceRole;
float jsSmoothBand(float x,float width,float aa){
  return 1.-smoothstep(width,width+max(.0002,aa),abs(x));
}
float jsCellDist(float x,float period){return (fract(x/period+.5)-.5)*period;}
float jsHash(vec3 p){return fract(sin(dot(p,vec3(41.31,71.7,119.11)))*43758.5453);}
vec4 jsSkin(vec3 p){
 float role=uJetSurfaceRole;
 float px=max(length(dFdx(p)),length(dFdy(p)));
 float circum=atan(p.y,p.x),stepZ=p.z+6.05;
 vec2 coord=vec2(p.x,p.z);
 float panel=0.,rivets=0.,rough=0.,radome=0.;
 float df=1.-smoothstep(.005,.035,px);
 float fine=1.-smoothstep(.0015,.012,px);
 if(role<1.5 && abs(p.x)<.84 && p.y<.94 && p.y>-.90 && p.z<4.9 && (p.z<-.95||abs(p.x)<.75)){
   // Circular skin station lines 1.15m; angular lines at ~0.65m pitch.
   float station=jsCellDist(stepZ,1.15);
   float angular=sin(circum*4.)*.20;
   float l1=jsSmoothBand(station,.0035,px*.72);
   float l2=jsSmoothBand(angular,.0028,px*.72);
   panel=max(l1,l2)*smoothstep(-5.2,-4.95,p.z)*(1.-smoothstep(4.2,5.1,p.z))*df;
   float row=jsSmoothBand(abs(station)-.026,.003,px*.65);
   float dotA=jsSmoothBand(sin(circum*60.)*.014,.0025,px*.7);
   float row2=jsSmoothBand(abs(angular)-.017,.003,px*.65);
   float dotZ=jsSmoothBand(jsCellDist(p.z,.085),.0027,px*.65);
   rivets=max(row*dotA,row2*dotZ)*fine*smoothstep(-5.05,-4.8,p.z)*(1.-smoothstep(3.9,4.4,p.z));
   radome=1.-smoothstep(-5.36,-5.30,p.z);
 }else{
   bool pod=abs(p.x)>.72&&abs(p.x)<1.8&&p.y>.02&&p.y<1.09&&p.z>.90&&p.z<3.05;
   if(pod){
      float a=atan(p.y-.49,abs(p.x)-1.18);
      coord=vec2(a*.48,p.z);
   }
   float span=jsCellDist(abs(coord.x),.79),chord=jsCellDist(coord.y+.17,.72);
   panel=max(jsSmoothBand(span,.0025,px*.7),jsSmoothBand(chord,.003,px*.7))*df*.65;
   rivets=jsSmoothBand(abs(chord)-.021,.0027,px*.7)*jsSmoothBand(jsCellDist(coord.x,.095),.0025,px*.7)*fine*.75;
   if(!pod){
     float lead=-1.66+max(0.,abs(p.x)-.62)*.52;
     if(abs(p.x)>2.1&&p.y<.45)rough=(1.-smoothstep(.04,.24,p.z-lead))*smoothstep(-.12,.02,p.z-lead);
   }
 }
 return vec4(panel,rivets,rough,radome);
}
vec3 jsPerturb(vec3 N,vec3 v,float h){
 vec3 dx=dFdx(v),dy=dFdy(v),r1=cross(dy,N),r2=cross(N,dx);
 float det=dot(dx,r1);
 vec3 grad=sign(det)*(dFdx(h)*r1+dFdy(h)*r2);
 return normalize(max(abs(det),1.e-9)*N-grad);
}
`;
function roleOf(m){
 const s=(m.userData?.jetSurfaceRole||m.userData?.surfaceRole||m.userData?.jetRole||m.name||'').toLowerCase();
 if(/fuselage|skin|body/.test(s))return 'skin';
 if(/windshield|windscreen|^screen$/.test(s))return 'windshield';
 if(/exhaust|nozzle/.test(s))return 'exhaust';
 if(/spinner|silver|polished|lip/.test(s))return 'silver';
 if(/paint|wing|navy|tail/.test(s))return 'paint';
 if(/intake|nozzle/.test(s))return 'exhaust';
 if(/metal|engine/.test(s))return 'metal';
 if(/fan|well/.test(s))return null;
 if(m.vertexColors&&m.isMeshPhysicalMaterial)return 'skin';
 const h=m.color?.getHex();
 if(m.isMeshPhysicalMaterial&&(h===0xf4f2eb||h===0x263b54))return 'paint';
 if(m.isMeshPhysicalMaterial&&h===0x142738)return 'windshield';
 if(h===0x303941&&m.metalness>.5)return 'exhaust';
 if(h===0xb5c1c7&&m.metalness>.6)return 'silver';
 if(h===0x68717a&&m.metalness>.6)return 'metal';
 return null;
}
function physical(m){
 if(m.isMeshPhysicalMaterial)return m;
 const n=new T.MeshPhysicalMaterial({color:m.color,side:m.side,roughness:m.roughness??.18,metalness:m.metalness??.18,
  envMapIntensity:m.envMapIntensity??1,map:m.map??null,vertexColors:m.vertexColors,
  transparent:m.transparent,opacity:m.opacity,depthTest:m.depthTest,depthWrite:m.depthWrite,toneMapped:m.toneMapped});
 n.name=m.name;n.userData={...m.userData};return n;
}
export function applyJetSurface(plane){
 if(installed.has(plane))return installed.get(plane);
 let roles={},meshes=0,compiled=0;const materialMap=new Map(),inv=new T.Matrix4();
 plane.traverse(o=>{
 if(!o.isMesh||Array.isArray(o.material))return;
 const old=o.material,role=roleOf(old);if(!role)return;
 let m=materialMap.get(old);
 if(!m){
  m=old;
  if(['silver','metal','exhaust','windshield'].includes(role))m=physical(old);
  if(role==='silver'){m.anisotropy=.44;m.anisotropyRotation=.25;m.roughness=Math.min(m.roughness,.28);}
  if(role==='metal'||role==='exhaust'){m.anisotropy=.28;m.anisotropyRotation=.12;}
  if(role==='windshield'){m.roughness=.14;m.metalness=0;m.clearcoat=.23;m.clearcoatRoughness=.13;m.iridescence=.17;m.iridescenceIOR=1.34;m.iridescenceThicknessRange=[170,370];}
  materialMap.set(old,m);
  const r={skin:1,paint:2,silver:3,metal:4,exhaust:5,windshield:6}[role];
  // Glass uses native thin-film BRDF; avoid normal/colour overrides on panes.
  if(r!==6){
   const prior=m.onBeforeCompile,oldKey=m.customProgramCacheKey.bind(m);
   m.customProgramCacheKey=()=>oldKey()+'|jetSurfaceV14:'+r;
   m.onBeforeCompile=function(shader,renderer){
    prior.call(m,shader,renderer);
    shader.uniforms.uJetSurfaceInv={value:inv};shader.uniforms.uJetSurfaceRole={value:r};
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nuniform mat4 uJetSurfaceInv; varying vec3 vJetSurfaceP;').replace('#include <begin_vertex>','#include <begin_vertex>\nvJetSurfaceP=(uJetSurfaceInv*modelMatrix*vec4(position,1.)).xyz;');
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\n'+code);
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
     vec4 jsS=vec4(0.);float jsHeight=0.;
     if(uJetSurfaceRole<2.5){
       jsS=jsSkin(vJetSurfaceP);diffuseColor.rgb*=1.-jsS.x*.075-jsS.y*.035-jsS.w*.045;
       jsHeight=-jsS.x*.00048+jsS.y*.00023;
       float ns=sin(dot(vJetSurfaceP,vec3(43.,17.,53.)))*sin(dot(vJetSurfaceP,vec3(-27.,39.,24.)));
       float footprint=max(length(dFdx(vJetSurfaceP)),length(dFdy(vJetSurfaceP)));
       jsHeight+=ns*.000045*(1.-smoothstep(.002,.025,footprint));
       float so=(1.-smoothstep(.23,.47,length(vec2(abs(vJetSurfaceP.x)-1.18,vJetSurfaceP.y-.51))))*smoothstep(2.56,2.86,vJetSurfaceP.z);
       diffuseColor.rgb*=1.-so*.13;
     }else if(uJetSurfaceRole<5.5){
       float heat=smoothstep(2.38,2.82,vJetSurfaceP.z)*(1.-smoothstep(2.85,3.06,vJetSurfaceP.z))*(1.-smoothstep(.38,.52,length(vec2(abs(vJetSurfaceP.x)-1.18,vJetSurfaceP.y-.51))));
       vec3 oxide=mix(vec3(1.10,.74,.39),vec3(.47,.64,1.04),smoothstep(2.63,2.82,vJetSurfaceP.z));
       diffuseColor.rgb*=mix(vec3(1.),oxide,.48*heat);
     }`);
    shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
     roughnessFactor=clamp(roughnessFactor+jsS.x*.13+jsS.y*.05-jsS.z*.10+jsS.w*.40,0.07,1.);`);
    shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
      if(uJetSurfaceRole<2.5)normal=jsPerturb(normal,-vViewPosition,jsHeight);`);
    shader.fragmentShader=shader.fragmentShader.replace('#include <clearcoat_normal_fragment_maps>',`#include <clearcoat_normal_fragment_maps>
      #ifdef USE_CLEARCOAT
       if(uJetSurfaceRole<2.5)clearcoatNormal=jsPerturb(clearcoatNormal,-vViewPosition,jsHeight*.65);
      #endif`);
    shader.fragmentShader=shader.fragmentShader.replace('#include <lights_physical_fragment>',`#include <lights_physical_fragment>
      #ifdef USE_CLEARCOAT
       material.clearcoat*=1.-jsS.w*.87;
       material.clearcoatRoughness=mix(material.clearcoatRoughness,.63,jsS.w);
      #endif`);
    ++compiled;
   };
  }
  m.needsUpdate=true;
 }
 if(m!==old)o.material=m;
 const priorRender=o.onBeforeRender;
 o.onBeforeRender=function(...args){inv.copy(plane.matrixWorld).invert();priorRender.apply(this,args);};
 roles[role]=(roles[role]||0)+1;meshes++;
 });
 const info={roles,meshes,materials:materialMap.size,get compiled(){return compiled},materialFor(original){return materialMap.get(original)||original}};
 installed.set(plane,info);plane.userData.jetSurface=info;return info;
}
