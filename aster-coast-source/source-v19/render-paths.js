// Optional hybrid deferred lighting + weighted blended order-independent transparency.
// Aircraft PBR subset is genuinely deferred into three real FP16 G-buffer attachments;
// all unrecognized/custom world materials remain forward. OIT is exact to the weighted
// blended algorithm (not exact sorted compositing), in two commutative FP16 passes.
// The existing terrain, clouds, valley mist and planar reflection paths are untouched.
import * as T from './vendor/three.module.min.js';
const renderable=o=>o.isMesh||o.isPoints||o.isLine||o.isSprite;
const materialList=o=>Array.isArray(o.material)?o.material:[o.material];
const finite=n=>Number.isFinite(n)?n:0;
const GBUF_VERT=`
out vec3 gNormal;out vec3 gColor;
void main(){gNormal=normalize(normalMatrix*normal);gColor=vec3(1.);
#ifdef USE_COLOR
 gColor=color.rgb;
#endif
 gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
`;
const GBUF_FRAG=`
in vec3 gNormal;in vec3 gColor;
uniform vec3 gAlbedo,gEmissive;uniform float gRough,gMetal,gCoat;
layout(location=0) out vec4 g0;layout(location=1) out vec4 g1;layout(location=2) out vec4 g2;
void main(){vec3 n=normalize(gNormal)*(gl_FrontFacing?1.:-1.);g0=vec4(gAlbedo*gColor,clamp(gRough,.06,1.));g1=vec4(n*.5+.5,clamp(gMetal,0.,1.));g2=vec4(gEmissive,clamp(gCoat,0.,1.));}
`;
const QUAD_VERT=`varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`;
const DEFERRED_FRAG=`
varying vec2 vUv;uniform sampler2D uAlbedo,uNormal,uEmissive,uGDepth;uniform mat4 uInvProj;
uniform vec3 uSunView,uSunColor,uSky,uGround,uUpView;uniform float uSunIntensity,uAmbientIntensity;
#define LIGHTS 8
uniform int uLocalLightCount;uniform vec3 uLocalPosition[LIGHTS],uLocalColor[LIGHTS],uLocalDirection[LIGHTS];uniform vec4 uLocalParams[LIGHTS];
const float PI=3.14159265359;
float Dggx(float nh,float rough){float a=rough*rough,a2=a*a,d=nh*nh*(a2-1.)+1.;return a2/max(.0001,PI*d*d);}
float smith(float nv,float nl,float rough){float k=(rough+1.)*(rough+1.)*.125;float a=nv/max(.0001,nv*(1.-k)+k),b=nl/max(.0001,nl*(1.-k)+k);return a*b;}
vec3 fresnel(float hv,vec3 f0){return f0+(vec3(1.)-f0)*pow(1.-hv,5.);}
vec3 evaluateLight(vec3 N,vec3 V,vec3 L,vec3 albedo,vec3 f0,float rough,float metal,float coat){vec3 H=normalize(V+L);float nv=max(.001,dot(N,V)),nl=max(0.,dot(N,L)),nh=max(0.,dot(N,H)),hv=max(0.,dot(H,V));vec3 F=fresnel(hv,f0);vec3 diffuse=(1.-metal)*(vec3(1.)-F)*albedo/PI;vec3 spec=Dggx(nh,rough)*smith(nv,nl,rough)*F/max(.001,4.*nv*nl);float coatSpec=coat*Dggx(nh,.21)*smith(nv,nl,.21)*(.04+.96*pow(1.-hv,5.))/max(.001,4.*nv*nl);return (diffuse+spec+vec3(coatSpec))*nl;}
void main(){float depth=texture2D(uGDepth,vUv).r;if(depth>=.99999999)discard;
 vec4 a=texture2D(uAlbedo,vUv),b=texture2D(uNormal,vUv),e=texture2D(uEmissive,vUv);vec3 albedo=a.rgb,N=normalize(b.rgb*2.-1.);float rough=a.a,metal=b.a,coat=e.a;
 vec4 p=uInvProj*vec4(vUv*2.-1.,depth*2.-1.,1.);vec3 P=p.xyz/max(abs(p.w),.000001),V=normalize(-P);float nv=max(.001,dot(N,V));vec3 f0=mix(vec3(.04),albedo,metal);
 vec3 direct=evaluateLight(N,V,normalize(uSunView),albedo,f0,rough,metal,coat)*uSunColor*uSunIntensity;
 // Actual visible game point/spot lights, reconstructed at the G-buffer surface.
 // This optional aircraft subset does not sample the forward shadow maps.
 for(int i=0;i<LIGHTS;i++){if(i>=uLocalLightCount)break;vec3 d=uLocalPosition[i]-P;float dist=max(.1,length(d));vec3 L=d/dist;vec4 param=uLocalParams[i];float att=1./max(.01,pow(dist,param.y));if(param.x>0.){float cut=clamp(1.-pow(dist/param.x,4.),0.,1.);att*=cut*cut;}if(param.z>-1.)att*=smoothstep(param.z,param.w,dot(-L,uLocalDirection[i]));direct+=evaluateLight(N,V,L,albedo,f0,rough,metal,coat)*uLocalColor[i]*att;}
 vec3 amb=mix(uGround,uSky,clamp(.5+.5*dot(N,uUpView),0.,1.));vec3 R=reflect(-V,N),env=mix(uGround,uSky,clamp(.5+.5*dot(R,uUpView),0.,1.));
 vec3 ambient=(albedo*(1.-metal)*amb*.52+env*fresnel(nv,f0)*(.19+.42*(1.-rough)))*uAmbientIntensity;
 gl_FragColor=vec4(max(vec3(0.),direct+ambient+e.rgb),1.);
 gl_FragDepth=depth;
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`;
const OIT_RESOLVE=`varying vec2 vUv;uniform sampler2D uAccum,uReveal;
void main(){vec4 a=texture2D(uAccum,vUv);float alpha=clamp(1.-texture2D(uReveal,vUv).r,0.,1.);if(alpha<.0001||a.a<.00001)discard;gl_FragColor=vec4(a.rgb/max(a.a,.0001),alpha);}`;
const OIT_HEADER=`
uniform sampler2D fxOpaqueDepth;uniform vec2 fxOitSize;uniform vec2 fxNearFar;
float fxLinearDepth(float z){return fxNearFar.x*fxNearFar.y/max(.000001,fxNearFar.y-z*(fxNearFar.y-fxNearFar.x));}
`;
const oitFinish=mode=>`\n float fxDist=fxLinearDepth(gl_FragCoord.z),fxSolid=fxLinearDepth(texture2D(fxOpaqueDepth,gl_FragCoord.xy/fxOitSize).r);if(fxDist>fxSolid+max(.06,fxDist*.00022))discard;float fxA=clamp(gl_FragColor.a,0.,.995);if(fxA<.0001)discard;\n${mode==='accum'?'float fxW=clamp((.11+3.2*pow(fxA,1.4))/ (1.+.00056*fxDist),.045,4.);gl_FragColor=vec4(gl_FragColor.rgb*fxA,fxA)*fxW;':'gl_FragColor=vec4(fxA);'}\n`;
// Explicitly scoped: real non-skinned, compatible constant/vertex-color aircraft
// Standard/Physical materials. Unknown material features must stay forward.
function eligiblePBR(o){const m=o.material;if(!o.isMesh||o.isInstancedMesh||o.isSkinnedMesh||Array.isArray(m)||!m?.isMeshStandardMaterial||!o.geometry?.attributes?.normal||m.transparent||m.alphaTest>0||m.depthWrite===false||m.depthTest===false||m.opacity<.999||m.wireframe)return false;
 if(m.onBeforeCompile!==T.Material.prototype.onBeforeCompile)return false;
 if(m.map||m.normalMap||m.bumpMap||m.displacementMap||m.roughnessMap||m.metalnessMap||m.emissiveMap||m.aoMap||m.lightMap||m.alphaMap||m.envMap||m.clearcoatMap||m.clearcoatNormalMap||m.clearcoatRoughnessMap||m.transmission>0||m.sheen>0||m.iridescence>0||m.anisotropy>0)return false;
 return true;}
function eligibleOIT(o){const m=o.material;return (o.isMesh||o.isPoints||o.isLine)&&!Array.isArray(m)&&m?.isShaderMaterial&&m.transparent&&m.depthWrite===false&&m.blending===T.NormalBlending&&m.fragmentShader?.includes('gl_FragColor')&&!m.glslVersion;}
const makeRT=(w,h,count=1,depth=false)=>{const t=new T.WebGLRenderTarget(w,h,{count,type:T.HalfFloatType,format:T.RGBAFormat,depthBuffer:depth,stencilBuffer:false,samples:0,generateMipmaps:false,minFilter:T.NearestFilter,magFilter:T.NearestFilter});for(const tex of t.textures){tex.colorSpace=T.NoColorSpace;tex.minFilter=tex.magFilter=T.NearestFilter;tex.generateMipmaps=false;}if(depth){t.depthTexture=new T.DepthTexture(w,h,T.UnsignedIntType);t.depthTexture.minFilter=t.depthTexture.magFilter=T.NearestFilter;}return t;};
const triCount=o=>o.isMesh?Math.floor((o.geometry.index?.count||o.geometry.attributes.position.count)/3):0;
const rootSets=(roots,test)=>{const s=new Set();for(const root of roots||[])if(root?.visible!==false)root.traverseVisible(o=>{if(test(o))s.add(o)});return s;};
function safeNumber(v,d){return Number.isFinite(v)?v:d;}
export function installAdvancedRenderPaths(renderer,scene,config){
 const gl=renderer.getContext(),floatOK=!!gl.getExtension('EXT_color_buffer_float'),mrtOK=gl.getParameter(gl.MAX_DRAW_BUFFERS)>=3,blendingOK=!!gl.getExtension('EXT_float_blend')||floatOK; // FP16 blend is core where renderable; float32 extension not needed.
 const deferredCache=new Map(),oitCache=new Map(),geometry=new T.PlaneGeometry(2,2),postScene=new T.Scene(),postCamera=new T.Camera(),quad=new T.Mesh(geometry);quad.frustumCulled=false;postScene.add(quad);
 const size=new T.Vector2(),oldColor=new T.Color(),sunView=new T.Vector3(),upView=new T.Vector3(),emissive=new T.Color();
 const deUniforms={uAlbedo:{value:null},uNormal:{value:null},uEmissive:{value:null},uGDepth:{value:null},uInvProj:{value:new T.Matrix4()},uSunView:{value:new T.Vector3(0,1,0)},uSunColor:{value:new T.Vector3(1,1,1)},uSky:{value:new T.Vector3(.4,.5,.7)},uGround:{value:new T.Vector3(.25,.22,.18)},uUpView:{value:new T.Vector3(0,1,0)},uSunIntensity:{value:1},uAmbientIntensity:{value:1},uLocalLightCount:{value:0},uLocalPosition:{value:Array.from({length:8},()=>new T.Vector3())},uLocalColor:{value:Array.from({length:8},()=>new T.Vector3())},uLocalDirection:{value:Array.from({length:8},()=>new T.Vector3(0,-1,0))},uLocalParams:{value:Array.from({length:8},()=>new T.Vector4(0,2,-1,1))}};
 const deferredQuad=new T.ShaderMaterial({uniforms:deUniforms,vertexShader:QUAD_VERT,fragmentShader:DEFERRED_FRAG,depthTest:true,depthWrite:true,depthFunc:T.LessEqualDepth,side:T.DoubleSide,toneMapped:false});
 const oitUniforms={uAccum:{value:null},uReveal:{value:null}};
 const oitQuad=new T.ShaderMaterial({uniforms:oitUniforms,vertexShader:QUAD_VERT,fragmentShader:OIT_RESOLVE,transparent:true,depthWrite:false,depthTest:false,blending:T.NormalBlending,toneMapped:false,side:T.DoubleSide});
 const fxDepth={value:null},fxSize={value:new T.Vector2()},fxNearFar={value:new T.Vector2(.1,65000)};
 let resources=null,disabledDeferred=false,disabledOIT=false,last={deferred:{active:false,reason:'off'},oit:{active:false,reason:'off'}};
 function release(){if(resources){resources.gbuf?.dispose();resources.accum?.dispose();resources.reveal?.dispose();resources=null;}deUniforms.uAlbedo.value=deUniforms.uNormal.value=deUniforms.uEmissive.value=deUniforms.uGDepth.value=null;oitUniforms.uAccum.value=oitUniforms.uReveal.value=null;fxDepth.value=null;}
 function allocate(w,h,wantD,wantO){if(!resources||resources.w!==w||resources.h!==h){release();resources={w,h,gbuf:null,accum:null,reveal:null};}if(wantD&&!resources.gbuf)resources.gbuf=makeRT(w,h,3,true);if(wantO&&!resources.accum){resources.accum=makeRT(w,h);resources.reveal=makeRT(w,h);}if(!wantD&&resources.gbuf){resources.gbuf.dispose();resources.gbuf=null;}if(!wantO&&resources.accum){resources.accum.dispose();resources.reveal.dispose();resources.accum=resources.reveal=null;}for(const t of [resources.gbuf,resources.accum,resources.reveal])if(t){renderer.setRenderTarget(t);if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('advanced render framebuffer incomplete');}}
 function gbufMaterial(orig){let m=deferredCache.get(orig);if(!m){m=new T.ShaderMaterial({glslVersion:T.GLSL3,vertexShader:GBUF_VERT,fragmentShader:GBUF_FRAG,uniforms:{gAlbedo:{value:new T.Vector3()},gEmissive:{value:new T.Vector3()},gRough:{value:1},gMetal:{value:0},gCoat:{value:0}},vertexColors:!!orig.vertexColors,side:orig.side,depthTest:true,depthWrite:true,blending:T.NoBlending,toneMapped:false});deferredCache.set(orig,m);}m.uniforms.gAlbedo.value.set(orig.color.r,orig.color.g,orig.color.b);emissive.copy(orig.emissive).multiplyScalar(orig.emissiveIntensity||0);m.uniforms.gEmissive.value.set(emissive.r,emissive.g,emissive.b);m.uniforms.gRough.value=orig.roughness;m.uniforms.gMetal.value=orig.metalness;m.uniforms.gCoat.value=orig.clearcoat||0;return m;}
 function oitMaterial(orig,mode){let pair=oitCache.get(orig);if(!pair){pair={};oitCache.set(orig,pair);}if(!pair[mode]){const m=orig.clone(),s=orig.fragmentShader,at=s.lastIndexOf('}');if(at<0)throw Error('OIT shader body absent');m.fragmentShader=OIT_HEADER+s.slice(0,at)+oitFinish(mode)+s.slice(at);m.uniforms={...orig.uniforms,fxOpaqueDepth:fxDepth,fxOitSize:fxSize,fxNearFar};m.transparent=true;m.depthWrite=false;m.depthTest=false;m.toneMapped=false;m.blending=T.CustomBlending;m.blendEquation=m.blendEquationAlpha=T.AddEquation;m.blendSrc=m.blendSrcAlpha=mode==='accum'?T.OneFactor:T.ZeroFactor;m.blendDst=m.blendDstAlpha=mode==='accum'?T.OneFactor:T.OneMinusSrcAlphaFactor;m.premultipliedAlpha=false;pair[mode]=m;}return pair[mode];}
 function updateLight(cam){const atmo=config.atmo,light=atmo?.sun,hemi=atmo?.hemi,src=light?.position||new T.Vector3(0,1,0);sunView.copy(src).normalize().transformDirection(cam.matrixWorldInverse);upView.set(0,1,0).transformDirection(cam.matrixWorldInverse);deUniforms.uSunView.value.copy(sunView);deUniforms.uUpView.value.copy(upView);deUniforms.uInvProj.value.copy(cam.projectionMatrixInverse);if(light){deUniforms.uSunColor.value.set(light.color.r,light.color.g,light.color.b);deUniforms.uSunIntensity.value=finite(light.intensity);}if(hemi){deUniforms.uSky.value.set(hemi.color.r,hemi.color.g,hemi.color.b);deUniforms.uGround.value.set(hemi.groundColor.r,hemi.groundColor.g,hemi.groundColor.b);deUniforms.uAmbientIntensity.value=finite(hemi.intensity);}const actual=[],tmp=new T.Vector3(),target=new T.Vector3();scene.traverseVisible(o=>{if((o.isPointLight||o.isSpotLight)&&o.intensity>0){o.getWorldPosition(tmp);actual.push({light:o,pos:tmp.clone(),score:o.intensity/(1+tmp.distanceToSquared(cam.position))});}});actual.sort((a,b)=>b.score-a.score);deUniforms.uLocalLightCount.value=Math.min(8,actual.length);for(let i=0;i<deUniforms.uLocalLightCount.value;i++){const {light:l,pos}=actual[i];deUniforms.uLocalPosition.value[i].copy(pos).applyMatrix4(cam.matrixWorldInverse);deUniforms.uLocalColor.value[i].set(l.color.r,l.color.g,l.color.b).multiplyScalar(finite(l.intensity));if(l.isSpotLight){l.target.getWorldPosition(target);deUniforms.uLocalDirection.value[i].copy(target).sub(pos).normalize().transformDirection(cam.matrixWorldInverse);}deUniforms.uLocalParams.value[i].set(l.distance||0,l.decay??2,l.isSpotLight?Math.cos(l.angle):-1,l.isSpotLight?Math.cos(l.angle*(1-l.penumbra)):1);}}
 function render(sc,cam,target,baseRender,opts={}){
  // This helper is called only for the finishing pipeline's *main* scene target.
  // Required depth texture and zero MSAA preserve the actual forward occlusion buffer.
  const wantD=!!opts.deferred&&!disabledDeferred&&floatOK&&mrtOK,wantO=!!opts.oit&&!disabledOIT&&floatOK&&blendingOK&&!!target?.depthTexture;
  last={deferred:{active:false,reason:opts.deferred?(!floatOK?'no-fp16-render':!mrtOK?'no-mrt':disabledDeferred?'disabled-after-error':'no-eligible'): 'off'},oit:{active:false,reason:opts.oit?(!floatOK?'no-fp16-render':!target?.depthTexture?'no-scene-depth':disabledOIT?'disabled-after-error':'no-visible-eligible'): 'off'}};
  if(!target||target.samples>0||sc!==scene||(!wantD&&!wantO)){release();baseRender(sc,cam);return false;}
  const deferredSet=wantD?rootSets(config.deferredRoots,eligiblePBR):new Set(),oitSet=wantO?rootSets(config.oitRoots,eligibleOIT):new Set();
  // Ignore non-visible ancestors and frustum-independent invisible objects already set by the game.
  const objects=[];sc.traverseVisible(o=>{if(renderable(o)&&o.material){objects.push({o,mask:o.layers.mask,material:o.material,transparent:materialList(o).every(m=>m?.transparent===true)});}});
  const objectSet=new Set(objects.map(x=>x.o));for(const o of deferredSet)if(!objectSet.has(o))deferredSet.delete(o);for(const o of oitSet)if(!objectSet.has(o))oitSet.delete(o);
  if(!deferredSet.size&&!oitSet.size){release();baseRender(sc,cam);return false;}
  const origAuto=renderer.autoClear,origAlpha=renderer.getClearAlpha(),origShadow=renderer.shadowMap.enabled,origShadowAuto=renderer.shadowMap.autoUpdate,origShadowNeeds=renderer.shadowMap.needsUpdate,origBG=sc.background,origTarget=renderer.getRenderTarget();renderer.getClearColor(oldColor);const savedColor=oldColor.clone();
  function reset(){for(const x of objects){x.o.layers.mask=x.mask;x.o.material=x.material;}renderer.setClearColor(savedColor,origAlpha);renderer.autoClear=origAuto;renderer.shadowMap.enabled=origShadow;renderer.shadowMap.autoUpdate=origShadowAuto;renderer.shadowMap.needsUpdate=origShadowNeeds;sc.background=origBG;renderer.setRenderTarget(origTarget);}
  function only(test,override=null){for(const x of objects){const on=test(x);x.o.layers.mask=on?x.mask:0;x.o.material=on&&override?override(x):x.material;}}
  try{
   const w=target.width,h=target.height;allocate(w,h,deferredSet.size>0,oitSet.size>0);const r=resources;
   renderer.setRenderTarget(target);renderer.autoClear=true;
   // Forward opaque world first. Eligible geometry is deliberately not lit in this pass.
   only(x=>!x.transparent&&!deferredSet.has(x.o));baseRender(sc,cam);
   const sceneDraws=renderer.info.render.calls;renderer.shadowMap.enabled=false;renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=false;sc.background=null;
   if(deferredSet.size){
    only(x=>deferredSet.has(x.o),x=>gbufMaterial(x.material));renderer.setClearColor(0x000000,0);renderer.setRenderTarget(r.gbuf);renderer.autoClear=true;baseRender(sc,cam);
    const gdraws=renderer.info.render.calls-sceneDraws;
    deUniforms.uAlbedo.value=r.gbuf.textures[0];deUniforms.uNormal.value=r.gbuf.textures[1];deUniforms.uEmissive.value=r.gbuf.textures[2];deUniforms.uGDepth.value=r.gbuf.depthTexture;updateLight(cam);
    // True deferred fullscreen lighting. Write the sampled G-buffer depth into the
    // original opaque framebuffer. Foreground forward geometry wins its depth test.
    quad.material=deferredQuad;renderer.setRenderTarget(target);renderer.autoClear=false;baseRender(postScene,postCamera);
    last.deferred={active:true,reason:'active-hybrid-airframes',attachments:3,depth:true,meshes:deferredSet.size,triangles:[...deferredSet].reduce((n,o)=>n+triCount(o),0),gbufferDraws:Math.max(0,gdraws),materials:new Set([...deferredSet].map(o=>deferredCache.size?objects.find(x=>x.o===o)?.material:null)).size,localLights:deUniforms.uLocalLightCount.value,passes:2,algorithm:'actual MRT albedo/normal/material/emissive+depth; deferred GGX sun, hemisphere and clearcoat; sky IBL approximation; unsupported materials forward'};
   }
   if(oitSet.size){
    fxDepth.value=target.depthTexture;fxSize.value.set(w,h);fxNearFar.value.set(cam.near,cam.far);
    only(x=>oitSet.has(x.o),x=>oitMaterial(x.material,'accum'));renderer.setRenderTarget(r.accum);renderer.autoClear=true;renderer.setClearColor(0x000000,0);baseRender(sc,cam);
    only(x=>oitSet.has(x.o),x=>oitMaterial(x.material,'reveal'));renderer.setRenderTarget(r.reveal);renderer.setClearColor(0xffffff,1);baseRender(sc,cam);
    oitUniforms.uAccum.value=r.accum.texture;oitUniforms.uReveal.value=r.reveal.texture;
    quad.material=oitQuad;renderer.setRenderTarget(target);renderer.autoClear=false;baseRender(postScene,postCamera);
    last.oit={active:true,reason:'active-particle-and-trail-subset',objects:oitSet.size,passes:3,pixels:w*h,algorithm:'dual-pass FP16 weighted accumulation and multiplicative reveal; commutative order-independent within subset; linear opaque depth reject'};
   }
   // Preserve all forward transparent layers (windows, cloud volume, ordered
   // particles outside scoped set, valley mist). They render over the composed subset.
   only(x=>x.transparent&&!oitSet.has(x.o));renderer.setRenderTarget(target);renderer.autoClear=false;renderer.setClearColor(savedColor,origAlpha);renderer.shadowMap.enabled=origShadow;baseRender(sc,cam);
   return true;
  }catch(e){if(deferredSet.size)disabledDeferred=true;if(oitSet.size)disabledOIT=true;last.deferred={active:false,reason:'fallback',error:String(e.message||e)};last.oit={active:false,reason:'fallback',error:String(e.message||e)};reset();release();baseRender(sc,cam);return false;}
  finally{reset();}
 }
 return {render,disable(){release();last={deferred:{active:false,reason:'forward-bypass'},oit:{active:false,reason:'forward-bypass'}};},info:()=>({supported:{mrt:mrtOK,fp16:floatOK,blend:blendingOK},...last}),dispose(){release();geometry.dispose();deferredQuad.dispose();oitQuad.dispose();for(const m of deferredCache.values())m.dispose();for(const p of oitCache.values())Object.values(p).forEach(m=>m.dispose());deferredCache.clear();oitCache.clear();}};
}
