import {createWholeTerrainBoxCull} from './whole-terrain-box-cull.js';
// Optional selective HDR finishing, original code for Flyhy.
// A high-end pass only: direct rendering retained on low/mobile/software and any
// unsupported or over-budget device.  All samples are linear until final ACES & sRGB.
import * as T from './vendor/three.module.min.js';
import {createContactAO,AO_COMPOSITE_GLSL} from './contact-ao.js';
import {createSceneSSR,SSR_COMPOSITE_GLSL} from './scene-ssr.js';
import {createSMAAAlternative} from './smaa-alternative.js';
import {createVisibilityHints} from './visibility-hints.js';
import {createForwardTerrainCull} from './forward-terrain-cull.js';
import {createCastSkinPost} from './cast-skin-post.js';
import {createValleyMistPost,MIST_COMPOSITE_GLSL} from './valley-mist.js';

const VERT = `
varying vec2 vUv;
void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}
`;
const EXTRACT = `
uniform sampler2D uInput;
uniform vec2 uFullPixel;
varying vec2 vUv;
float lum(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
vec3 bright(vec3 c){
  float l=lum(c), knee=.32, threshold=.85;
  float q=clamp(l-threshold+knee,0.,2.*knee);
  float factor=max(l-threshold,q*q/(4.*knee))/max(l,.001);
  return min(c*factor,vec3(8.));
}
void main(){
  vec2 d=uFullPixel*1.25;
  vec3 c=bright(texture2D(uInput,vUv+vec2(-d.x,-d.y)).rgb)
        +bright(texture2D(uInput,vUv+vec2( d.x,-d.y)).rgb)
        +bright(texture2D(uInput,vUv+vec2(-d.x, d.y)).rgb)
        +bright(texture2D(uInput,vUv+vec2( d.x, d.y)).rgb);
  gl_FragColor=vec4(c*.25,1.);
}
`;
const BLUR = `
uniform sampler2D uBright;
uniform vec2 uBloomPixel;
varying vec2 vUv;
void main(){
  // normalized 9-tap, two-dimensional tent; quarter-resolution radius 10px full-res.
  vec2 d=uBloomPixel*1.6;
  vec3 c=texture2D(uBright,vUv).rgb*4.;
  c+=texture2D(uBright,vUv+vec2(d.x,0.)).rgb*2.;
  c+=texture2D(uBright,vUv-vec2(d.x,0.)).rgb*2.;
  c+=texture2D(uBright,vUv+vec2(0.,d.y)).rgb*2.;
  c+=texture2D(uBright,vUv-vec2(0.,d.y)).rgb*2.;
  c+=texture2D(uBright,vUv+d).rgb;
  c+=texture2D(uBright,vUv-d).rgb;
  c+=texture2D(uBright,vUv+vec2(d.x,-d.y)).rgb;
  c+=texture2D(uBright,vUv+vec2(-d.x,d.y)).rgb;
  gl_FragColor=vec4(c/16.,1.);
}
`;
const TEMPORAL = `
uniform sampler2D uCurrent,uDepth,uPrevious;
uniform mat4 uInverseVP,uPreviousVP;
uniform vec2 uPixel;
uniform float uNear,uFar,uValid;
varying vec2 vUv;
float ld(float d){return (uNear*uFar)/(uFar-(uFar-uNear)*d);}
float enc(float d){return log2(1.+d)/log2(1.+uFar);}
void main(){
  vec3 c=texture2D(uCurrent,vUv).rgb;float z=texture2D(uDepth,vUv).r,d=ld(z);
  if(uValid>.5&&d>30.&&z<.999999){
    vec4 world=uInverseVP*vec4(vUv*2.-1.,z*2.-1.,1.);
    world/=max(.0000001,world.w);
    vec4 old=uPreviousVP*world;
    if(old.w>0.){
      vec3 ndc=old.xyz/old.w;vec2 uv=ndc.xy*.5+.5;
      if(all(greaterThan(uv,vec2(.002)))&&all(lessThan(uv,vec2(.998)))){
        vec4 prev=texture2D(uPrevious,uv);
        float expected=enc(ld(ndc.z*.5+.5));
        if(abs(prev.a-expected)<.008){
          vec3 lo=c,hi=c;
          for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){vec3 t=texture2D(uCurrent,vUv+vec2(float(i),float(j))*uPixel).rgb;lo=min(lo,t);hi=max(hi,t);}
          vec3 h=clamp(prev.rgb,lo-.01,hi+.01);
          float delta=length(min(c,vec3(4.))-min(h,vec3(4.)));
          float w=.80*(1.-smoothstep(.07,.70,delta));
          c=mix(c,h,w);
        }
      }
    }
  }
  gl_FragColor=vec4(c,enc(d));
}`;
const FINISH = `
uniform sampler2D uScene,uBloom,uDepth,uGradeLUT,uHistory,uHistoryDepth;
uniform mat4 uInvVP,uPrevVP;
uniform float uNear,uFar,uUltra,uPhoto,uMotion,uFocus,uHistoryValid,uTime,uOil,uLut,uOutputP3;
uniform vec2 uMotionUV,uJetNearA,uJetFarA,uJetNearB,uJetFarB;
uniform float uRainLens,uHeatStrength,uJetDepthA,uJetDepthB;

uniform vec2 uFullPixel,uSunUV;
uniform vec3 uGradeShadow,uGradeLight;
uniform float uBloomStrength,uSharpen,uAA,uSunVisible,uAspect;
varying vec2 vUv;
${MIST_COMPOSITE_GLSL}
${SSR_COMPOSITE_GLSL}
${AO_COMPOSITE_GLSL}
float lum(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
float pl(vec3 c){return sqrt(max(lum(c),0.)/(1.+max(lum(c),0.)));}
float linDepth(float d){return (uNear*uFar)/(uFar-(uFar-uNear)*d);}
float depthAt(vec2 uv){return linDepth(texture2D(uDepth,clamp(uv,vec2(0.),vec2(1.))).r);}
vec3 sceneAt(vec2 uv){return texture2D(uScene,clamp(uv,vec2(0.),vec2(1.))).rgb;}
vec3 lutLookup(vec3 v){
  // 16³ LUT stored in a 256×16 strip, interpolation across blue slices.
  vec3 q=clamp(v,0.,1.)*15.;float a=floor(q.b),b=min(15.,a+1.);
  vec2 x=vec2((a*16.+q.r+.5)/256.,(q.g+.5)/16.);
  vec2 y=vec2((b*16.+q.r+.5)/256.,(q.g+.5)/16.);
  return mix(texture2D(uGradeLUT,x).rgb,texture2D(uGradeLUT,y).rgb,fract(q.b));
}
float wakeMask(vec2 p,vec2 a,vec2 b){
 vec2 v=(b-a)*vec2(uAspect,1.),w=(p-a)*vec2(uAspect,1.);float l=max(dot(v,v),.000001),t=clamp(dot(w,v)/l,0.,1.);float d=length(w-t*v);
 return (1.-smoothstep(.005+.022*t,.014+.041*t,d))*smoothstep(.035,.15,t)*(1.-smoothstep(.72,1.,t));
}
float hash(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
void main(){
  vec3 c=texture2D(uScene,vUv).rgb;
  if(uAA>.5){
    // Directional luma edge AA, only at an edge. It avoids blur over interior
    // detail; used only if multisampling is unavailable or too costly.
    vec3 nw=texture2D(uScene,vUv+vec2(-1.,-1.)*uFullPixel).rgb;
    vec3 ne=texture2D(uScene,vUv+vec2(1.,-1.)*uFullPixel).rgb;
    vec3 sw=texture2D(uScene,vUv+vec2(-1.,1.)*uFullPixel).rgb;
    vec3 se=texture2D(uScene,vUv+vec2(1.,1.)*uFullPixel).rgb;
    float a=pl(nw),b=pl(ne),d=pl(sw),e=pl(se),m=pl(c);
    float lo=min(m,min(min(a,b),min(d,e))),hi=max(m,max(max(a,b),max(d,e)));
    if(hi-lo>max(.055,.115*hi)){
      vec2 dir=vec2(-((a+b)-(d+e)),(a+d)-(b+e));
      float reduce=max((a+b+d+e)*(.25*.125),.012);
      dir=clamp(dir/(min(abs(dir.x),abs(dir.y))+reduce),vec2(-5.),vec2(5.))*uFullPixel;
      vec3 aa=.5*(texture2D(uScene,vUv+dir*(-.166667)).rgb+texture2D(uScene,vUv+dir*.166667).rgb);
      vec3 ab=aa*.5+.25*(texture2D(uScene,vUv+dir*(-.5)).rgb+texture2D(uScene,vUv+dir*.5).rgb);
      float lb=pl(ab);
      c=mix(c,lb<lo||lb>hi?aa:ab,.73);
    }
  }
  if(uSharpen>.001){
    vec3 n=texture2D(uScene,vUv+vec2(0.,uFullPixel.y)).rgb;
    vec3 s=texture2D(uScene,vUv-vec2(0.,uFullPixel.y)).rgb;
    vec3 e=texture2D(uScene,vUv+vec2(uFullPixel.x,0.)).rgb;
    vec3 w=texture2D(uScene,vUv-vec2(uFullPixel.x,0.)).rgb;
    float l=pl(c),edge=max(max(abs(l-pl(n)),abs(l-pl(s))),max(abs(l-pl(e)),abs(l-pl(w))));
    vec3 orig=c, detail=c-.25*(n+s+e+w);
    // Do not oversharpen a high-contrast contour or amplify bright emitters.
    c+=detail*uSharpen*(1.-smoothstep(.055,.19,edge))*(1.-smoothstep(1.25,2.4,lum(c)));
    c=clamp(c,min(orig,min(min(n,s),min(e,w))),max(orig,max(max(n,s),max(e,w))));
  }
  if(uUltra>.5){
    float d=depthAt(vUv);
    // Directional reprojection for whole-view motion blur, without bleeding the
    // near aircraft/cockpit across a distant landscape silhouette.
    if(uMotion>.001 && uPhoto<.5 && d>28.){
      vec2 dir=clamp(uMotionUV,vec2(-.018),vec2(.018));
      vec3 b=c;float wt=1.;
      for(int k=1;k<=4;k++){
        float t=float(k)/4.;vec2 uv=vUv-dir*t;
        float nd=depthAt(uv);
        float w=(1.-t*.5)*exp(-abs(nd-d)/max(5.,d*.08));
        b+=sceneAt(uv)*w;wt+=w;
      }
      c=mix(c,b/wt,.47*min(1.,uMotion*35.));
    }
    // Physically motivated, bounded circle-of-confusion from linear camera
    // distances. DOF is photo/cinema only: never obscures flight instruments.
    if(uPhoto>.5 && d>3.){
      float coc=clamp(abs(1./max(d,.3)-1./max(uFocus,.3))*uFocus*.045,0.,1.);
      float r=(.55+7.5*coc)*coc;
      vec3 b=c;float wt=1.;
      for(int k=0;k<12;k++){
        float a=float(k)*2.399963,rad=sqrt((float(k)+.5)/12.)*r;
        vec2 uv=vUv+vec2(cos(a),sin(a))*rad*uFullPixel;
        float nd=depthAt(uv);
        float w=exp(-max(0.,d-nd)/max(3.,d*.10));
        vec3 tap=sceneAt(uv);float l=lum(tap);
        // Rounded highlights from a disk aperture, conservatively energy limited.
        w*=1.+min(1.8,max(0.,l-1.2)*.24);
        b+=tap*w;wt+=w;
      }
      c=mix(c,b/wt,smoothstep(.4,2.5,r));
    }
    // Screen-space, depth-based contact occlusion; deliberately limited to
    // near opaque geometry and never the sky or distant mountain silhouette.
    if(d<450. && d>1.){
      float occ=0.;vec3 bounce=vec3(0.);float bounceWeight=0.;float radius=clamp(240./max(12.,d),2.,13.);
      for(int k=0;k<8;k++){
        float a=float(k)*.785398+hash(gl_FragCoord.xy*.5)*.30;
        vec2 uv=vUv+vec2(cos(a),sin(a))*uFullPixel*radius;
        float nd=depthAt(uv);
        float delta=d-nd;
        float bw=smoothstep(.15,1.2,delta)*(1.-smoothstep(2.,max(5.,d*.12),delta));
        bounce+=min(sceneAt(uv),vec3(1.8))*bw;bounceWeight+=bw;
        occ+=smoothstep(.16,1.6,delta)*(1.-smoothstep(2.,max(4.,d*.09),delta));
      }
      if(uAOActive<.5)c*=1.-.16*occ/8.;
      // Local screen-space diffuse color bleeding, bounded and absent where
      // depths do not establish a nearby visible occluder. Not path traced GI.
      if(bounceWeight>.01)c+=max(vec3(0.),bounce/bounceWeight-c*.28)*min(.065,bounceWeight*.012);
    }
    // Mild edge streaks as camera speed increases; never a strong tunnel effect.
    vec2 edge=vUv-.5;
    float radial=dot(edge,edge);
    if(uMotion>.012 && uPhoto<.5 && d>28.){
      float e=smoothstep(.18,.43,radial)*min(.20,uMotion*4.);
      c=mix(c,.5*(sceneAt(vUv-edge*.004)+sceneAt(vUv-edge*.010)),e);
    }
    // Optional artistic oil/simplified painterly filter, only requested via
    // explicit photo look; this does not alter the geometric flight image.
    if(uOil>.5 && uPhoto>.5){
      vec3 av=vec3(0.);float wt=0.;
      for(int ix=-2;ix<=2;ix++)for(int iy=-2;iy<=2;iy++){
        vec3 tap=sceneAt(vUv+vec2(float(ix),float(iy))*uFullPixel*2.);
        float w=exp(-abs(lum(tap)-lum(c))*4.);av+=tap*w;wt+=w;
      }
      c=mix(c,av/max(.001,wt),.83);
    }
  }
  if(uUltra>.5&&uHeatStrength>.001){
    float d=depthAt(vUv);
    float a=wakeMask(vUv,uJetNearA,uJetFarA)*smoothstep(uJetDepthA+1.,uJetDepthA+7.,d);
    float b=wakeMask(vUv,uJetNearB,uJetFarB)*smoothstep(uJetDepthB+1.,uJetDepthB+7.,d);
    float mask=max(a,b)*uHeatStrength;
    if(mask>.001){vec2 wobble=vec2(sin(vUv.y*820.+uTime*18.)*.7+sin(vUv.y*410.-uTime*14.),cos(vUv.x*670.-uTime*15.));c=mix(c,sceneAt(vUv+wobble*uFullPixel*2.6*mask),mask*.78);}
  }
  if(uRainLens>.002){
    // Original two-scale, moving screen glass drops: local convex refraction
    // and a restrained edge highlight; HDR scene beneath is actually sampled.
    vec2 g=vUv*vec2(uAspect,1.)*18.;
    vec2 id=floor(g);vec2 droplet=vec2(0.);float mask=0.;
    for(int i=0;i<2;i++)for(int j=0;j<2;j++){
      vec2 cell=id+vec2(float(i),float(j))-1.;float h=hash(cell+17.);float life=fract(uTime*.08+h*7.);vec2 center=cell+vec2(.18+.64*hash(cell+9.),.15+.66*hash(cell+5.))-vec2(0.,life*.33);
      vec2 d=(g-center)*vec2(1.,.74);float r=.11+.12*hash(cell+31.),dist=length(d);
      float inside=(1.-smoothstep(r*.80,r,dist))*smoothstep(.03,.15,life)*(1.-smoothstep(.80,.99,life))*step(.53,h);
      if(inside>mask){mask=inside;droplet=d/max(r,.001);}
    }
    if(mask>.001){vec2 offset=droplet*vec2(.009/uAspect,.009)*(1.-length(droplet)*.5);vec3 behind=sceneAt(vUv+offset);c=mix(c,behind,mask*uRainLens*.82);c+=vec3(.10,.12,.14)*mask*smoothstep(.30,.9,-droplet.y)*uRainLens;}
  }
  c=applyContactAO(vUv,c);
  c=applySSR(vUv,c);
  c=applyValleyMist(vUv,c);
  c+=uBloomStrength*texture2D(uBloom,vUv).rgb;
  // Sun veiling glare is soft and local; source luminance must be HDR at the
  // projected sun location, so a mountain/opaque fuselage hides it naturally.
  if(uSunVisible>.5){
    vec2 d=(vUv-uSunUV)*vec2(uAspect,1.);
    float dist=length(d);
    if(dist<.44){
      vec3 sun=texture2D(uBloom,uSunUV).rgb;
      float mask=smoothstep(.1,1.1,lum(sun));
      c+=min(sun,vec3(1.6))*.055*mask*exp(-dist*10.)*(1.-smoothstep(.3,.44,dist));
    }
  }
  if(uUltra>.5 && uSunVisible>.5){
    vec3 src=texture2D(uBloom,uSunUV).rgb;
    float valid=smoothstep(.15,1.55,lum(src));
    vec2 d=(vUv-uSunUV)*vec2(uAspect,1.);
    // Source-gated anamorphic streaks and internal lens ghost reflections.
    c+=min(src,vec3(2.))*.045*valid*exp(-abs(d.y)*240.)*exp(-abs(d.x)*5.);
    for(int k=1;k<=4;k++){
      float f=float(k);
      vec2 center=.5-(uSunUV-.5)*(.22+f*.27);
      float rr=length((vUv-center)*vec2(uAspect,1.));
      float r=.018+.014*f;
      float ring=exp(-pow((rr-r)/max(.005,r*.11),2.));
      c+=vec3(.013,.020,.012)*valid*ring*(1.-f*.095);
    }
  }
  // Small scene-linear compensation; keep the existing filmic curve intact.
  float l=lum(c);
  c=mix(vec3(l),c,1.045);
  c*=mix(uGradeShadow,uGradeLight,smoothstep(.07,.9,l));
  gl_FragColor=vec4(max(c,0.),1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  // Explicit colour LUT samples the display-referred look; default filmic
  // remains neutral rather than double-tonemapping.
  if(uUltra>.5&&uLut>.5)gl_FragColor.rgb=mix(gl_FragColor.rgb,lutLookup(gl_FragColor.rgb),.38);
  if(uUltra>.5&&uPhoto>.5){
    float grain=hash(gl_FragCoord.xy+vec2(floor(uTime*.5),0.))-.5;
    gl_FragColor.rgb+=grain*.012;
    vec2 edge=(vUv-.5)*vec2(uAspect,1.);
    gl_FragColor.rgb*=1.-.095*smoothstep(.28,.65,length(edge));
  }
  // Static sub-LSB interleaved gradient dither; no animated grain/shimmer.
  gl_FragColor.rgb=clamp(gl_FragColor.rgb+(hash(gl_FragCoord.xy)-.5)/255.,0.,1.);
}
`;
function target(depth, samples=0){
  const t=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,format:T.RGBAFormat,depthBuffer:depth,stencilBuffer:false,minFilter:T.LinearFilter,magFilter:T.LinearFilter,generateMipmaps:false,samples});
  t.texture.colorSpace=T.LinearSRGBColorSpace;
  return t;
}
function shader(fragment,uniforms,tonemapped=false){
  return new T.ShaderMaterial({vertexShader:VERT,fragmentShader:fragment,uniforms,depthTest:false,depthWrite:false,toneMapped:tonemapped,side:T.DoubleSide});
}
const getFlags=()=>{
  const q=new URLSearchParams(globalThis.location?.search||'');
  return {off:q.get('finishing')==='off',force:q.get('finishing')==='force'||q.get('ultra')==='1',ultra:q.get('ultra')==='1',oil:q.get('oil')==='1'};
};
export function installFinishing(renderer,{scene,getState,advanced=null}){
  const baseRender=renderer.render.bind(renderer),gl=renderer.getContext(),flags=getFlags(),ssr=createSceneSSR(renderer,scene),smaa=createSMAAAlternative(renderer),contactAO=createContactAO(renderer),visibilityHints=createVisibilityHints(renderer,scene);
  const screenQuery=new URLSearchParams(globalThis.location?.search||'');
  const skinPost=createCastSkinPost(renderer),skinFlag=new URLSearchParams(location.search).get('skinScatter');
  const mist=scene.userData.valleyMist||null,fogPost=mist?createValleyMistPost(renderer,mist):null;
  const fogUniforms=fogPost?.uniforms||{uValleyMist:{value:null},uValleyDepth:{value:null},uValleyPixel:{value:new T.Vector2(1,1)},uValleyActive:{value:0},uValleyNearFar:{value:new T.Vector2(.1,65000)}};
  const size=new T.Vector2(),pixel=new T.Vector2(),bpixel=new T.Vector2(),sunUV=new T.Vector2(),sunWorld=new T.Vector3(),cameraDir=new T.Vector3();
  const shade=new T.Vector3(.989,1.001,1.012),light=new T.Vector3(1.012,1.003,.988);
  const coarse=globalThis.matchMedia?.('(pointer: coarse)').matches||navigator.maxTouchPoints>1;
  const smallMobile=coarse&&Math.min(innerWidth,innerHeight)<740;
  const memoryLow=Number.isFinite(navigator.deviceMemory)&&navigator.deviceMemory<=4;
  const hdr=!!gl.getExtension('EXT_color_buffer_float');
  let maxSamples=0;
  if(hdr)try{const x=gl.getInternalformatParameter(gl.RENDERBUFFER,gl.RGBA16F,gl.SAMPLES);for(const n of x||[])maxSamples=Math.max(n,maxSamples)}catch{}
  const lutData=new Uint8Array(16*256*4);
  for(let b=0;b<16;b++)for(let g=0;g<16;g++)for(let r=0;r<16;r++){
    const ix=(g*256+b*16+r)*4,v=[r/15,g/15,b/15],l=.2126*v[0]+.7152*v[1]+.0722*v[2],k=1+(.5-Math.abs(l-.5))*.052;
    for(let j=0;j<3;j++){const contrast=(v[j]-.5)*k+.5,t=j===0?.016*(l-.45):j===2?-.018*(l-.45):0;lutData[ix+j]=Math.round(255*Math.max(0,Math.min(1,contrast+t)));}
    lutData[ix+3]=255;
  }
  const lut=new T.DataTexture(lutData,256,16,T.RGBAFormat,T.UnsignedByteType);lut.minFilter=lut.magFilter=T.LinearFilter;lut.needsUpdate=true;
  const previousVP=new T.Matrix4(),invVP=new T.Matrix4(),currentVP=new T.Matrix4(),lastDir=new T.Vector3(),motionUV=new T.Vector2(),reproject=new T.Vector3();
  let lastTime=0,havePose=false,historyValid=false,jitterIndex=0,historyRead=0;const oldPos=new T.Vector3();
  let resources=null,disabled=flags.off||!hdr,enabled=false,lastReason=flags.off?'query-off':!hdr?'no-hdr-support':'idle';
  let stats={active:false,reason:lastReason,pixels:0,samples:0,passes:0,drawOverhead:0,sceneDraws:0,sceneTriangles:0};
  function cleanup(){
    if(!resources)return;
    for(const obj of [resources.sceneRT,resources.brightRT,resources.blurRT,resources.geometry,resources.extract,resources.blur,resources.final,resources.temporal,...(resources.history||[])])obj?.dispose();historyValid=false;
    resources=null;
  }
  function create(w,h,samples,ultra,skinWanted,taa,wantSSR){
    cleanup();
    const sceneRT=target(true,samples),brightRT=target(false),blurRT=target(false),postScene=new T.Scene(),postCam=new T.Camera(),geometry=new T.PlaneGeometry(2,2),quad=new T.Mesh(geometry);
    sceneRT.depthTexture=new T.DepthTexture(w,h,T.UnsignedIntType);sceneRT.depthTexture.minFilter=sceneRT.depthTexture.magFilter=T.NearestFilter;
    quad.frustumCulled=false;postScene.add(quad);
    const history=taa?[target(false),target(false)]:[];
    const temporal=taa?shader(TEMPORAL,{uCurrent:{value:sceneRT.texture},uDepth:{value:sceneRT.depthTexture},uPrevious:{value:history[0].texture},uInverseVP:{value:invVP},uPreviousVP:{value:previousVP},uPixel:{value:pixel},uNear:{value:.1},uFar:{value:40000},uValid:{value:0}}):null;
    const extract=shader(EXTRACT,{uInput:{value:sceneRT.texture},uFullPixel:{value:pixel}});
    const blur=shader(BLUR,{uBright:{value:brightRT.texture},uBloomPixel:{value:bpixel}});
    const final=shader(FINISH,{uScene:{value:sceneRT.texture},uBloom:{value:blurRT.texture},uFullPixel:{value:pixel},uSunUV:{value:sunUV},uGradeShadow:{value:shade},uGradeLight:{value:light},uBloomStrength:{value:.12},uSharpen:{value:.03},uAA:{value:0},uSunVisible:{value:0},uAspect:{value:1},uDepth:{value:sceneRT.depthTexture||sceneRT.texture},uGradeLUT:{value:lut},uHistory:{value:sceneRT.texture},uHistoryDepth:{value:sceneRT.texture},uNear:{value:.1},uFar:{value:40000},uUltra:{value:ultra?1:0},uPhoto:{value:0},uMotion:{value:0},uFocus:{value:100},uMotionUV:{value:motionUV},uRainLens:{value:0},uHeatStrength:{value:0},uJetNearA:{value:new T.Vector2()},uJetFarA:{value:new T.Vector2()},uJetNearB:{value:new T.Vector2()},uJetFarB:{value:new T.Vector2()},uJetDepthA:{value:0},uJetDepthB:{value:0},uInvVP:{value:invVP},uPrevVP:{value:previousVP},uHistoryValid:{value:0},uTime:{value:0},uOil:{value:0},uLut:{value:1},uOutputP3:{value:0},...fogUniforms,...ssr.uniforms,...contactAO.uniforms},true);
    resources={sceneRT,brightRT,blurRT,postScene,postCam,quad,geometry,extract,blur,final,w,h,samples,ultra,taa,history,temporal,skinWanted,wantSSR};
    const bw=Math.max(1,Math.ceil(w*.25)),bh=Math.max(1,Math.ceil(h*.25));
    sceneRT.setSize(w,h);for(const t of history)t.setSize(w,h);historyRead=0;historyValid=false;brightRT.setSize(bw,bh);blurRT.setSize(bw,bh);pixel.set(1/w,1/h);bpixel.set(1/bw,1/bh);
    const old=renderer.getRenderTarget();
    try{
      renderer.setRenderTarget(sceneRT);if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('HDR framebuffer incomplete');
      renderer.setRenderTarget(brightRT);if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Bloom framebuffer incomplete');
      renderer.setRenderTarget(blurRT);if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Blur framebuffer incomplete');for(const t of history){renderer.setRenderTarget(t);if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Temporal framebuffer incomplete');}
    }finally{renderer.setRenderTarget(old)}
  }
  function stateReason(s,tier){
    if(disabled)return lastReason;
    if(!['medium','high'].includes(tier))return 'low post-quality';
    if(s.software&&!flags.force&&!s.ultra)return 'software';
    if((smallMobile||memoryLow)&&tier==='high'&&!flags.force&&!s.ultra)return 'mobile-budget';
    renderer.getDrawingBufferSize(size);
    if(size.x*size.y>(tier==='high'&&(s.ultra||flags.ultra)?4600000:2500000)||size.x<32||size.y<32)return 'pixel-budget';
    return '';
  }
  const forwardCull=createForwardTerrainCull(scene.userData.visibilityTerrain);
  const wholeBoxCull=createWholeTerrainBoxCull(scene.userData.visibilityTerrain),wholeBoxEnabled=screenQuery.get('wholeSectorBox')==='on';
  // Stable original sector buffers remain authoritative on all devices.
  // Index-buffer swapping is experimental and must be explicitly enabled.
  const forwardCullEnabled=new URLSearchParams(location.search).get('forwardCull')==='on';
  function direct(sc,cam,reason,s){
    enabled=false;lastReason=reason;stats.active=false;stats.reason=reason;stats.passes=stats.drawOverhead=stats.samples=stats.pixels=0;
    // Release GPU attachments upon leaving the high-quality effect path.
    if(resources)cleanup();ssr.disable('direct/low path');contactAO.disable(reason);smaa.disable();visibilityHints.disable();skinPost.disable(reason);stats.skinScatter=skinPost.info();advanced?.disable();fogPost?.disable();mist?.setPostActive(false);havePose=false;stats.ultra=false;stats.depth=false;stats.effects=[];
    // Direct Low only; offscreen calls bypass this wrapper. Reflections/GI and
    // all shadow casters retain original visibility. No view-quality change.
    const lowMain=s.detail==='low'&&s.mode==='cockpit'&&!s.photo;
    wholeBoxCull.run(cam,()=>forwardCull.run(cam,()=>baseRender(sc,cam),forwardCullEnabled&&lowMain),wholeBoxEnabled&&lowMain&&!forwardCullEnabled);
    stats.wholeBoxCull=wholeBoxCull.info();
    stats.forwardCull=forwardCull.info();
    stats.sceneDraws=renderer.info.render.calls;stats.sceneTriangles=renderer.info.render.triangles;
  }
  renderer.render=function(sc,cam){
    // No interference with PMREM/environment, shadow maps, custom offscreen renders.
    if(sc!==scene||renderer.getRenderTarget()!==null||renderer.xr.isPresenting)return baseRender(sc,cam);
    let s=getState(),tier=['low','medium','high'].includes(s.postQuality)?s.postQuality:s.detail,ultra=(!!s.ultra||flags.ultra)&&tier==='high',reason=stateReason(s,tier),aaMode=screenQuery.get('aa')||s.antiAlias||'auto',wantSMAA=aaMode==='smaa'||(aaMode==='auto'&&tier==='high'&&!ultra),wantAO=(screenQuery.get('ao')||s.aoMode||'auto')!=='off',useTAA=ultra&&!wantSMAA&&aaMode!=='fxaa',ssrMode=screenQuery.get('ssr')||s.ssrMode||'auto',wantSSR=ssrMode!=='off'&&(ssrMode==='on'||ultra);
    stats.postQuality=tier;if(reason)return direct(sc,cam,reason,s);
    const skinWanted=s.mode==='briefing'&&!!scene.userData.castSkin?.visible&&skinFlag!=='off'&&(ultra||skinFlag==='on');
    const w=Math.floor(size.x),h=Math.floor(size.y),P=w*h,samples=0; // sampled scene depth; SMAA/FXAA/TAA handle aliasing without multisampled depth resolves
    let info=renderer.info,oldAutoReset=info.autoReset,oldTarget=renderer.getRenderTarget();
    try{
      if(!resources||resources.w!==w||resources.h!==h||resources.samples!==samples||resources.ultra!==ultra||resources.skinWanted!==skinWanted||resources.taa!==useTAA||resources.wantSSR!==wantSSR)create(w,h,samples,ultra,skinWanted,useTAA,wantSSR);
      const r=resources,uniforms=r.final.uniforms;
      // Count all scene/post draws; Three normally resets per render().
      info.autoReset=false;info.reset();
      renderer.setRenderTarget(r.sceneRT);
      let historyOK=false;const originalProjection=cam.projectionMatrix.clone();
      if(useTAA){
        // Eight deterministic sub-pixel Halton offsets. Restore camera matrices
        // immediately so raycasts, controls and reflection cameras stay unjittered.
        const seq=[[-.25,-.1667],[.25,.1667],[-.375,.3889],[.125,-.3889],[-.125,.0556],[.375,.2778],[-.4375,-.2778],[.0625,-.0556]];
        const j=seq[jitterIndex++&7],mat=cam.projectionMatrix.elements;
        mat[8]+=2*j[0]/w;mat[9]+=2*j[1]/h;cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
        currentVP.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse);invVP.copy(currentVP).invert();
        const now=performance.now()*.001;historyOK=historyValid&&now-lastTime<.35&&oldPos.distanceTo(cam.position)<180;
      }
      const march=!!(fogPost&&mist.wantPost()&&r.sceneRT.depthTexture);
      const originalMistVisible=mist?.mesh.visible;
      if(march)mist.mesh.visible=false;
      let colorSource=r.sceneRT.texture;const rp=s.renderPath||'forward';try{if(advanced)advanced.render(sc,cam,r.sceneRT,baseRender,{deferred:rp==='deferred'||rp==='both',oit:rp==='oit'||rp==='both'});else baseRender(sc,cam);stats.sceneDraws=info.render.calls;stats.sceneTriangles=info.render.triangles;renderer.setRenderTarget(r.sceneRT);if(ultra)visibilityHints.update(cam,baseRender,{enabled:true,fogDensity:scene.fog?.density||0});else visibilityHints.disable();if(skinWanted)colorSource=skinPost.render(r.sceneRT,cam,w,h,scene.userData.castSkin,baseRender)||colorSource;else skinPost.disable('not close briefing ultra');stats.skinScatter=skinPost.info();if(wantSSR)ssr.render(colorSource,r.sceneRT.depthTexture,cam,w,h,baseRender,{planarActive:!!scene.userData.ssrReceivers?.planarActive?.()});else ssr.disable('not selected');if(wantAO)contactAO.render(r.sceneRT.depthTexture,cam,w,h,baseRender,tier==='high');else contactAO.disable('user off');}finally{if(march)mist.mesh.visible=originalMistVisible;if(useTAA){cam.projectionMatrix.copy(originalProjection);cam.projectionMatrixInverse.copy(originalProjection).invert();}}
      if(march){const ok=fogPost.render(r.sceneRT.depthTexture,cam,w,h,baseRender);mist.setPostActive(ok);}
      else{fogPost?.disable();mist?.setPostActive(false);}
      if(useTAA){
        const tu=r.temporal.uniforms;tu.uCurrent.value=colorSource;tu.uPrevious.value=r.history[historyRead].texture;tu.uValid.value=historyOK?1:0;tu.uNear.value=cam.near;tu.uFar.value=cam.far;
        r.quad.material=r.temporal;historyRead=1-historyRead;renderer.setRenderTarget(r.history[historyRead]);baseRender(r.postScene,r.postCam);
        r.extract.uniforms.uInput.value=r.history[historyRead].texture;uniforms.uScene.value=r.history[historyRead].texture;previousVP.copy(currentVP);historyValid=true;oldPos.copy(cam.position);
      }else{const resolved=wantSMAA?smaa.render({texture:colorSource},w,h):null;r.extract.uniforms.uInput.value=resolved||colorSource;uniforms.uScene.value=resolved||colorSource;}
      if(!wantSMAA)smaa.disable();
      r.quad.material=r.extract;renderer.setRenderTarget(r.brightRT);baseRender(r.postScene,r.postCam);
      r.quad.material=r.blur;renderer.setRenderTarget(r.blurRT);baseRender(r.postScene,r.postCam);
      uniforms.uAA.value=samples===0&&(!useTAA||!historyOK)&&!smaa.info().active?1:0;
      uniforms.uUltra.value=ultra?1:0;uniforms.uNear.value=cam.near;uniforms.uFar.value=cam.far;
      const photo=!!s.photo||s.mode==='cinema';uniforms.uPhoto.value=photo?1:0;
      uniforms.uRainLens.value=ultra&&(s.mode==='cockpit'||photo)?Math.min(.75,Number(s.rain)||0):0.;
      const jet=ultra&&s.jet&&s.mode!=='cockpit'?s.jet:null,hot=jet?Math.min(1,Math.max(0,Number(s.power)||0)*1.4):0.;uniforms.uHeatStrength.value=hot;
      if(jet&&hot>.001){
       jet.updateMatrixWorld(true);for(let j=0;j<2;j++){const suffix=j?'B':'A',x=j?1.18:-1.18,anchor=jet.userData.assetAnchors?.exhaust?.[j]||[x,.51,2.8],from=new T.Vector3(...anchor).applyMatrix4(jet.matrixWorld),end=new T.Vector3(anchor[0],anchor[1],anchor[2]+17.2).applyMatrix4(jet.matrixWorld);uniforms['uJetDepth'+suffix].value=-from.clone().applyMatrix4(cam.matrixWorldInverse).z;from.project(cam);end.project(cam);uniforms['uJetNear'+suffix].value.set(from.x*.5+.5,from.y*.5+.5);uniforms['uJetFar'+suffix].value.set(end.x*.5+.5,end.y*.5+.5);if(from.z>1||from.z<-1)uniforms.uHeatStrength.value=0.;}
      }uniforms.uOil.value=photo&&(flags.oil||s.photoLook==='oil')?1:0;
      uniforms.uFocus.value=Number(s.focusDistance)|| (s.mode==='cockpit'?140.:s.mode==='cinema'?20.:26.);
      if(!useTAA){currentVP.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse);invVP.copy(currentVP).invert();}
      const now=performance.now()*.001;uniforms.uTime.value=now;cam.getWorldDirection(cameraDir);
      if(havePose&&now-lastTime<.35){reproject.copy(lastDir).multiplyScalar(1000).add(cam.position).project(cam);motionUV.set(reproject.x*.5,reproject.y*.5);if(!Number.isFinite(motionUV.x)||!Number.isFinite(motionUV.y)||motionUV.length()>1.)motionUV.set(0,0);}
      else motionUV.set(0,0);
      uniforms.uMotion.value=Math.min(.06,motionUV.length());lastDir.copy(cameraDir);lastTime=now;havePose=true;if(!useTAA)previousVP.copy(currentVP);
      // A still or slow camera can accept restrained detail; at high motion
      // soften the enhancement so grass and horizon don't sparkle.
      const isNight=s.light==='night',isDusk=s.light==='dusk',golden=s.light==='golden';
      uniforms.uSharpen.value=(.075-.055*Math.min(1,Math.max(0,Number(s.speed)||0)/90))*(isNight?.60:1.);
      // Night remains night: no shadow lift, no fake sun haze, neutral lamp
      // highlights with modest cool attenuation in shadows.
      if(isNight){shade.set(.966,.985,1.);light.set(1.002,1.,1.002)}
      else{shade.set(.989,1.001,1.012);light.set(golden?1.013:1.006,1.002,golden?.986:.995)}
      uniforms.uBloomStrength.value=.25;
      uniforms.uAspect.value=w/h;
      let visible=false;
      if(!isNight&&s.sun&&Number.isFinite(s.sun.x)){
        cam.getWorldDirection(cameraDir);
        if(cameraDir.dot(s.sun)>0.){
          sunWorld.copy(s.sun).multiplyScalar(15000).add(cam.position).project(cam);
          sunUV.set(.5+.5*sunWorld.x,.5+.5*sunWorld.y);
          visible=sunWorld.z>=-1&&sunWorld.z<=1&&sunUV.x>0.&&sunUV.x<1.&&sunUV.y>0.&&sunUV.y<1.;
        }
      }
      uniforms.uSunVisible.value=visible?1:0;
      r.quad.material=r.final;renderer.setRenderTarget(oldTarget);baseRender(r.postScene,r.postCam);
      enabled=true;lastReason='active';stats.active=true;stats.reason='active';stats.ultra=ultra;stats.depth=!!r.sceneRT.depthTexture;stats.history=useTAA&&historyOK;stats.effects=ultra?['temporal anti-aliasing with depth rejection','depth-aware contact occlusion','screen-space local bounce','HDR lens ghosts/streaks','camera-motion blur','depth-aware disk bokeh','3D film LUT','photo grain/vignette','optional oil look','weather-dependent glass droplets','depth-gated jet heat refraction']:['HDR bloom','directional edge antialiasing','sun glare','sharpening','dither'];if(contactAO.info().active)stats.effects.push('half-resolution depth-aware hemisphere AO');if(stats.skinScatter?.active)stats.effects.push('depth-masked RGB skin diffusion');stats.pixels=P;stats.samples=samples;if(!useTAA)stats.effects=stats.effects.filter(e=>e!=='temporal anti-aliasing with depth rejection');if(smaa.info().active)stats.effects.push('official SMAA 1x Medium');if(ssr.info().active)stats.effects.push('depth-traced screen-space specular reflection');if(visibilityHints.info().active)stats.effects.push('conservative asynchronous depth-occlusion visibility hints');stats.passes=(useTAA?4:3)+contactAO.info().passes+smaa.info().passes+(ssr.info().active?2:0)+(march?1:0)+(stats.skinScatter?.passes||0);stats.fogMarch=march;stats.drawOverhead=info.render.calls-stats.sceneDraws;
    }catch(e){
      // A render target can become unusable after GPU loss or resize; preserve
      // control and restore the directly-rendered scene instead of a black frame.
      disabled=true;lastReason='HDR-fallback';renderer.setRenderTarget(oldTarget);info.autoReset=oldAutoReset;
      console.warn('Flyhy finishing disabled:',e.message);
      return direct(sc,cam,lastReason);
    }finally{renderer.setRenderTarget(oldTarget);info.autoReset=oldAutoReset}
  };
  return {info:()=>({...stats,hdr,maxSamples,forced:flags.force,contactAO:contactAO.info(),bloom:{threshold:.85,strength:.25},smaa:smaa.info(),ssr:ssr.info(),visibilityHints:visibilityHints.info(),advanced:advanced?.info()||null}),debugSSR:()=>ssr.debug(),dispose(){cleanup();ssr.dispose();contactAO.dispose();smaa.dispose();visibilityHints.dispose();skinPost.dispose();advanced?.dispose();fogPost?.dispose();mist?.setPostActive(false);lut.dispose();renderer.render=baseRender;enabled=false;},get active(){return enabled}};
}
