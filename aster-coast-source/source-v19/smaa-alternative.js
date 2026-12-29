// Official Three.js r183 implementation (SMAA v2.8, color-edge/weight/neighborhood
// passes + official area/search textures) as a selectable alternative to Flyhy TAA.
import*as T from './vendor/three.module.min.js';
import{SMAAPass}from './vendor/SMAAPass.js';
export function createSMAAAlternative(renderer){
 let pass=null,output=null,reason='inactive',active=false;
 function ready(){return !!pass?._areaTexture?.image?.complete&&!!pass?._areaTexture?.image?.naturalWidth&&!!pass?._searchTexture?.image?.complete&&!!pass?._searchTexture?.image?.naturalWidth;}
 function render(input,w,h){
  if(!pass){pass=new SMAAPass();output=new T.WebGLRenderTarget(w,h,{type:T.HalfFloatType,depthBuffer:false,minFilter:T.LinearFilter,magFilter:T.LinearFilter});pass.setSize(w,h);}
  if(!ready()){reason='official lookup textures loading';active=false;return null;}
  if(output.width!==w||output.height!==h){output.setSize(w,h);pass.setSize(w,h);}
  const rt=renderer.getRenderTarget();
  try{pass.render(renderer,output,input);active=true;reason='official SMAA 1x Medium (3 stages)';return output.texture;}
  catch(e){active=false;reason=String(e?.message||e);return null;}
  finally{renderer.setRenderTarget(rt);}
 }
 function disable(){if(pass)pass.dispose();if(output)output.dispose();pass=output=null;active=false;reason='inactive';}
 return{render,disable,info:()=>({active,reason,passes:active?3:0,lookupTables:ready()?'official area+search':null}),dispose:disable};
}
