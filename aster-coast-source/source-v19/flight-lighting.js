// Original flight lighting: one direct sun, nine-term diffuse SH ambient.
// This module avoids new render passes, shadow maps, material variants or draws.
import * as T from './vendor/three.module.min.js';
import {skyRadiance,solarChromaticity} from './sky-radiance.js';
const PI=Math.PI, GOLDEN=PI*(3-Math.sqrt(5)),clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const luminance=v=>v.x*.2126+v.y*.7152+v.z*.0722;
const unit=(v,fallback)=>{const l=luminance(v);return l>.0001?v.clone().multiplyScalar(1/l):fallback.clone()};
const vec=c=>new T.Vector3(c.r,c.g,c.b);
const up=new T.Vector3(0,1,0),down=new T.Vector3(0,-1,0);
// The existing ground palette is calibrated around ordinary ground albedo.
// Modulate that existing reflected hemisphere; never add another light.
export function groundReflectanceScale(albedo){
 return albedo?clamp(luminance(albedo)/.20,.20,1.25):1;
}
const colorLuminance=c=>c.r*.2126+c.g*.7152+c.b*.0722;
// Existing direct-light endpoints, with constant luminous energy. When local
// cloud cover changes, direct sunlight recovers its warm hue independently
// of the diffuse (cooler) sky. No change to solar intensity or shade colors.
export function blendSolarBeam(clear,covered,cloud,out){
 const u=clamp((cloud-.18)/(.72-.18),0,1),t=u*u*(3-2*u);
 out.copy(clear).lerp(covered,t);
 const base=colorLuminance(covered),current=colorLuminance(out);
 if(current>1e-7)out.multiplyScalar(base/current);
 return out;
}

// Each direction has equal solid angle. Project into Three's nine real
// SH basis coefficients. The 1/pi scaling preserves the former hemispheric
// light's diffuse irradiance convention, rather than adding a second ambient.
const samples=Array.from({length:128},(_,i)=>{
 const y=1-2*(i+.5)/128,r=Math.sqrt(1-y*y),a=i*GOLDEN,d=new T.Vector3(r*Math.cos(a),y,r*Math.sin(a)),b=[];
 T.SphericalHarmonics3.getBasisAt(d,b);
 return {d,b};
});
export function makeSkySH({zenith,horizon,sun,sky,ground,hemiIntensity=1,fillIntensity=0,fillColor,landTint=null,altitude=0,scatter=.63,cloudDiffuse=0}){
 const sh=new T.SphericalHarmonics3(),skyL=Math.max(.001,luminance(sky)),baseSky=unit(sky,new T.Vector3(1,1,1)),baseGround=unit(ground,new T.Vector3(1,1,1)),
  horizonTint=unit(horizon,baseSky),zenithTint=unit(zenith,baseSky),sunT=unit(fillColor,baseSky);
 const skyWant=sky.clone().multiplyScalar(hemiIntensity),groundWant=ground.clone().multiplyScalar(hemiIntensity*groundReflectanceScale(landTint)),bounce=landTint?unit(landTint,baseGround):baseGround;
 // Broad sky tint does not replicate the already separate solar disk; a former
 // secondary directional fill is replaced by low-frequency sky energy.
 for(const {d,b} of samples){
  // Separate sky and earth radiance across a broad, continuous horizon.
  // The odd symmetric horizon weighting preserves the mean incident energy
  // of the former linear blend while preventing sky leaking deep below it.
  // Keep the original SH projection, palette and direct sun unchanged.
  const h=clamp(.5+d.y*.8,0,1), hemisphere=h*h*(3-2*h);
  const t=.35*(.5+.5*d.y)+.65*hemisphere;
  const radiance=groundWant.clone().lerp(skyWant,t).multiplyScalar(.95);
  // Hemisphere gradients: keep luminance while letting blue/cool zenith and
  // horizon warm/cool colour affect vertical faces differently.
  // Optically thick droplets redistribute broad incident light. Under an
  // overcast deck the diffuse SH chromaticity approaches the measured-style
  // neutral cloud sky rather than borrowing the clear-air blue horizon.
  const atmospheric=horizonTint.clone().lerp(zenithTint,clamp(d.y,0,1)).lerp(baseSky,cloudDiffuse*.70);
  const groundColor=baseGround.clone().lerp(bounce,.17);
  const tint=groundColor.clone().lerp(atmospheric,t);
  const L=luminance(radiance);
  radiance.lerp(tint.multiplyScalar(L),.24);
  if(d.y>-.08){
   const physical=new T.Vector3(...skyRadiance({d:d.toArray(),horizon:horizon.toArray(),zenith:zenith.toArray(),sun:sun.toArray(),scatter,altitude}));
   // Normalize the shape to the former diffuse energy to avoid double lighting
   // the scene alongside PMREM and directional sun; preserve matching spectral hue.
   radiance.lerp(unit(physical,baseSky).lerp(baseSky,cloudDiffuse*.77).multiplyScalar(L),.42*clamp((d.y+.08)/.38,0,1));
  }
  const sunward=Math.max(0.,d.dot(sun))*.38+.15;
  radiance.addScaledVector(sunT,Math.min(.22,fillIntensity*.24)*sunward*skyL);
  for(let j=0;j<9;j++)sh.coefficients[j].addScaledVector(radiance,4*b[j]/samples.length);
 }
 return sh;
}

// Remove the two legacy fill light objects from the scene, but leave their
// values for Atmosphere.apply() to update. The one real directional sun stays.
export function installFlightLighting(scene,atmo,{sampleGround,renderer}={}){
 const probe=new T.LightProbe(),tmp=new T.Vector3();probe.name='Directional diffuse sky / earth nine-term SH';
 scene.remove(atmo.hemi,atmo.fill);scene.add(probe);
 // Shared passive-surface incident light for the existing lightweight custom
 // grass/water shaders. Same actual SH irradiance and one direct beam as PBR.
 const surfaceSky=atmo.u.uSurfaceSky??={value:new T.Vector3()},surfaceGround=atmo.u.uSurfaceGround??={value:new T.Vector3()};
 const surfaceSunPower=atmo.u.uSurfaceSunPower??={value:0};
 const surfaceSunColor=atmo.u.uSurfaceSunColor??={value:atmo.sun.color};
 surfaceSunColor.value=atmo.sun.color;
 let key='',lastInputs=null,updates=0,groundUsed=false,lastGround=null,groundKey='',groundSamples=0,groundBase=null,groundLand=1;
 const daylight=new T.Color('#fff4e0'),skyTint=new T.Color('#8ab4f8'),groundTint=new T.Color('#4a5548');
 // Broad hemispherical sky and ground-bounce chromaticity for neutral daytime
 // visibility. Only daytime is adjusted; twilight/night retain their palette.
 const clearSkyTint=new T.Color('#b1cbed'),overcastSkyTint=new T.Color('#d5e0eb');
 const clearGroundTint=new T.Color('#66715f'),overcastGroundTint=new T.Color('#7c8177');
 const dawnSkyTint=new T.Color('#b7c7df'),dawnCloudTint=new T.Color('#ddd9d4');
 const dawnGroundTint=new T.Color('#746e60'),dawnCloudGroundTint=new T.Color('#837e72');
 const clearBeam=new T.Color(),coveredBeam=new T.Color();let updateBeam=false,cloudyBeam=false,beamElevation=NaN,beamLuminance=0;
 const oldApply=atmo.apply.bind(atmo),envCache=new Map();let pmrem=null,pmremBuilds=0,pmremReason='waiting for actual sky preset',pmremMs=0;
 function applyPalette(){
  // Preserve the actual celestial Moon and colour changes from weather/dusk;
  // the requested warm/cool palette is targeted to clear terrestrial daylight.
  const isDay=atmo.lightPreset==='day',golden=atmo.lightPreset==='golden',cloudy=atmo.weather!=='clear';
  if(isDay||golden){
   if(isDay){atmo.sun.color.lerp(daylight,.12);const c=clamp(atmo.u.uWeatherCloud.value,0,1);atmo.hemi.color.copy(clearSkyTint).lerp(overcastSkyTint,c);atmo.hemi.groundColor.copy(clearGroundTint).lerp(overcastGroundTint,c);}
   else{atmo.sun.color.lerp(daylight,cloudy?.12:.08);const c=clamp(atmo.u.uWeatherCloud.value,0,1);atmo.hemi.color.copy(dawnSkyTint).lerp(dawnCloudTint,c);atmo.hemi.groundColor.copy(dawnGroundTint).lerp(dawnCloudGroundTint,c);}
  }
  // The old painted preset color is retained only as the brightness
  // reference. Its hue is not multiplied into the spectral result.
  updateBeam=(isDay||golden||(!cloudy&&atmo.lightPreset==='dusk'))&&atmo.u.uSun.value.y>=0;
  cloudyBeam=cloudy;coveredBeam.copy(atmo.sun.color);
  beamLuminance=colorLuminance(coveredBeam);beamElevation=NaN;
  syncSolarBeam();
 }
 function syncSolarBeam(){
  if(!updateBeam)return;
  const y=atmo.u.uSun.value.y;
  if(y<0)return;
  if(y!==beamElevation){
   clearBeam.setRGB(...solarChromaticity(y)).multiplyScalar(beamLuminance);
   beamElevation=y;
  }
  if(cloudyBeam)blendSolarBeam(clearBeam,coveredBeam,atmo.u.uWeatherCloud.value,atmo.sun.color);
  else atmo.sun.color.copy(clearBeam);
 }
 atmo.apply=(...args)=>{const result=oldApply(...args);applyPalette();key='';return result;};applyPalette();
 function preparePMREM(){
  const source=scene.environment;
  if(!renderer||!source||source.mapping!==T.EquirectangularReflectionMapping)return;
  let target=envCache.get(source.uuid);
  if(!target){
   const begin=performance.now();
   try{pmrem??=new T.PMREMGenerator(renderer);target=pmrem.fromEquirectangular(source);envCache.set(source.uuid,target);pmremBuilds++;pmremMs=performance.now()-begin;pmremReason='prefiltered procedural sky';}
   catch(e){pmremReason='automatic environment fallback: '+String(e?.message||e);return;}
   while(envCache.size>3){let id=envCache.keys().next().value;if(id===source.uuid)break;envCache.get(id).dispose();envCache.delete(id);}
  }
  scene.environment=target.texture;pmremReason='cached prefiltered procedural sky';
 }
 function update(camera,force=false){
  if(camera)preparePMREM();
  const p=camera?.position??camera??new T.Vector3();
  const h=atmo.hemi,f=atmo.fill,u=atmo.u;
  syncSolarBeam();surfaceSunPower.value=atmo.sun.intensity;
  // Smoothly changing weather previously recomputed a full 128-direction SH
  // projection every frame merely because floating intensity values changed.
  // Quantize only ambient probe parameters, never the actual solar/cloud/haze
  // fields. Changes below 3% are visually insignificant; cache remains bounded.
  const q=v=>Math.round(v*32)/32,cover=q(clamp(u.uWeatherCloud.value,0,1)),hi=q(h.intensity),fi=q(f.intensity);
  if(atmo.lightPreset==='day'){h.color.copy(clearSkyTint).lerp(overcastSkyTint,cover);h.groundColor.copy(clearGroundTint).lerp(overcastGroundTint,cover);}
  else if(atmo.lightPreset==='golden'){h.color.copy(dawnSkyTint).lerp(dawnCloudTint,cover);h.groundColor.copy(dawnGroundTint).lerp(dawnCloudGroundTint,cover);}
  // Include non-spatial inputs to the SH projection. Moon ephemeris and
  // atmosphere/scattering changes can occur while stationary.
  // Compare to the last projected inputs rather than rounded boundaries:
  // this deadband prevents redundant projection under tiny frame jitter.
  const spectrum=v=>[v.x,v.y,v.z],color=c=>[c.r,c.g,c.b];
  const inputs=[u.uScatter.value,...spectrum(u.uSun.value),...spectrum(u.uZenith.value),...spectrum(u.uHorizon.value),...color(h.color),...color(h.groundColor),...color(f.color)];
  const inputsChanged=!lastInputs||inputs.some((v,i)=>Math.abs(v-lastInputs[i])>1/128);
  const k=[atmo.lightPreset,atmo.weather,Math.round(p.x/1600),Math.round(p.z/1600),Math.round(p.y/600),hi,fi,cover,Math.round(p.x/256),Math.round(p.z/256),Math.round(p.y/200),q(u.uWetness?.value??0),q(u.uSnowCover?.value??0),camera?1:0].join(':');
  if(k===key&&!inputsChanged&&!force)return;key=k;lastInputs=inputs;
  // Broad five-point reflectance footprint cached independently of weather
  // and SH reprojecting. Use a small local cell so nearby coast/runway
  // reflectance cannot stay stale for an entire 1.6km SH terrain bin.
  const gk=[Math.round(p.x/256),Math.round(p.z/256),Math.round(p.y/200)].join(':');
  if(camera&&sampleGround&&gk!==groundKey){
   groundKey=gk;let total=new T.Vector3(),weight=0,landWeight=0,radius=clamp(90+Math.max(0,p.y)*.45,90,900);
   for(const [dx,dz,w] of [[0,0,4],[1,0,1],[-1,0,1],[0,1,1],[0,-1,1]]){
    try{const rgb=sampleGround(p.x+dx*radius,p.z+dz*radius);groundSamples++;
     if(rgb&&rgb.length>=3&&rgb.slice(0,3).every(Number.isFinite)){total.addScaledVector(new T.Vector3(...rgb.slice(0,3)).clampScalar(0,1),w);weight+=w;landWeight+=w*(Number.isFinite(rgb[3])?clamp(rgb[3],0,1):1);}
    }catch{}
   }
   groundBase=weight?total.multiplyScalar(1/weight):null;groundLand=weight?landWeight/weight:1;
  }
  let terrain=groundBase?.clone()??null;
  if(terrain){
   // Keep diffuse reflected energy bounded even when the ground is snowy.
   // Wetness darkens the reflectance; snow increases it without emission.
   const snow=clamp(u.uSnowCover?.value??0,0,1),wet=clamp(u.uWetness?.value??0,0,1);
   terrain.multiplyScalar(1-.16*wet*groundLand).lerp(new T.Vector3(.70,.76,.80),snow*.65*groundLand);
   groundUsed=true;lastGround=terrain.toArray();
  }
  const sh=makeSkySH({zenith:u.uZenith.value,horizon:u.uHorizon.value,sun:u.uSun.value,sky:vec(h.color),ground:vec(h.groundColor),hemiIntensity:hi,fillIntensity:fi,fillColor:vec(f.color),landTint:terrain,altitude:p.y,scatter:u.uScatter.value,cloudDiffuse:atmo.lightPreset==='day'||atmo.lightPreset==='golden'?cover:0});
  probe.sh.copy(sh);sh.getIrradianceAt(up,surfaceSky.value);sh.getIrradianceAt(down,surfaceGround.value);updates++;
 }
 update(null,true);
 return {update,info(){return {active:true,coefficients:9,updates,groundUsed,lastGround,groundSamples,groundReflectance:groundReflectanceScale(lastGround?new T.Vector3(...lastGround):null),up:probe.sh.getIrradianceAt(up,tmp).toArray(),down:probe.sh.getIrradianceAt(down,tmp).toArray(),drawsAdded:0,palette:{sun:'#'+atmo.sun.color.getHexString(),sky:'#'+atmo.hemi.color.getHexString(),ground:'#'+atmo.hemi.groundColor.getHexString()},pmrem:{active:scene.environment?.mapping===T.CubeUVReflectionMapping,builds:pmremBuilds,cache:envCache.size,ms:pmremMs,reason:pmremReason}};},dispose(){atmo.apply=oldApply;for(const t of envCache.values())t.dispose();envCache.clear();pmrem?.dispose();scene.remove(probe);scene.add(atmo.hemi,atmo.fill)}};
}

// Only prewarm the hidden cockpit material variants while the user is still
// on the menu. The visible scene has already compiled on first frame.
// Do not force all far world geometry/materials visible or compile on every tile.
export function scheduleCockpitWarmup(renderer,scene,camera,cockpitGroup,{canWarm=()=>true}={}){
 const state={scheduled:false,completed:false,skipped:false,error:null};
 if(!renderer?.compileAsync||!cockpitGroup){state.skipped=true;return state}
 state.scheduled=true;
 const work=()=>{if(!canWarm()){state.skipped=true;return}Promise.resolve().then(()=>renderer.compileAsync(cockpitGroup,camera,scene)).then(()=>state.completed=true).catch(e=>state.error=String(e?.message??e));};
 if(typeof requestIdleCallback==='function')requestIdleCallback(work,{timeout:900});else setTimeout(work,120);
 return state;
}
