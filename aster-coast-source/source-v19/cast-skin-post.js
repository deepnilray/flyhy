// Optional character-only screen-space diffuse subsurface scattering.
// Full-scene HDR color/depth is the input. A second, cast-only semantic
// skin mask preserves the original head/hands silhouette and skinned pose.
// Same-depth bilateral rejection prevents bleeding across lashes, hair,
// face edges, garment boundaries or foreground geometric occluders.
import * as T from './vendor/three.module.min.js';
const MASK_VERT=`
#include <common>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
attribute float skinScatter;
varying float vSkin;
void main(){
 #include <begin_vertex>
 #include <morphtarget_vertex>
 #include <skinbase_vertex>
 #include <skinning_vertex>
 #include <project_vertex>
 vSkin=skinScatter;
}`;
const MASK_FRAG=`varying float vSkin;void main(){gl_FragColor=vec4(clamp(vSkin,0.,1.),0.,0.,1.);}`;
const QUAD_VERT=`varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`;
const DIFFUSE=`
uniform sampler2D uInput,uOriginal,uMask,uDepth,uMaskDepth;
uniform vec2 uPixel,uAxis,uNearFar;
uniform float uProjectedScale,uComposite,uStrength;
varying vec2 vUv;
float linearDepth(float z){return uNearFar.x*uNearFar.y/max(uNearFar.y-(uNearFar.y-uNearFar.x)*z,.00001);}
float sceneDepth(vec2 uv){return linearDepth(texture2D(uDepth,uv).r);}
float masked(vec2 uv,float d){
 if(any(lessThan(uv,vec2(.00001)))||any(greaterThan(uv,vec2(.99999))))return 0.;
 float m=texture2D(uMask,uv).r;
 float castZ=linearDepth(texture2D(uMaskDepth,uv).r);
 // In the same camera projection, cast and full-scene depth must coincide.
 // 4mm min tolerance covers quantization; no foreground occlusion leakage.
 return m>0.93&&abs(castZ-d)<max(.004,.0006*d)?1.:0.;
}
void main(){
 vec3 original=texture2D(uOriginal,vUv).rgb;
 float d=sceneDepth(vUv),skin=masked(vUv,d);
 if(skin<.5){gl_FragColor=vec4(original,1.);return;}
 vec3 centre=texture2D(uInput,vUv).rgb;
 // 12 mm projected effective diffusion length; limited to a 6px radius.
 // Warm/red light diffuses further than blue. A modest strength preserves
 // pore highlights, geometry contours and specular lobe detail.
 float radius=clamp(.012*uProjectedScale/max(d,.25),.60,6.);
 vec3 accum=centre,weights=vec3(1.);
 for(int i=-3;i<=3;i++){if(i==0)continue;
   float t=float(i)/3.;
   vec2 uv=vUv+uAxis*uPixel*(radius*t);
   float nd=sceneDepth(clamp(uv,vec2(0.),vec2(1.)));
   float valid=masked(uv,nd);
   float z=abs(nd-d);
   float bilateral=exp(-z/max(.011,.004*d))*(1.-smoothstep(.024,.09,z))*valid;
   vec3 w=exp(-0.5*vec3(pow(t/.52,2.),pow(t/.34,2.),pow(t/.22,2.)))*bilateral;
   accum+=texture2D(uInput,clamp(uv,vec2(0.),vec2(1.))).rgb*w;weights+=w;
 }
 vec3 diffuse=accum/max(weights,vec3(.0001));
 if(uComposite>.5){
  // Keep original texture/specular high frequencies; apply only the small
  // scattering residual on visible skin, jamais across an unmasked pixel.
  diffuse=mix(original,diffuse,uStrength);
 }
 gl_FragColor=vec4(diffuse,1.);
}`;
export function createCastSkinPost(renderer){
 let res=null,disabled=false,last={active:false,reason:'idle',passes:0,pixels:0};
 const maskScene=new T.Scene(),postScene=new T.Scene(),postCam=new T.Camera(),
 maskMat=new T.ShaderMaterial({vertexShader:MASK_VERT,fragmentShader:MASK_FRAG,side:T.DoubleSide,depthTest:true,depthWrite:true,toneMapped:false}),
 geom=new T.PlaneGeometry(2,2),quad=new T.Mesh(geom);
 maskMat.defaultAttributeValues.skinScatter=[0];
 maskScene.overrideMaterial=maskMat;quad.frustumCulled=false;postScene.add(quad);
 function cleanup(){if(!res)return;for(let o of [res.mask,res.horizontal,res.result,res.mat])o.dispose();res=null}
 function create(w,h,type){
  cleanup();const mask=new T.WebGLRenderTarget(w,h,{type:T.UnsignedByteType,minFilter:T.NearestFilter,magFilter:T.NearestFilter,depthBuffer:true,stencilBuffer:false});
  mask.depthTexture=new T.DepthTexture(w,h,T.UnsignedIntType);mask.depthTexture.minFilter=mask.depthTexture.magFilter=T.NearestFilter;
  const target=()=>new T.WebGLRenderTarget(w,h,{type,minFilter:T.LinearFilter,magFilter:T.LinearFilter,depthBuffer:false,stencilBuffer:false});
  const horizontal=target(),result=target();
  const mat=new T.ShaderMaterial({vertexShader:QUAD_VERT,fragmentShader:DIFFUSE,toneMapped:false,depthTest:false,depthWrite:false,uniforms:{
   uInput:{value:null},uOriginal:{value:null},uMask:{value:mask.texture},uDepth:{value:null},uMaskDepth:{value:mask.depthTexture},
   uPixel:{value:new T.Vector2(1/w,1/h)},uAxis:{value:new T.Vector2(1,0)},uNearFar:{value:new T.Vector2(.1,1000)},uProjectedScale:{value:1},uComposite:{value:0},uStrength:{value:.42}
  }});
  quad.material=mat;res={w,h,type,mask,horizontal,result,mat};
 }
 function disable(reason='inactive'){last={active:false,reason,passes:0,pixels:0};cleanup()}
 function render(source,cam,w,h,root,baseRender){
  if(disabled||!root?.visible||!root.parent||!source?.depthTexture){disable(disabled?'disabled':'no-visible-cast/depth');return source?.texture}
  if(w*h>4600000||w<32||h<32){disable('pixel-budget');return source.texture}
  const old=renderer.getRenderTarget(),clear=new T.Color(),alpha=renderer.getClearAlpha();renderer.getClearColor(clear);
  const oldParent=root.parent,oldOrder=oldParent.children.indexOf(root);
  try{
   if(!res||res.w!==w||res.h!==h||res.type!==source.texture.type)create(w,h,source.texture.type);
   const mat=res.mat,un=mat.uniforms;un.uOriginal.value=source.texture;un.uDepth.value=source.depthTexture;un.uNearFar.value.set(cam.near,cam.far);
   un.uProjectedScale.value=h/(2*Math.tan(cam.fov*Math.PI/360))*cam.zoom;
   // No other world geometry is rendered in the mask. Full-scene depth
   // rejection makes occluders outside the cast safe without redrawing them.
   maskScene.attach(root);renderer.setClearColor(0x000000,0);renderer.setRenderTarget(res.mask);renderer.clear(true,true,true);
   try{baseRender(maskScene,cam)}finally{oldParent.attach(root);let i=oldParent.children.indexOf(root);if(i>=0&&i!==oldOrder){oldParent.children.splice(i,1);oldParent.children.splice(oldOrder,0,root)}}
   renderer.setClearColor(clear,alpha);
   un.uInput.value=source.texture;un.uAxis.value.set(1,0);un.uComposite.value=0;
   renderer.setRenderTarget(res.horizontal);baseRender(postScene,postCam);
   un.uInput.value=res.horizontal.texture;un.uAxis.value.set(0,1);un.uComposite.value=1;
   renderer.setRenderTarget(res.result);baseRender(postScene,postCam);
   last={active:true,reason:'masked-skin diffusion',passes:3,pixels:w*h,radiusMetres:.012,channels:'RGB spectral widths',depthReject:true};return res.result.texture;
  }catch(e){disabled=true;try{if(root.parent!==oldParent)oldParent.attach(root)}catch{};disable('GPU-fallback: '+e.message);console.warn('Flyhy cast diffusion disabled:',e.message);return source.texture}
  finally{renderer.setClearColor(clear,alpha);renderer.setRenderTarget(old)}
 }
 return{render,disable,info:()=>({...last}),debugTextures:()=>res?{mask:res.mask.texture,result:res.result.texture}:null,dispose(){cleanup();maskMat.dispose();geom.dispose()}};
}
