// Depth-aware half-resolution local ambient occlusion. No new world geometry,
// scene traversal or normal prepass. Uses the existing HDR scene depth texture.
import * as T from './vendor/three.module.min.js';
const VERT=`
varying vec2 vUv;
void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}
`;
const AO=`
uniform highp sampler2D uDepth;
uniform mat4 uInvProjection;
uniform vec2 uFullPixel,uProjScale;
uniform float uNear,uFar,uSamples;
varying vec2 vUv;
vec2 depthUV(vec2 p){return(floor(clamp(p,vec2(.0),vec2(.999999))/uFullPixel)+.5)*uFullPixel;}
float zAt(vec2 p){return texture2D(uDepth,depthUV(p)).r;}
float linearDepth(float z){return uNear*uFar/max(.00001,uFar-(uFar-uNear)*z);}
vec3 viewAt(vec2 p,float z){vec4 q=uInvProjection*vec4(depthUV(p)*2.-1.,z*2.-1.,1.);return q.xyz/q.w;}
void main(){
 float z=zAt(vUv),d=linearDepth(z);
 // Distant scenery and empty sky cannot create nearby contact occlusion.
 if(z>=.999998||d>680.||d<.62){gl_FragColor=vec4(1.,min(d,1000.),0.,1.);return;}
 vec3 p=viewAt(vUv,z);
 float zl=zAt(vUv-vec2(uFullPixel.x,0.)),zr=zAt(vUv+vec2(uFullPixel.x,0.));
 float zb=zAt(vUv-vec2(0.,uFullPixel.y)),zt=zAt(vUv+vec2(0.,uFullPixel.y));
 vec3 l=viewAt(vUv-vec2(uFullPixel.x,0.),zl),r=viewAt(vUv+vec2(uFullPixel.x,0.),zr);
 vec3 b=viewAt(vUv-vec2(0.,uFullPixel.y),zb),t=viewAt(vUv+vec2(0.,uFullPixel.y),zt);
 // Choose one-sided derivatives at silhouettes instead of constructing
 // a false normal from the foreground and unrelated horizon mesh.
 vec3 dx=abs(p.z-l.z)<abs(r.z-p.z)?p-l:r-p;
 vec3 dy=abs(p.z-b.z)<abs(t.z-p.z)?p-b:t-p;
 vec3 cr=cross(dx,dy);float nLength=length(cr);if(nLength<.00001){gl_FragColor=vec4(1.,d,0.,1.);return;}
 vec3 n=cr/nLength;if(dot(n,-p)<0.)n=-n;
 float radius=clamp(d*.058,1.25,19.);
 vec2 rad=clamp(radius*uProjScale*.5/max(1.,d),uFullPixel*2.0,uFullPixel*48.);
 float occ=0.;
 float rotation=6.2831853*fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))));
 for(int i=0;i<12;i++){
  if(float(i)>=uSamples)break;
  float k=float(i)+.5;
  float a=k*2.39996323+rotation,rr=sqrt(k/uSamples);
  vec2 uv=vUv+vec2(cos(a),sin(a))*rad*rr;
  if(any(lessThan(uv,vec2(.001)))||any(greaterThan(uv,vec2(.999))))continue;
  float sz=zAt(uv);if(sz>=.999998)continue;
  vec3 delta=viewAt(uv,sz)-p;
  float lengthD=length(delta);if(lengthD<max(.02,radius*.02)||lengthD>radius*1.25)continue;
  // Plane-aligned neighbors have zero contribution. Real nearby above-plane
  // geometry contributes in the receiver hemisphere, with linear-depth rejection.
  float h=dot(n,delta)/max(.001,lengthD);
  float w=smoothstep(.08,.55,h)*(1.-smoothstep(radius*.28,radius*1.25,lengthD));
  occ+=w;
 }
 float fade=1.-smoothstep(260.,620.,d);
 float a=clamp(1.-occ/uSamples*2.1*fade,.56,1.);
 gl_FragColor=vec4(a,d,0.,1.);
}
`;
const FILTER=`
uniform highp sampler2D uInput;
uniform vec2 uPixel;
uniform float uHigh;
varying vec2 vUv;
void main(){
 vec2 center=texture2D(uInput,vUv).rg;
 if(center.y>680.){gl_FragColor=vec4(1.,center.y,0.,1.);return;}
 float result=center.x*3.,wt=3.;
 for(int j=-2;j<=2;j++)for(int i=-2;i<=2;i++){
  if(i==0&&j==0)continue;if(uHigh<.5&&(abs(i)+abs(j)>1))continue;
  vec2 o=vec2(float(i),float(j)),tap=texture2D(uInput,vUv+o*uPixel).rg;
  float w=exp(-abs(tap.y-center.y)/max(.18,center.y*.028))*exp(-dot(o,o)*.23)*2.;
  result+=tap.x*w;wt+=w;
 }
 gl_FragColor=vec4(result/wt,center.y,0.,1.);
}
`;
export const AO_COMPOSITE_GLSL=`
uniform highp sampler2D uAO,uAODepth;
uniform vec2 uAOPixel,uAONearFar;
uniform float uAOActive,uAOStrength;
float aoLinear(float z){return uAONearFar.x*uAONearFar.y/max(.00001,uAONearFar.y-(uAONearFar.y-uAONearFar.x)*z);}
vec3 applyContactAO(vec2 uv,vec3 c){
 if(uAOActive<.5)return c;float z=texture2D(uAODepth,uv).r,d=aoLinear(z);if(z>=.999998||d>620.||d<.62)return c;
 // Four depth-bilateral taps from the half resolution image. The nearest
 // background geometry never bleeds onto foreground edges (or vice versa).
 vec2 p=uv/uAOPixel-.5,f=fract(p),base=(floor(p)+.5)*uAOPixel;
 float total=0.,ao=0.;
 for(int j=0;j<2;j++)for(int i=0;i<2;i++){
  vec2 k=vec2(float(i),float(j));vec2 w=mix(1.-f,f,k);
  vec2 tap=texture2D(uAO,clamp(base+k*uAOPixel,vec2(.0),vec2(1.))).rg;
  float wt=w.x*w.y*exp(-abs(d-tap.y)/max(.17,d*.028));
  total+=wt;ao+=tap.x*wt;
 }
 float value=total>.03?ao/total:1.;
 return c*(1.-uAOStrength*(1.-value));
}
`;
export function createContactAO(renderer){
 const state={active:false,reason:'not selected',width:0,height:0,samples:0,passes:0},uniforms={uAO:{value:null},uAODepth:{value:null},uAOPixel:{value:new T.Vector2(1,1)},uAONearFar:{value:new T.Vector2(.42,65000)},uAOActive:{value:0},uAOStrength:{value:.55}};
 const scene=new T.Scene(),camera=new T.Camera(),geometry=new T.PlaneGeometry(2,2),mat=new T.ShaderMaterial({vertexShader:VERT,fragmentShader:AO,depthTest:false,depthWrite:false,toneMapped:false,uniforms:{uDepth:{value:null},uInvProjection:{value:new T.Matrix4()},uFullPixel:{value:new T.Vector2()},uProjScale:{value:new T.Vector2()},uNear:{value:.42},uFar:{value:65000},uSamples:{value:8}}}),quad=new T.Mesh(geometry,mat),filter=new T.ShaderMaterial({vertexShader:VERT,fragmentShader:FILTER,depthTest:false,depthWrite:false,toneMapped:false,uniforms:{uInput:{value:null},uPixel:{value:new T.Vector2()},uHigh:{value:1}}});quad.frustumCulled=false;scene.add(quad);let rt=null,filtered=null;
 function disable(reason='disabled'){uniforms.uAOActive.value=0;state.active=false;state.reason=reason;state.passes=0;state.samples=0;if(rt){rt.dispose();rt=null;}if(filtered){filtered.dispose();filtered=null;}state.width=state.height=0;uniforms.uAO.value=null;uniforms.uAODepth.value=null;}
 function render(depth,cam,w,h,draw,high){
  if(!depth||!cam.isPerspectiveCamera){disable('no perspective depth');return false;}
  const rw=Math.max(1,Math.ceil(w*.5)),rh=Math.max(1,Math.ceil(h*.5));if(!rt){const opts={type:T.HalfFloatType,depthBuffer:false,minFilter:T.NearestFilter,magFilter:T.NearestFilter};rt=new T.WebGLRenderTarget(rw,rh,opts);filtered=new T.WebGLRenderTarget(rw,rh,opts);}else if(rt.width!==rw||rt.height!==rh){rt.setSize(rw,rh);filtered.setSize(rw,rh);}
  const u=mat.uniforms;u.uDepth.value=depth;u.uInvProjection.value.copy(cam.projectionMatrixInverse);u.uFullPixel.value.set(1/w,1/h);u.uProjScale.value.set(cam.projectionMatrix.elements[0],cam.projectionMatrix.elements[5]);u.uNear.value=cam.near;u.uFar.value=cam.far;u.uSamples.value=high?12:8;
  const old=renderer.getRenderTarget();
  try{quad.material=mat;renderer.setRenderTarget(rt);draw(scene,camera);filter.uniforms.uInput.value=rt.texture;filter.uniforms.uPixel.value.set(1/rw,1/rh);filter.uniforms.uHigh.value=high?1:0;quad.material=filter;renderer.setRenderTarget(filtered);draw(scene,camera);Object.assign(state,{active:true,reason:'half-res depth hemisphere contact AO + bilateral filter',width:rw,height:rh,samples:u.uSamples.value,passes:2});uniforms.uAO.value=filtered.texture;uniforms.uAODepth.value=depth;uniforms.uAOPixel.value.set(1/rw,1/rh);uniforms.uAONearFar.value.set(cam.near,cam.far);uniforms.uAOActive.value=1;uniforms.uAOStrength.value=high?.66:.58;return true;}
  catch(e){disable(String(e?.message||e));return false;}
  finally{renderer.setRenderTarget(old);}
 }
 return{uniforms,render,disable,info:()=>({...state}),dispose(){disable();geometry.dispose();mat.dispose();filter.dispose();}};
}
