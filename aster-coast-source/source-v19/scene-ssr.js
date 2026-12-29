// Genuine screen-space specular reflection: explicit receiver normal/depth mask,
// linear-depth ray march through the existing opaque scene, thickness/refinement,
// and depth/mask-checked half-resolution compositing. No off-screen surrogate.
import*as T from './vendor/three.module.min.js';
const VERT=`varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`;
const MASK_VERTEX=`varying vec3 vViewNormal;void main(){vViewNormal=normalize(normalMatrix*normal);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
const MASK_FRAGMENT=`varying vec3 vViewNormal;uniform float uCode;void main(){vec3 n=normalize(vViewNormal)*(gl_FrontFacing?1.:-1.);gl_FragColor=vec4(n*.5+.5,uCode);}`;
const RAY_FRAGMENT=`varying vec2 vUv;
uniform sampler2D uSSRScene,uSSRDepth,uSSRMask,uSSRMaskDepth;
uniform mat4 uSSRProj,uSSRInvProj;
uniform vec2 uSSRScenePixel;
uniform float uSSRNear,uSSRFar,uSSRMaxDistance,uSSRWaterMix;
float linearDepth(float z){return uSSRNear*uSSRFar/max(.00001,uSSRFar-z*(uSSRFar-uSSRNear));}
vec3 reconstruct(vec2 uv,float z){vec4 p=uSSRInvProj*vec4(uv*2.-1.,z*2.-1.,1.);return p.xyz/p.w;}
bool inside(vec2 uv){return all(greaterThan(uv,vec2(.004)))&&all(lessThan(uv,vec2(.996)));}
bool receiver(vec2 uv,float z,out vec4 m){m=texture2D(uSSRMask,uv);float rz=texture2D(uSSRMaskDepth,uv).r;return m.a>.009&&abs(rz-z)<.00000018&&z<.9999995;}
vec2 projectUV(vec3 p){vec4 q=uSSRProj*vec4(p,1.);return q.xy/q.w*.5+.5;}
void main(){gl_FragColor=vec4(0.);float z=texture2D(uSSRDepth,vUv).r;vec4 mask;if(!receiver(vUv,z,mask))return;
 vec3 p=reconstruct(vUv,z),n=normalize(mask.rgb*2.-1.),view=normalize(p);if(dot(n,-view)<.005)return;
 bool metal=mask.a>.5;float roughness=clamp((mask.a-(metal?.50:0.)-.02)/.45,.015,.75);
 vec3 r=normalize(reflect(view,n));float d=-p.z; // reject anything behind/too close to eye or beyond useful view
 if(d<=uSSRNear||d>6000.)return;
 float maxLen=min(uSSRMaxDistance,max(20.,d*2.6));
 float bias=max(.045,d*.00016);vec3 origin=p+n*bias+r*bias;
 float t0=0.,prev=0.;bool hadFront=false;vec2 hitUV=vec2(0.);float hitConfidence=0.;
 // Quadratic step spacing covers near details and farther reflected terrain;
 // if a thin object falls between steps, fail closed rather than fake a hit.
 const int STEPS=48;
 for(int i=1;i<=STEPS;i++){
  float q=float(i)/float(STEPS);float t=maxLen*(.15*q+.85*q*q);vec3 v=origin+r*t;
  if(v.z>-.07)break;vec2 uv=projectUV(v);if(!inside(uv))break;
  float sz=texture2D(uSSRDepth,uv).r;
  if(sz>=.9999995){hadFront=true;prev=-1.;t0=t;continue;}
  float sd=linearDepth(sz),dif=-v.z-sd;
  if(dif<0.)hadFront=true;
  if(hadFront&&dif>=0.&&prev<=0.){
   float a=t0,b=t;vec2 h=uv;
   for(int k=0;k<7;k++){float m=(a+b)*.5;vec3 mid=origin+r*m;h=projectUV(mid);float dz=texture2D(uSSRDepth,h).r;float delta=-mid.z-linearDepth(dz);if(delta>0.)b=m;else a=m;}
   float th=(a+b)*.5;vec3 hp=origin+r*th;h=projectUV(hp);float hz=texture2D(uSSRDepth,h).r,hd=linearDepth(hz),err=abs(-hp.z-hd);
   // A depth discontinuity is not a surface intersection. Require a real hit
   // with view-depth thickness, adjacent support and no same-water self mirror.
   float support=0.;for(int j=0;j<4;j++){vec2 off=j==0?vec2(1.,0.):j==1?vec2(-1.,0.):j==2?vec2(0.,1.):vec2(0.,-1.);float nd=linearDepth(texture2D(uSSRDepth,h+off*uSSRScenePixel).r);support+=1.-smoothstep(max(.2,hd*.009),max(.5,hd*.035),abs(nd-hd));}
   float thick=max(.30,hd*.0016);vec4 hm;bool same=receiver(h,hz,hm)&&!metal&&hm.a<.5;
   if(hz<.9999995&&inside(h)&&err<thick&&th>max(.18,bias*4.)&&support>1.5&&!same){
    float edge=min(min(h.x,h.y),min(1.-h.x,1.-h.y));hitUV=h;hitConfidence=(1.-smoothstep(thick*.20,thick,err))*smoothstep(.008,.10,edge)*min(1.,support*.34)*(1.-smoothstep(maxLen*.65,maxLen,th));break;
   }
   // No valid intersection at a discontinuity: don't reflect whatever fell
   // behind the obstacle. Stop this ray (offscreen/uncertain => ordinary IBL).
   break;
  }
  prev=dif;t0=t;
 }
 if(hitConfidence<.005)return;
 float facing=clamp(dot(n,-view),0.,1.),f0=metal?.22:.0204;
 float fresnel=f0+(1.-f0)*pow(1.-facing,5.);
 float strength=hitConfidence*(1.-roughness*.8)*mix(metal?.22:uSSRWaterMix*.45,metal?.64:uSSRWaterMix,fresnel);
 vec2 b=uSSRScenePixel*(1.+roughness*3.);vec3 color=texture2D(uSSRScene,hitUV).rgb*.62;
 color+=.095*(texture2D(uSSRScene,hitUV+vec2(b.x,0.)).rgb+texture2D(uSSRScene,hitUV-vec2(b.x,0.)).rgb+texture2D(uSSRScene,hitUV+vec2(0.,b.y)).rgb+texture2D(uSSRScene,hitUV-vec2(0.,b.y)).rgb);
 gl_FragColor=vec4(max(color,vec3(0.)),clamp(strength,0.,.68));
}`;
export const SSR_COMPOSITE_GLSL=`
uniform sampler2D uSSRHit,uSSRMaskComposite,uSSRMaskDepthComposite,uSSRDepthComposite;
uniform vec2 uSSRHalfPixel;
uniform float uSSRActive,uSSRNearComposite,uSSRFarComposite;
float ssrDepth(float z){return uSSRNearComposite*uSSRFarComposite/max(.00001,uSSRFarComposite-z*(uSSRFarComposite-uSSRNearComposite));}
vec3 applySSR(vec2 uv,vec3 original){
 if(uSSRActive<.5)return original;
 float z=texture2D(uSSRDepthComposite,uv).r,rz=texture2D(uSSRMaskDepthComposite,uv).r;vec4 m=texture2D(uSSRMaskComposite,uv);
 if(m.a<.009||abs(z-rz)>.00000018)return original;
 float d=ssrDepth(z);vec2 x=uv/uSSRHalfPixel-.5,i=floor(x),f=fract(x);vec4 sum=vec4(0.);float total=0.;
 // Receiver/depth aware upsample: no white reflection halos on plane edge,
 // buildings, aircraft or a mountain's silhouette.
 for(int sy=0;sy<2;sy++)for(int sx=0;sx<2;sx++){
  vec2 k=vec2(float(sx),float(sy)),q=(i+k+.5)*uSSRHalfPixel;float dz=texture2D(uSSRDepthComposite,q).r;
  float a=texture2D(uSSRMaskComposite,q).a,rz2=texture2D(uSSRMaskDepthComposite,q).r;
  float w=mix(1.-f.x,f.x,k.x)*mix(1.-f.y,f.y,k.y);
  if(a<.009||abs(rz2-dz)>.00000018||abs(a-m.a)>.12)w=0.;
  w*=exp(-abs(d-ssrDepth(dz))/max(.25,d*.003));vec4 h=texture2D(uSSRHit,q);
  sum.rgb+=h.rgb*h.a*w;sum.a+=h.a*w;total+=w;
 }
 if(total<.002||sum.a<.001)return original;
 return mix(original,sum.rgb/sum.a,clamp(sum.a/total,0.,.68));
}`;
const maskCode=(roughness,metal)=>.02+.45*Math.max(.015,Math.min(.75,roughness))+(metal?.5:0);
function isVisible(o){for(let p=o;p;p=p.parent)if(!p.visible)return false;return true;}
function eligibleMaterial(m){if(!m||Array.isArray(m)||m.transparent||m.opacity<.98||m.depthWrite===false)return false;return !!((m.isMeshStandardMaterial||m.isMeshPhysicalMaterial)&&Number.isFinite(m.roughness)&&m.roughness<.46&&((m.metalness||0)>.24||(m.clearcoat||0)>.24));}
export function createSceneSSR(renderer,scene){
 const maskScene=new T.Scene(),post=new T.Scene(),postCam=new T.Camera(),quad=new T.Mesh(new T.PlaneGeometry(2,2));quad.frustumCulled=false;post.add(quad);
 const rayU={uSSRScene:{value:null},uSSRDepth:{value:null},uSSRMask:{value:null},uSSRMaskDepth:{value:null},uSSRProj:{value:new T.Matrix4()},uSSRInvProj:{value:new T.Matrix4()},uSSRScenePixel:{value:new T.Vector2(1,1)},uSSRNear:{value:.1},uSSRFar:{value:65000},uSSRMaxDistance:{value:2600},uSSRWaterMix:{value:.40}};
 const rayMat=new T.ShaderMaterial({vertexShader:VERT,fragmentShader:RAY_FRAGMENT,uniforms:rayU,depthWrite:false,depthTest:false,toneMapped:false});quad.material=rayMat;
 const composite={uSSRHit:{value:null},uSSRMaskComposite:{value:null},uSSRMaskDepthComposite:{value:null},uSSRDepthComposite:{value:null},uSSRHalfPixel:{value:new T.Vector2(1,1)},uSSRActive:{value:0},uSSRNearComposite:{value:.1},uSSRFarComposite:{value:65000}};
 const receiverSphere=new T.Sphere(),proxies=new Map(),materials=new Map();let maskRT=null,hitRT=null,stats={active:false,receivers:0,receiverDraws:0,passes:0,raySteps:48,hitSize:[0,0],reason:'idle'};
 function material(code){let key=code.toFixed(3);if(!materials.has(key))materials.set(key,new T.ShaderMaterial({vertexShader:MASK_VERTEX,fragmentShader:MASK_FRAGMENT,uniforms:{uCode:{value:code}},toneMapped:false,depthTest:true,depthWrite:true,side:T.DoubleSide}));return materials.get(key);}
 function add(o,water,visible,camera){if(!o?.isMesh||!o.geometry?.attributes?.normal||o.isInstancedMesh||o.isSkinnedMesh||o.morphTargetInfluences||!isVisible(o))return;if(!water&&!eligibleMaterial(o.material))return;
  if(!o.geometry.boundingSphere)o.geometry.computeBoundingSphere();receiverSphere.copy(o.geometry.boundingSphere).applyMatrix4(o.matrixWorld);if(camera.position.distanceTo(receiverSphere.center)-receiverSphere.radius>6200)return;
  const code=maskCode(water?.16:o.material.roughness,!water),m=material(code);let p=proxies.get(o);if(!p){p=new T.Mesh(o.geometry,m);p.matrixAutoUpdate=false;maskScene.add(p);proxies.set(o,p);}p.geometry=o.geometry;p.material=m;p.matrix.copy(o.matrixWorld);p.matrixWorldNeedsUpdate=true;p.visible=true;p.frustumCulled=o.frustumCulled;visible.add(o);}
 function gather(camera){const visible=new Set(),r=scene.userData.ssrReceivers||{};for(const root of r.water||[])root?.traverse(o=>add(o,true,visible,camera));for(const root of r.glossy||[])root?.traverse(o=>add(o,false,visible,camera));for(const[o,p]of proxies)p.visible=visible.has(o);return visible.size;}
 function release(){if(maskRT)maskRT.dispose();if(hitRT)hitRT.dispose();maskRT=hitRT=null;composite.uSSRHit.value=composite.uSSRMaskComposite.value=composite.uSSRMaskDepthComposite.value=null;}
 function disable(why='disabled'){composite.uSSRActive.value=0;stats={active:false,receivers:0,receiverDraws:0,passes:0,raySteps:48,hitSize:[0,0],reason:why};release();}
 function render(color,depth,camera,w,h,baseRender,options={}){
  if(!color||!depth||w*h>4600000){disable('unsupported budget/depth');return false;}
  scene.updateMatrixWorld(true);let count=gather(camera);if(!count){disable('no reflective receivers');return false;}
  const oldTarget=renderer.getRenderTarget(),oldClear=renderer.getClearColor(new T.Color()),oldAlpha=renderer.getClearAlpha(),oldAuto=renderer.autoClear,oldTone=renderer.toneMapping,oldShadow=renderer.shadowMap.autoUpdate;
  const hw=Math.max(1,Math.ceil(w*.5)),hh=Math.max(1,Math.ceil(h*.5));
  try{
   if(!maskRT){maskRT=new T.WebGLRenderTarget(w,h,{type:T.HalfFloatType,format:T.RGBAFormat,minFilter:T.NearestFilter,magFilter:T.NearestFilter,depthBuffer:true,stencilBuffer:false});maskRT.depthTexture=new T.DepthTexture(w,h,T.UnsignedIntType);maskRT.depthTexture.minFilter=maskRT.depthTexture.magFilter=T.NearestFilter;hitRT=new T.WebGLRenderTarget(hw,hh,{type:T.HalfFloatType,format:T.RGBAFormat,minFilter:T.NearestFilter,magFilter:T.NearestFilter,depthBuffer:false,stencilBuffer:false});}
   else if(maskRT.width!==w||maskRT.height!==h){maskRT.setSize(w,h);hitRT.setSize(hw,hh);}
   renderer.autoClear=true;renderer.setClearColor(0,0);renderer.toneMapping=T.NoToneMapping;renderer.shadowMap.autoUpdate=false;
   let calls=renderer.info.render.calls;renderer.setRenderTarget(maskRT);baseRender(maskScene,camera);const draws=renderer.info.autoReset?renderer.info.render.calls:Math.max(0,renderer.info.render.calls-calls);
   Object.assign(rayU.uSSRScene,{value:color});rayU.uSSRDepth.value=depth;rayU.uSSRMask.value=maskRT.texture;rayU.uSSRMaskDepth.value=maskRT.depthTexture;rayU.uSSRProj.value.copy(camera.projectionMatrix);rayU.uSSRInvProj.value.copy(camera.projectionMatrixInverse);rayU.uSSRScenePixel.value.set(1/w,1/h);rayU.uSSRNear.value=camera.near;rayU.uSSRFar.value=camera.far;rayU.uSSRWaterMix.value=options.planarActive?.34:.55;
   renderer.setRenderTarget(hitRT);baseRender(post,postCam);
   composite.uSSRHit.value=hitRT.texture;composite.uSSRMaskComposite.value=maskRT.texture;composite.uSSRMaskDepthComposite.value=maskRT.depthTexture;composite.uSSRDepthComposite.value=depth;composite.uSSRHalfPixel.value.set(1/hw,1/hh);composite.uSSRNearComposite.value=camera.near;composite.uSSRFarComposite.value=camera.far;composite.uSSRActive.value=1;
   stats={active:true,receivers:count,receiverDraws:draws,passes:2,raySteps:48,hitSize:[hw,hh],reason:'screen-space; verified opaque screen hits only',waterFallback:'existing planar/IBL retained where no SSR hit'};return true;
  }catch(e){disable(String(e?.message||e));return false;}
  finally{renderer.setRenderTarget(oldTarget);renderer.setClearColor(oldClear,oldAlpha);renderer.autoClear=oldAuto;renderer.toneMapping=oldTone;renderer.shadowMap.autoUpdate=oldShadow;}
 }
 return{uniforms:composite,render,disable,info:()=>({...stats}),debug:()=>({maskRT,hitRT}),dispose(){disable('disposed');quad.geometry.dispose();rayMat.dispose();for(let m of materials.values())m.dispose();materials.clear();proxies.clear();}};
}
