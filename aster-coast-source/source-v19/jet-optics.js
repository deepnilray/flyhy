// J-12 optics. Original art, local aircraft coordinates, no external textures.
import * as T from './vendor/three.module.min.js';
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const V=(...a)=>new T.Vector3(...a);
const hash=`float optHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}`;
function cabinShader(m,u){
 const prior=m.onBeforeCompile,key=m.customProgramCacheKey.bind(m);
 m.onBeforeCompile=function(s,r){prior.call(this,s,r);Object.assign(s.uniforms,u);
 s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 optLocal; varying vec3 optRay;').replace('#include <begin_vertex>',`#include <begin_vertex>
 optLocal=position; vec3 delta=cameraPosition-(modelMatrix*vec4(position,1.)).xyz;
 optRay=vec3(dot(delta,modelMatrix[0].xyz),dot(delta,modelMatrix[1].xyz),dot(delta,modelMatrix[2].xyz));`);
 s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
 varying vec3 optLocal; varying vec3 optRay; uniform float optDay,optCabin;`)
 .replace('#include <map_fragment>',`#include <map_fragment>
 // Trace the refracted view to the shallow interior and far-side wall. Each
 // window is a separate aperture; local coordinates remain metre-stable.
 float center=-2.85+floor((optLocal.z+2.85)/1.1+.5)*1.1;
 vec2 aperture=vec2((optLocal.z-center)/.228,(optLocal.y-.145)/.170);
 vec3 ray=normalize(optRay); float facing=max(.12,abs(ray.x));
 vec2 offset=clamp(ray.zy/facing*.33,vec2(-1.9),vec2(1.9));
 vec2 interior=aperture-offset;
 float seat=(1.-smoothstep(.28,.42,abs(interior.x+.19)))*(1.-smoothstep(.28,.45,interior.y))*smoothstep(-2.,-.75,interior.y);
 float head=(1.-smoothstep(.18,.30,length((interior-vec2(-.18,.31))*vec2(.8,1.25))));
 float opposite=(1.-smoothstep(.48,.62,length((interior-vec2(.60,.18))*vec2(.82,1.35))));
 float cabinLight=clamp(optCabin*(.6+.4*optDay),0.,1.);
 vec3 wall=mix(vec3(.012,.020,.028),vec3(.094,.073,.048),cabinLight);
 vec3 inside=wall+vec3(.043,.035,.024)*cabinLight*max(seat,head)+vec3(.075,.10,.13)*opposite*optDay;
 float edge=smoothstep(.55,1.08,length(aperture));inside*=1.-edge*.60;
 float fresnel=.08+.72*pow(1.-facing,3.2);
 vec3 reflected=mix(vec3(.023,.034,.046),vec3(.10,.17,.22),optDay)*(.6+.4*smoothstep(-.2,.9,ray.y));
 diffuseColor.rgb=mix(diffuseColor.rgb,mix(inside,reflected,fresnel),optCabin);`);
 };m.customProgramCacheKey=()=>key()+'|j12cabinv2';m.needsUpdate=true;
}
function displayShader(m,u){
 const prior=m.onBeforeCompile,key=m.customProgramCacheKey.bind(m);
 m.onBeforeCompile=function(s,r){prior.call(this,s,r);Object.assign(s.uniforms,u);s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 optDisplayView;').replace('#include <begin_vertex>','#include <begin_vertex>\noptDisplayView=-(modelViewMatrix*vec4(position,1.)).xyz;');
 s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 optDisplayView; uniform float optDay,optDisplay;').replace('#include <map_fragment>',`#include <map_fragment>
 // Luminance adaptation preserves symbol contrast: dark panels remain dark,
 // emissive pixels lift by at most 12%; faint blue anti-reflection coating.
 float luminance=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
 float angle=clamp(abs(normalize(optDisplayView).z),0.,1.);
 float glare=pow(1.-angle,3.)*.015*optDay;
 diffuseColor.rgb*=mix(.94,1.12,smoothstep(.015,.22,luminance)*(.56+.44*optDay)*optDisplay);
 diffuseColor.rgb+=vec3(.65,.86,1.)*glare*optDisplay;`);};m.customProgramCacheKey=()=>key()+'|j12displayv2';m.needsUpdate=true;
}
// Exact frame endpoints in makeJetCockpit; kept inside glazing, not the panel.
function makeWetPanes(u,glass=null){
 const g=glass??jetGlazing();
 function jetGlazing(){const positions=[],uv=[],indices=[];
 for(const side of[-1,1]){const i=positions.length/3;const a=[0,.385,-4.969],b=[side*.658,.283,-4.694],c=[side*.549,.756,-4.228],d=[0,.898,-4.158];positions.push(...a,...b,...c,...d);uv.push(side===1?.5:0,0,side===1?1:.5,0,side===1?1:.5,1,side===1?.5:0,1);indices.push(i,i+1,i+2,i,i+2,i+3);}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(indices);return g;
 }
 const m=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,uniforms:u,vertexShader:`varying vec2 vWetUv; void main(){vWetUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,fragmentShader:`varying vec2 vWetUv;uniform float optWet,optSpeed,optTime,optDay,optLayer;${hash}
 // Wetting, pinning and runoff have different timing on each bead.
 vec2 cells(vec2 p,float scale,float rate){
  p*=vec2(scale,scale*.61);
  vec2 id=floor(p);
  float h=optHash(id+19.),size=optHash(id+2.);
  float life=fract(optTime*rate*(.72+.68*h)+h*9.);
  vec2 q=fract(p)-vec2(.21+.58*optHash(id+5.),.35+.30*optHash(id+9.));
  float slide=smoothstep(.20+.36*h,.94,life)*size;
  q.y+=slide*mix(.26,-.24,optSpeed);
  q.x+=slide*(.045*sin(19.*life+31.*h)-(vWetUv.x-.5)*.23*optSpeed);
  q.y*=mix(1.03,.53,slide);
  float r=(.045+.114*size)*(.80+.20*life);
  float d=length(q),age=smoothstep(.02,.14,life)*(1.-smoothstep(.72,.99,life));
  float visible=step(.37,h)*age;
  float core=(1.-smoothstep(.60*r,r,d))*visible;
  float ring=smoothstep(.42*r,.80*r,d)*(1.-smoothstep(.83*r,1.18*r,d))*visible;
  float spec=ring*smoothstep(.16*r,.86*r,dot(q,vec2(.52,.85)));
  return vec2(max(core*.90,ring*.58),spec);
 }
 void main(){vec2 uv=vWetUv;vec2 a=cells(uv,39.,.16+.34*optSpeed),b=vec2(0.);if(optLayer>.5)b=cells(uv+vec2(.37,.53),67.,.11+.46*optSpeed)*.65;vec2 w=max(a,b);float alpha=clamp((w.x*.17+w.y*.35)*optWet,0.,.40);if(alpha<.005)discard;vec3 tint=mix(vec3(.055,.077,.106),vec3(.56,.68,.75),clamp(w.y*1.45,0.,1.));tint*=.54+.46*optDay;gl_FragColor=vec4(tint,alpha);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`});let mesh=new T.Mesh(g,m);mesh.name='Windshield moisture';mesh.renderOrder=8;mesh.visible=false;return mesh;}
// Reuse the curved prop windscreen's UVs and depth buffer. No overlay on
// instruments and no full-screen post-processing pass on portable devices.
export function propRain(glass){
 const u={optDay:{value:1},optWet:{value:0},optTime:{value:0},optSpeed:{value:0},optLayer:{value:0}};
 const pane=makeWetPanes(u,glass.geometry);glass.add(pane);
 return (flight,rain,day,high)=>{
  pane.visible=rain>.025&&flight.cam==='cockpit'&&flight.cockpitView!=='clear';
  if(!pane.visible)return;
  u.optDay.value=clamp(.16+day*1.4,.12,1);u.optWet.value=rain;
  u.optSpeed.value=clamp(flight.speed/95);u.optTime.value=flight.time||0;
  u.optLayer.value=high||rain>.95?1:0;
 };
}
export function installJetOptics(jet,cockpit,{enabled=true}={}){
 const u={optDay:{value:1},optCabin:{value:1},optDisplay:{value:1},optWet:{value:0},optSpeed:{value:0},optTime:{value:0},optLayer:{value:0}};
 const cabin=new Set(),displays=new Set();if(jet.cabinGlass)cabin.add(jet.cabinGlass);jet.plane.traverse(o=>{if(o.isMesh&&o.material.name==='J12 cabin glass')cabin.add(o.material)});
 cockpit.group.traverse(o=>{if(o.isMesh&&o.material.map?.isCanvasTexture)displays.add(o.material)});
 if(enabled){for(const m of cabin)cabinShader(m,u);for(const m of displays)displayShader(m,u);}
 // The imported flight deck has no glazing mesh. Put the rain surface
 // behind its opaque window surrounds, so pillars and avionics occlude it.
 let glass=null;
 if(cockpit.sourced){
  glass=new T.PlaneGeometry(1.38,.57);
  glass.rotateX(-.38);
  glass.translate(0,.292,-4.99);
 }
 const wet=makeWetPanes(u,glass);cockpit.group.add(wet);let stats={enabled,cabinMaterials:cabin.size,displays:displays.size,wet:false,wetness:0,detail:'low'};
 return{update(f,{detail='low',quality=detail,wetness=0,rain=0,sun=null}={}){const active=enabled&&f.aircraft==='jet',inside=active&&f.cam==='cockpit',hi=detail==='high'||quality==='ultra'||quality==='effectmax';u.optDay.value=clamp(.13+(sun?.y??.7)*1.45,.12,1);u.optCabin.value=active?(detail==='low'?.73:1):0;u.optDisplay.value=inside?1:0;u.optWet.value=inside?clamp(rain*.9+wetness*.18):0;u.optSpeed.value=clamp(f.speed/145);u.optTime.value=f.time||0;u.optLayer.value=hi||rain>.95?1:0;wet.visible=inside&&f.cockpitView!=='clear'&&rain>.025;stats={...stats,wet:wet.visible,wetness:u.optWet.value,detail};},info:()=>({...stats}),ownsRainLens:()=>enabled&&cockpit.group.visible};
}
