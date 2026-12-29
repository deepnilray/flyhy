// Genuinely rendered sea reflection in ordinary flight and photography. High adapts
// cadence and resolution to measured render intervals; Ultra opts into a heavier
// near-real-time pass. Low/Medium use tiny throttled real mirrors when visible,
// with the mapped-DEM environment fallback under pressure. No recursive pass.
import * as T from './vendor/three.module.min.js';
import {mappedSurface} from './world.js';
const normal=new T.Vector3(0,1,0),bias=new T.Matrix4().set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1);
const flag=()=>new URLSearchParams(typeof location==='undefined'?'':location.search).get('planarReflection');
export function installPlanarSea(renderer,scene,sea,{exclude=[],sampleNearWater}={}){
 const mat=sea.material,inject='vec3 waterBody=',materials=[mat];
 // Reuse one mirror target on the dominant mapped water elevation (marine
 // or a known N50 lake), never render one reflection pass per lake.
 for(const o of exclude)if(o?.name==='Kartverket N50 inland lakes')o.traverse(m=>{if(m.isMesh&&!materials.includes(m.material))materials.push(m.material);});
 const originals=materials.map(m=>m.fragmentShader);for(const original of originals)if(!original.includes(inject))throw Error('Water reflection shader hook absent');
 // Material has custom linear shading; compose mirror sample into its existing
 // sky reflection before Fresnel, atmosphere and tone mapping.
 const fallback=new T.DataTexture(new Uint8Array([0,0,0,255]),1,1,T.RGBAFormat);fallback.needsUpdate=true;
 const uniforms={uSeaMirror:{value:fallback},uSeaMirrorMatrix:{value:new T.Matrix4()},uSeaMirrorWeight:{value:0},uSeaMirrorPlaneY:{value:0}};
 materials.forEach((m,i)=>{Object.assign(m.uniforms,uniforms);
 m.fragmentShader='uniform sampler2D uSeaMirror;uniform mat4 uSeaMirrorMatrix;uniform float uSeaMirrorWeight,uSeaMirrorPlaneY;\n'+originals[i].replace(inject,`
 if(uSeaMirrorWeight>.001&&dist<9400.&&abs(vWorld.y-uSeaMirrorPlaneY)<.18){
   vec4 mv=uSeaMirrorMatrix*vec4(vWorld,1.);
   if(mv.w>0.){
     vec4 wv=uSeaMirrorMatrix*vec4(vWorld+vec3(N.x,0.,N.z)*clamp(dist*.092,6.,155.),1.);
     vec2 uv=wv.w>.05?mix(mv.xy/mv.w,wv.xy/wv.w,.82):mv.xy/mv.w;
     float edge=smoothstep(.015,.11,min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y)));
     float strength=uSeaMirrorWeight*edge*(1.-smoothstep(4800.,9400.,dist));
     if(strength>.001)refl=mix(refl,texture2D(uSeaMirror,clamp(uv,vec2(.001),vec2(.999))).rgb,strength);
   }
 }
 `+inject);
 m.needsUpdate=true;});
 const mirror=new T.PerspectiveCamera(),worldPos=new T.Vector3(),look=new T.Vector3(),up=new T.Vector3(),rot=new T.Matrix4(),p=new T.Plane(),clip=new T.Vector4(),q=new T.Vector4(),size=new T.Vector2(),lastPos=new T.Vector3(Infinity,0,0),lastDir=new T.Vector3(),dir=new T.Vector3();
 let target=null,lastTime=-Infinity,active=false,disabled=false,reason='idle',draws=0,tris=0,frames=0,w=0,h=0,lastError=null,interval=16.7,frameSamples=0,slowUntil=0,submitMs=0,weight=0,profile='low',ageMs=0,renderedThisFrame=false,lastPlane=0,waterKind='sea';
 const forced=flag()==='test',disabledFlag=flag()==='off',coarse=globalThis.matchMedia?.('(pointer: coarse)').matches||(globalThis.navigator?.maxTouchPoints||0)>1;
 const smooth=(a,b,x)=>{const u=Math.max(0,Math.min(1,(x-a)/(b-a)));return u*u*(3-2*u)};
 function chooseWaterPlane(camera,direction){
  const yaw=Math.atan2(direction.x,direction.z),span=Math.min(.65,Math.atan(Math.tan(camera.fov*Math.PI/360)*camera.aspect)/Math.max(.8,camera.zoom)),hits=new Map();
  for(const side of [0,-.64,.64])for(const d of [110,250,480,850,1450,2400,3900]){
   const a=yaw+side*span,x=worldPos.x+Math.sin(a)*d,z=worldPos.z+Math.cos(a)*d,m=mappedSurface(x,z);
   const level=m.kind===2?0:m.kind===3&&Number.isFinite(m.lake)?m.lake+.08:NaN;if(!Number.isFinite(level)||worldPos.y-level<.4)continue;
   const k=level.toFixed(2),entry=hits.get(k)||{plane:level,score:0,count:0};entry.score+=(side===0?1:.61)*Math.exp(-d/2400);entry.count++;hits.set(k,entry);
  }
  let ranked=[...hits.values()].filter(x=>x.plane===0||x.count>=2).sort((a,b)=>b.score-a.score);
  if(ranked.length)return ranked[0].plane;
  return sampleNearWater&&sampleNearWater(camera,direction)?0:null;
 }

 function stop(why,release=false,dt=.016){active=false;reason=why;renderedThisFrame=false;weight=release?0:Math.max(0,weight-dt*3.5);uniforms.uSeaMirrorWeight.value=weight;
  if(release&&target){target.dispose();target=null;uniforms.uSeaMirror.value=fallback;w=h=0}return false}
 function update(camera,{quality='low',software=false,photo=false,time=performance.now(),dt=0}={}){
  const step=dt>0?Math.min(.15,dt):.10;renderedThisFrame=false;
  if(dt>0&&dt<1){const ms=Math.min(150,dt*1000);interval+=.12*(ms-interval);frameSamples++;}
  if(disabled||disabledFlag)return stop(disabled?'error':'disabled',true,step);
  const ultra=quality==='ultra',high=quality==='high'||ultra,medium=quality==='medium',low=!high&&!medium;profile=photo?'photo':ultra?'ultra':high?'high':medium?'medium':'low';
  // All tiers receive a real bounded mirror when water fills the view. On slow
  // hardware shrink the target and cadence first; after severe sustained
  // pressure retain a valid cached reflection, otherwise use the DEM ray fallback.
  const pressure=!photo&&!ultra&&!forced&&(software||frameSamples>10&&interval>(coarse?36:41));
  const softwareAuto=software&&!photo&&!ultra&&!forced;
  const severe=!photo&&!ultra&&!forced&&(frameSamples>16&&interval>70||softwareAuto&&frameSamples>=8&&interval>45);
  if(softwareAuto&&frameSamples<8)return stop('software-warmup',false,step);
  if(!sea.visible)return stop('not-visible',false,step);
  camera.updateMatrixWorld();camera.getWorldPosition(worldPos);camera.getWorldDirection(dir);
  const maxAltitude=photo?1000:ultra?1350:high?900:medium?660:470;
  if(dir.y>.65)return stop('view-away',false,step);
  const planeY=chooseWaterPlane(camera,dir);if(planeY===null)return stop('inland',false,step);
  const agl=worldPos.y-planeY;if(agl<.4||agl>maxAltitude+80)return stop('altitude',false,step);
  const planeChanged=Math.abs(planeY-lastPlane)>.10;waterKind=planeY===0?'sea':'mapped-lake';if(planeChanged){weight=0.;uniforms.uSeaMirrorWeight.value=0.;}
  const targetWeight=((photo||ultra)?.95:high?.89:medium?.82:.73)*(1.-smooth(maxAltitude*.65,maxAltitude+80,agl))*(1.-smooth(.34,.68,dir.y));
  if(targetWeight<.006)return stop('edge',false,step);
  const since=time-lastTime,move=worldPos.distanceTo(lastPos),dot=Math.max(-1,Math.min(1,dir.dot(lastDir))),angle=Math.acos(dot);ageMs=Number.isFinite(since)?since:0;
  // Reproject cached real world geometry using the saved mirror matrix. During
  // a rapid turn, fade to sky reflection until a new mirror is ready instead
  // of displaying a stretched image. Ultra updates almost continuously.
  const minCadence=photo?70:ultra?27:pressure?(high?430:medium?640:870):high?(coarse?190:115):medium?280:620,
   maxCadence=photo?400:ultra?60:pressure?1450:high?350:medium?660:1200;
  const budgetCooldown=!photo&&!ultra&&!forced&&time<slowUntil;
  const fresh=move<10&&angle<.045,tooSoon=since<minCadence;
  if(target&&!planeChanged&&(tooSoon||(fresh&&since<maxCadence)||severe||budgetCooldown)){

   const validity=1-Math.max(smooth(50,160,move),smooth(.12,.52,angle));
   weight+=Math.min(1,step*8)*(targetWeight*validity-weight);uniforms.uSeaMirrorWeight.value=weight;active=weight>.01;reason=severe||budgetCooldown?'budget-cached':'cached';return true;
  }
  if((severe||budgetCooldown)&&(!target||planeChanged))return stop('frame-budget',true,step);
  renderer.getDrawingBufferSize(size);
  const scale=photo?.47:ultra?.68:pressure?(high?.18:medium?.14:.11):high?(coarse?.26:.34):medium?.24:.16,
   maxW=photo?900:ultra?1200:pressure?(high?288:medium?208:144):high?560:medium?330:180,
   maxH=photo?640:ultra?850:pressure?(high?190:medium?144:96):high?350:medium?225:120;
  const nw=Math.max(96,Math.min(maxW,Math.round(size.x*scale))),nh=Math.max(64,Math.min(maxH,Math.round(size.y*scale)));
  if(!target||nw!==w||nh!==h){if(target)target.dispose();target=new T.WebGLRenderTarget(nw,nh,{depthBuffer:true,stencilBuffer:false,type:T.UnsignedByteType});target.texture.colorSpace=T.LinearSRGBColorSpace;target.texture.minFilter=target.texture.magFilter=T.LinearFilter;target.texture.generateMipmaps=false;uniforms.uSeaMirror.value=target.texture;w=nw;h=nh}
  // Reflect camera pose about y=0.
  mirror.copy(camera,false);mirror.position.copy(worldPos).reflect(normal);mirror.position.y+=2*planeY;
  rot.extractRotation(camera.matrixWorld);look.set(0,0,-1).applyMatrix4(rot).add(worldPos).reflect(normal);look.y+=2*planeY;
  mirror.up.set(0,1,0).applyMatrix4(rot).reflect(normal);mirror.lookAt(look);mirror.updateMatrixWorld();
  mirror.projectionMatrix.copy(camera.projectionMatrix);
  // Lengyel oblique clipping: discard anything below sea plane in mirror pass.
  p.setFromNormalAndCoplanarPoint(normal,new T.Vector3(0,planeY,0)).applyMatrix4(mirror.matrixWorldInverse);
  clip.set(p.normal.x,p.normal.y,p.normal.z,p.constant);
  const pe=mirror.projectionMatrix.elements;q.set((Math.sign(clip.x)+pe[8])/pe[0],(Math.sign(clip.y)+pe[9])/pe[5],-1,(1+pe[10])/pe[14]);
  const denom=clip.dot(q);if(!Number.isFinite(denom)||Math.abs(denom)<1e-7)return stop('clip',false,step);
  clip.multiplyScalar(2/denom);pe[2]=clip.x;pe[6]=clip.y;pe[10]=clip.z+1-.0004;pe[14]=clip.w;mirror.projectionMatrixInverse.copy(mirror.projectionMatrix).invert();
  uniforms.uSeaMirrorMatrix.value.copy(bias).multiply(mirror.projectionMatrix).multiply(mirror.matrixWorldInverse);
  const hidden=[sea,...exclude].filter((o,i,a)=>o&&a.indexOf(o)===i),vis=hidden.map(o=>o.visible);
  const oldTarget=renderer.getRenderTarget(),oldTone=renderer.toneMapping,oldAuto=renderer.autoClear,oldXR=renderer.xr.enabled;
  try{
   hidden.forEach(o=>o.visible=false);
   renderer.xr.enabled=false;renderer.toneMapping=T.NoToneMapping;renderer.autoClear=true;renderer.setRenderTarget(target);
   // Finishing wrapper bypasses offscreen targets; no nested post/recursive mirror.
   const started=performance.now();renderer.render(scene,mirror);submitMs=Math.round((performance.now()-started)*100)/100;draws=renderer.info.render.calls;tris=renderer.info.render.triangles;
   if(!photo&&!ultra&&!forced&&submitMs>(low?9:medium?14:23))slowUntil=time+(low?2400:medium?1550:950);
   frames++;lastTime=time;lastPos.copy(worldPos);lastDir.copy(dir);lastPlane=planeY;uniforms.uSeaMirrorPlaneY.value=planeY;weight=photo||forced?targetWeight:weight+Math.max(.25,Math.min(1,step*8))*(targetWeight-weight);uniforms.uSeaMirrorWeight.value=weight;active=true;reason='rendered';renderedThisFrame=true;ageMs=0;return true;
  }catch(e){disabled=true;lastError=String(e?.message??e);return stop('error',true)}
  finally{renderer.setRenderTarget(oldTarget);renderer.toneMapping=oldTone;renderer.autoClear=oldAuto;renderer.xr.enabled=oldXR;hidden.forEach((o,i)=>o.visible=vis[i]);}
 }
 return {update,debugTarget:()=>forced?target:null,info:()=>({active,reason,profile,waterKind,planeY:lastPlane,frames,draws,tris,target:[w,h],allocation:!!target,error:lastError,weight:uniforms.uSeaMirrorWeight.value,renderedThisFrame,ageMs:Math.round(ageMs),frameIntervalMs:Math.round(interval*10)/10,submitMs}),dispose(){stop('disposed',true);fallback.dispose();materials.forEach((m,i)=>{m.fragmentShader=originals[i];for(const k of Object.keys(uniforms))delete m.uniforms[k];m.needsUpdate=true;});}};
}
