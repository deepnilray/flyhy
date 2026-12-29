// Original procedural microrelief atlas. Simple parallax at High, bounded
// parallax-occlusion ray steps at Ultra. Shading only: measured geometry,
// collision, shore and runway slab are never displaced.
import * as T from './vendor/three.module.min.js';
const clamp=x=>Math.max(0,Math.min(1,x));
function makeMicro(){
 const N=128,data=new Uint8Array(N*N*4),hash=(x,z)=>{let n=Math.imul((x+N)%N+13,1597334677)^Math.imul((z+N)%N+39,3812015801);n=Math.imul(n^(n>>>16),0x45d9f3b);return((n^(n>>>16))>>>0)/4294967295};
 for(let z=0;z<N;z++)for(let x=0;x<N;x++){
  // Seamless multi-scale clustered aggregate and soil fissures; 2.2m repetition
  // decorrelated from the existing world-metre macro atlas by independent rotations.
  let gx=x/8,gz=z/8,ix=Math.floor(gx),iz=Math.floor(gz),a=gx-ix,b=gz-iz,nearest=1,second=1;
  for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){let px=i+hash((ix+i+16)%16*8,(iz+j+16)%16*8),pz=j+hash((ix+i+16)%16*8+3,(iz+j+16)%16*8+5),d=Math.hypot(px-a,pz-b);if(d<nearest){second=nearest;nearest=d}else second=Math.min(second,d);}
  let pebble=clamp((.54-nearest)/.42),edge=clamp((second-nearest)*2.9),grain=hash(x,z),h=clamp(.16+.60*Math.pow(pebble,.65)*edge+.14*grain),albedo=clamp(.43+.32*pebble+.16*grain-.12*(1-edge));
  const k=(z*N+x)*4;data[k]=Math.round(255*h);data[k+1]=Math.round(255*albedo);data[k+2]=Math.round(255*edge);data[k+3]=255;
 }
 const tex=new T.DataTexture(data,N,N,T.RGBAFormat);tex.colorSpace=T.NoColorSpace;tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;tex.generateMipmaps=true;tex.anisotropy=4;tex.needsUpdate=true;return tex;
}
export function installTerrainParallax(mat){
 const old=mat.onBeforeCompile,oldKey=mat.customProgramCacheKey?.bind(mat),tex=makeMicro(),quality={value:1};
 mat.onBeforeCompile=shader=>{old?.(shader);Object.assign(shader.uniforms,{uGroundMicro:{value:tex},uGroundMicroQuality:quality});
  const declare='uniform float uSatelliteReady;';if(!shader.fragmentShader.includes(declare))throw Error('Terrain microrelief hook absent');
  shader.fragmentShader=shader.fragmentShader.replace(declare,declare+'\nuniform sampler2D uGroundMicro;uniform float uGroundMicroQuality;');
  const hook='diffuseColor.rgb=layer;';
  shader.fragmentShader=shader.fragmentShader.replace(hook,`
 // Original near-ground microrelief: physically bounded UV displacement only.
 float microFade=(1.-smoothstep(7.,uGroundMicroQuality>1.5?52.:30.,dist))*(1.-smoothstep(.12,.43,slope))*(1.-field)*smoothstep(.25,2.,h)*(1.-smoothstep(.035,.15,pixelFoot))*max(smoothstep(.07,.38,rock),smoothstep(.34,.85,gravel)); // no pebble relief on green meadow.
 vec2 mu=mat2(.83,.56,-.56,.83)*xy/2.2,mdx=dFdx(mu),mdy=dFdy(mu);
 if(uGroundMicroQuality>.5&&microFade>.003){
  vec3 vv=normalize(cameraPosition-rockWorld);vec2 offset=(mat2(.83,.56,-.56,.83)*vv.xz)/max(.18,abs(vv.y))*.013*microFade;
  offset=clamp(offset,vec2(-.055),vec2(.055));float height0=textureGrad(uGroundMicro,mu,mdx,mdy).r;
  if(uGroundMicroQuality>1.5){
   // Parallax occlusion: intersect the sampled relief height field in 12
   // depth layers, then interpolate the crossing to avoid staircase edges.
   float t=0.,prevDepth=1.-height0,prevT=0.;vec2 hit=mu;
   for(int si=1;si<=12;si++){t=float(si)/12.;vec2 trial=mu-offset*t;float surfaceDepth=1.-textureGrad(uGroundMicro,trial,mdx,mdy).r;
    if(t>=surfaceDepth){float before=prevDepth-prevT,after=t-surfaceDepth;float mixStep=before/max(.0001,before+after);hit=mu-offset*mix(prevT,t,clamp(mixStep,0.,1.));break;}
    hit=trial;prevDepth=surfaceDepth;prevT=t;
   }
   mu=hit;
  }else mu-=offset*(1.-height0);
  vec3 grit=textureGrad(uGroundMicro,mu,mdx,mdy).rgb;
  layer*=mix(1.,.78+.37*grit.g+.15*grit.b,microFade*mix(.24,.63,smoothstep(.02,.25,rock)));
  detailRelief+=(grit.r-.42)*.024*microFade;
 }
 `+hook);
 };
 mat.customProgramCacheKey=()=> (oldKey?oldKey():'terrain')+'|microparallax-v17-filtered';mat.needsUpdate=true;
 return{update(mode){quality.value=mode==='ultra'?2:mode==='high'?1:0},info:()=>({mode:quality.value===2?'12-step parallax occlusion':quality.value===1?'simple parallax':'off',atlas:128,geometryDisplacement:false}),dispose(){tex.dispose();mat.onBeforeCompile=old;mat.customProgramCacheKey=oldKey;mat.needsUpdate=true}};
}
