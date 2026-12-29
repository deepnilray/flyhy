// Low/Medium cloud volume integration at half each screen dimension.
// The existing world-space cloud proxy and depth test remain authoritative.
import * as T from './vendor/three.module.min.js';
export function makeQuarterCloudPass(renderer,atmo,rawRender){
 const gl=renderer.getContext(),supported=!!gl.getExtension('EXT_color_buffer_float'),optOut=new URLSearchParams(location.search).get('cloudQuarter')==='off';
 const screen=new T.Vector2(),savedColor=new T.Color(),viewport=new T.Vector4(),scissor=new T.Vector4();
 const layers=[];let disabled=false,active=false,stats={enabled:false,supported,calls:0,triangles:0,bytes:0,reason:'not rendered'};
 const originals=[atmo.simple,atmo.simple2];
 for(const mesh of originals){
  const original=mesh.material,src=original.fragmentShader;
  // Preserve physical extinction, light and terrain terms; increase only
  // primary integration to 12 at one quarter of the output pixels.
  let fragment=src.replace('float len=(t1-t0)/4.,','float len=(t1-t0)/12.,').replace('for(int i=0;i<4;i++)','for(int i=0;i<12;i++)')
   .replace('gl_FragColor=vec4(col,min(uCloudLayer>.5?.86:.98,opacity*fade));','float alpha=min(uCloudLayer>.5?.86:.98,opacity*fade);gl_FragColor=vec4(col*alpha,alpha);')
   .replace('#include <tonemapping_fragment>','').replace('#include <colorspace_fragment>','');
  if(!fragment.includes('vec4(col*alpha,alpha)')||!fragment.includes('i<12')){disabled=true;continue;}
  const integration=new T.ShaderMaterial({uniforms:original.uniforms,vertexShader:original.vertexShader,fragmentShader:fragment,side:T.DoubleSide,depthTest:false,depthWrite:false,transparent:false,blending:T.NoBlending,toneMapped:false});
  const proxy=new T.Mesh(mesh.geometry,integration);proxy.frustumCulled=false;const scene=new T.Scene();scene.add(proxy);
  const targetUniform={value:null},screenUniform={value:screen};
  const composite=new T.ShaderMaterial({uniforms:{uQuarter:targetUniform,uScreen:screenUniform},vertexShader:original.vertexShader,fragmentShader:`
    uniform sampler2D uQuarter;uniform vec2 uScreen;
    void main(){vec4 c=texture2D(uQuarter,gl_FragCoord.xy/uScreen);if(c.a<.004)discard;gl_FragColor=vec4(c.rgb/max(.001,c.a),c.a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    }`,side:original.side,depthTest:original.depthTest,depthWrite:false,transparent:true});
  layers.push({mesh,original,proxy,scene,integration,composite,targetUniform,target:null});
 }
 function restore(){for(const l of layers)l.mesh.material=l.original;active=false;}
 function prepare(camera,detail,settings={}){
  restore();const allowed=supported&&!disabled&&layers.length===2&&(detail==='low'||detail==='medium')&&settings.atmosphere!=='off'&&(settings.postQuality??'low')==='low'&&(settings.renderPath??'forward')==='forward'&&(settings.ssrMode??'off')==='off'&&(settings.waterModel??'classic')==='classic'&&!renderer.getRenderTarget()&&!optOut;
  if(!allowed){for(const l of layers){l.target?.dispose();l.target=null;l.targetUniform.value=null;}stats={enabled:false,supported,calls:0,triangles:0,bytes:0,reason:disabled?'fallback':'quality or render path'};return false;}
  if(!layers.some(l=>l.mesh.visible)){stats={enabled:false,supported,calls:0,triangles:0,bytes:layers.reduce((n,l)=>n+(l.target?l.target.width*l.target.height*8:0),0),reason:'outside cloud view'};return false;}
  renderer.getDrawingBufferSize(screen);const w=Math.max(1,Math.ceil(screen.x*.5)),h=Math.max(1,Math.ceil(screen.y*.5));
  const oldTarget=renderer.getRenderTarget(),oldAuto=renderer.autoClear,oldXR=renderer.xr.enabled,oldAlpha=renderer.getClearAlpha(),oldScissor=renderer.getScissorTest();
  renderer.getClearColor(savedColor);renderer.getViewport(viewport);renderer.getScissor(scissor);
  let calls=0,triangles=0,visible=0;
  try{
   renderer.xr.enabled=false;renderer.autoClear=false;renderer.setScissorTest(false);renderer.setClearColor(0,0);
   for(const l of layers){if(!l.mesh.visible)continue;
    if(!l.target){l.target=new T.WebGLRenderTarget(w,h,{format:T.RGBAFormat,type:T.HalfFloatType,depthBuffer:false,stencilBuffer:false,minFilter:T.LinearFilter,magFilter:T.LinearFilter,generateMipmaps:false});l.target.texture.colorSpace=T.NoColorSpace;}
    else if(l.target.width!==w||l.target.height!==h)l.target.setSize(w,h);
    l.targetUniform.value=l.target.texture;
    l.proxy.geometry=l.mesh.geometry;l.proxy.position.copy(l.mesh.position);l.proxy.quaternion.copy(l.mesh.quaternion);l.proxy.scale.copy(l.mesh.scale);
    renderer.setRenderTarget(l.target);
    if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('cloud render target incomplete');
    renderer.clear(true,false,false);rawRender(l.scene,camera);
    calls+=renderer.info.render.calls;triangles+=renderer.info.render.triangles;l.mesh.material=l.composite;visible++;
   }
   active=visible>0;
   stats={enabled:active,supported,calls,triangles,bytes:layers.reduce((n,l)=>n+(l.target?l.target.width*l.target.height*8:0),0),resolution:[w,h],samples:12,reason:'forward quarter-area integration'};
  }catch(error){disabled=true;restore();for(const l of layers){l.target?.dispose();l.target=null;}stats={enabled:false,supported,calls:0,triangles:0,bytes:0,reason:String(error)};}
  finally{renderer.setRenderTarget(oldTarget);renderer.autoClear=oldAuto;renderer.xr.enabled=oldXR;renderer.setClearColor(savedColor,oldAlpha);renderer.setViewport(viewport);renderer.setScissor(scissor);renderer.setScissorTest(oldScissor);}
  return active;
 }
 return {prepare,restore,info:()=>({...stats}),dispose(){restore();for(const l of layers){l.target?.dispose();l.integration.dispose();l.composite.dispose();}}};
}
