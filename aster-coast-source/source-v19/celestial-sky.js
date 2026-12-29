import {alignParallelLight} from './parallel-sun.js';
// Catalogued bright stars and Moon ephemeris, no network or additional framebuffer.
// One transparent point draw at night only; original opaque sky clouds hide it naturally or analytically.
import * as T from './vendor/three.module.min.js';
import {STAR_COUNT,STAR_DATA} from './star-catalog-data.js';
import {makeConstellationOverlay} from './constellation-overlay.js';
import {Body,Observer,Rotation_EQJ_HOR,Equator,Horizon,Illumination,MoonPhase,MakeTime} from './vendor/astronomy-engine.js';
const DEG=Math.PI/180,TAU=2*Math.PI,AZIMUTH_FRAME=0.22313345317671715,LOFOTEN_LAT=68.2436,LOFOTEN_LON=14.6691;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)};
export function decodeStars(){
 const raw=atob(STAR_DATA),u=new Uint8Array(raw.length);for(let i=0;i<raw.length;i++)u[i]=raw.charCodeAt(i);
 const dv=new DataView(u.buffer);const positions=new Float32Array(STAR_COUNT*3),magnitudes=new Float32Array(STAR_COUNT),colors=new Float32Array(STAR_COUNT*3);
 for(let i=0;i<STAR_COUNT;i++){
  const p=i*6,r=dv.getUint16(p,true)/65535*TAU,d=(dv.getUint16(p+2,true)/65535*180-90)*DEG,m=dv.getUint8(p+4)/255*8-2,bv=dv.getUint8(p+5)/255*2.8-.4;
  positions.set([Math.cos(d)*Math.cos(r),Math.cos(d)*Math.sin(r),Math.sin(d)],i*3);magnitudes[i]=m;
  // B−V photometry to restrained apparent display tint, not calibrated colourimetry.
  let warm=smooth(.32,1.8,bv),cold=1-smooth(-.2,.72,bv);
  colors.set([1-.37*cold,.93-.22*warm-.11*cold,1-.58*warm],i*3);
 }
 return{positions,magnitudes,colors};
}
// Astronomy Engine computes orientation including precession and nutation from J2000 to local horizon.
export function celestialState(date,observer=new Observer(LOFOTEN_LAT,LOFOTEN_LON,10)){
 const time=MakeTime(date),rot=Rotation_EQJ_HOR(time,observer).rot, c=Math.cos(AZIMUTH_FRAME),s=Math.sin(AZIMUTH_FRAME);
 const ToWorld=(n,w,u)=>[-c*w-s*n,u,s*w-c*n];
 const columns=rot.map(v=>ToWorld(v[0],v[1],v[2]));
 const matrix=new T.Matrix3().set(columns[0][0],columns[1][0],columns[2][0],columns[0][1],columns[1][1],columns[2][1],columns[0][2],columns[1][2],columns[2][2]);
 const altitude=(body)=>{const eq=Equator(body,time,observer,true,true),h=Horizon(time,observer,eq.ra,eq.dec,'normal'),az=h.azimuth*DEG,alt=h.altitude*DEG;return{h,eq,dir:new T.Vector3(...ToWorld(Math.cos(az)*Math.cos(alt),-Math.sin(az)*Math.cos(alt),Math.sin(alt))).normalize()}};
 const moon=altitude(Body.Moon),sun=altitude(Body.Sun),light=Illumination(Body.Moon,time),phase=light.phase_fraction;
 const rad=Math.asin(clamp(1737.4/(moon.eq.dist*149597870.7),0,.01)); // physical lunar angular radius
 const pole=(ra,dec)=>new T.Vector3(Math.cos(dec*DEG)*Math.cos(ra*DEG),Math.cos(dec*DEG)*Math.sin(ra*DEG),Math.sin(dec*DEG)).applyMatrix3(matrix).normalize();
 return{date:time.date,matrix,moon:moon.dir,sun:sun.dir,moonAltitude:moon.h.altitude,moonAzimuth:moon.h.azimuth,sunAltitude:sun.h.altitude,moonRadius:rad,moonFraction:phase,moonElongation:MoonPhase(time),galPole:pole(192.85948,27.12825),eclipticPole:pole(270,66.5607)};
}
export function nightEpoch(value){
 const explicit=value instanceof Date?value:typeof value==='string'&&value.length?new Date(value):null;
 if(explicit&&Number.isFinite(+explicit))return explicit;
 // Night preset is represented by local solar midnight on today's date, not the current clock.
 // December in Svolvær is polar night; summer preset is an intentionally stylised night.
 const d=new Date();d.setUTCHours(23,0,0,0);return d;
}
const vertex=`
attribute float magnitude;attribute vec3 starRGB;uniform mat3 uEQJ;uniform vec3 uMoon;uniform float uMoonRadius,uMoonPhase,uDPR,uTime;varying vec3 vDir,vRGB;varying float vStrength;
void main(){
 vec3 d=normalize(uEQJ*position);vDir=d;vRGB=starRGB;
 float intensity=clamp(pow(10.,-.16*(magnitude+1.))*.95,.04,1.);
 float moonDisk=1.-smoothstep(cos(uMoonRadius*2.9),cos(uMoonRadius*1.2),dot(d,uMoon))*smoothstep(-.02,.02,uMoon.y);
 float moonGlow=1.-uMoonPhase*.58*pow(max(0.,dot(d,uMoon)),116.);
 float scintillate=1.+(1.-smoothstep(.04,.32,d.y))*.14*sin(uTime*1.9+dot(position,vec3(73.4,105.2,-212.3)));
 vStrength=intensity*moonDisk*moonGlow*scintillate*smoothstep(.018,.12,d.y);
 gl_Position=projectionMatrix*viewMatrix*vec4(cameraPosition+d*46500.,1.);
 gl_PointSize=clamp((1.13+1.7*pow(intensity,1.6))*max(.80,uDPR),1.,4.5);
}`;
const fragment=`
uniform float uTime,uWeatherCloud,uMoonPhase;uniform highp sampler3D uCloudNoise;varying vec3 vDir,vRGB;varying float vStrength;
void main(){
 vec3 d=normalize(vDir);if(d.y<.018||vStrength<.002)discard;
 // Same angular texture/warp as the underlying sky's thin cirrus and weather ceiling.
 vec2 p=d.xz/(d.y+.24)*.43+vec2(uTime*.0008,-uTime*.0004);
 float a=texture(uCloudNoise,vec3(p*vec2(.61,2.1),.24)).r,b=texture(uCloudNoise,vec3(p*vec2(1.9,7.2)+.27,.66)).r;
 float cirrus=smoothstep(.58,.81,a*.67+b*.33)*smoothstep(.008,.18,d.y);
 vec3 q=d*vec3(1.6,.9,1.6)+vec3(uTime*.0017,.37,-uTime*.0009);
 float n=texture(uCloudNoise,q).r*.7+texture(uCloudNoise,q*2.1+.32).r*.3;
 float cloud=uWeatherCloud*(.72+.26*smoothstep(.26,.72,n))*smoothstep(-.13,.23,d.y);
 float rr=dot(gl_PointCoord-.5,gl_PointCoord-.5)*4.;
 float dotAlpha=(1.-smoothstep(.08,1.,rr))*.90;
 float alpha=dotAlpha*vStrength*(1.-cirrus*.82)*(1.-cloud*.97);
 if(alpha<.005)discard;
 gl_FragColor=vec4(vRGB*.85,alpha);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}
`;
const REPLACEMENT=`
   // Real galactic plane orientation, with procedural unresolved dust radiance only.
   float gd=dot(uRealGalPole,d)*9.;float dust=exp(-gd*gd);
   float gp=texture(uCloudNoise,d*.83+.34).r;
   col+=vec3(.0030,.0037,.0048)*dust*gp*smoothstep(.018,.15,d.y)*(1.-uRealMoonPhase*.38);
   // Faint zodiacal glow along actual ecliptic and solar elongation. Not a dust survey.
   float ep=dot(uRealEclipticPole,d)*12.;float solarDot=dot(d,uRealSolar);
   float zodi=exp(-ep*ep)*smoothstep(.12,.78,solarDot)*smoothstep(.018,.18,d.y);
   col+=vec3(.0032,.0026,.0019)*zodi*(1.-uRealMoonPhase*.52);
   // Moon geometry: actual radius, direction, illuminated fraction and terminator orientation.
   float moonDot=dot(d,uRealMoon),moonGate=smoothstep(-.012,.008,uRealMoon.y);
   if(moonDot>cos(uRealMoonRadius*1.12)&&moonGate>.001){
     vec3 mr=normalize(cross(vec3(0.,1.,0.),uRealMoon)),mu=normalize(cross(uRealMoon,mr));
     vec2 md=vec2(dot(d,mr),dot(d,mu))/sin(uRealMoonRadius);float rr=length(md);
     float disc=1.-smoothstep(.90,1.04,rr);
     vec3 surface=normalize(mr*md.x+mu*md.y-uRealMoon*sqrt(max(0.,1.-rr*rr)));
     float lit=smoothstep(-.017,.030,dot(surface,uRealSolar));
     float mottled=.71+.29*texture(uCloudNoise,vec3(md*.67,.41)).r;
     col+=vec3(.77,.86,1.)*disc*lit*mottled*1.26*moonGate+vec3(.025,.033,.044)*disc*(1.-lit)*mottled*moonGate*(1.-uRealMoonPhase);
   }
   col+=vec3(.008,.014,.023)*pow(max(moonDot,0.),150.)*uRealMoonPhase*moonGate;
`;
export function installCelestialSky(atmo,{date=undefined,constellations=undefined}={}){
 const status={enabled:false,starCount:0,night:false,moonFraction:null,moonAltitude:null,simulationUTC:null,starDraws:0,constellationLinks:0,constellations:false};
 const shader=atmo?.sky?.material,frag=shader?.fragmentShader;
 if(typeof frag!=='string')return{status,setGuides(){return false;}};
 const start=frag.indexOf('// Fictional seeded star field'),end=frag.indexOf('// Quiet night airglow');
 if(start<0||end<=start)return{status,setGuides(){return false;}};
 const epoch=nightEpoch(date??new URLSearchParams(globalThis.location?.search||'').get('skyUTC'));
 const u={
  uRealMoon:{value:new T.Vector3(0,1,0)},uRealSolar:{value:new T.Vector3(0,-1,0)},uRealMoonPhase:{value:0},
  uRealMoonRadius:{value:.0046},uRealGalPole:{value:new T.Vector3(0,1,0)},uRealEclipticPole:{value:new T.Vector3(0,1,0)}
 };
 Object.assign(shader.uniforms,u);
 shader.fragmentShader=frag.slice(0,start)+REPLACEMENT+frag.slice(end);
 shader.fragmentShader=shader.fragmentShader.replace('void main(){\n vec3 d=normalize(vDir);vec3 col=', 'uniform vec3 uRealMoon,uRealSolar,uRealGalPole,uRealEclipticPole;uniform float uRealMoonPhase,uRealMoonRadius;\nvoid main(){\n vec3 d=normalize(vDir);vec3 col=');
 shader.needsUpdate=true;
 let stars=null,overlay=null,guideEnabled=constellations??new URLSearchParams(globalThis.location?.search||'').get('constellations')==='1';
 const starU={uEQJ:{value:new T.Matrix3()},uMoon:u.uRealMoon,uMoonRadius:u.uRealMoonRadius,uMoonPhase:u.uRealMoonPhase,uDPR:{value:1},uTime:atmo.u.uTime,uWeatherCloud:atmo.u.uWeatherCloud,uCloudNoise:atmo.u.uCloudNoise};
 function createStars(){
  const d=decodeStars(),g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(d.positions,3));g.setAttribute('magnitude',new T.BufferAttribute(d.magnitudes,1));g.setAttribute('starRGB',new T.BufferAttribute(d.colors,3));
  stars=new T.Points(g,new T.ShaderMaterial({uniforms:starU,vertexShader:vertex,fragmentShader:fragment,transparent:true,depthWrite:false,depthTest:true,blending:T.NormalBlending}));stars.name='Catalogued Lofoten bright star sky';stars.frustumCulled=false;stars.renderOrder=2;stars.visible=false;atmo.scene.add(stars);status.starCount=STAR_COUNT;
 }
 function sync(elapsed,force=false){
  const night=atmo.lightPreset==='night';status.night=night;status.starDraws=night?1:0;
  if(!night){atmo.lunarDirectFactor=1;if(stars)stars.visible=false;if(overlay)overlay.lines.visible=false;status.constellations=false;return}
  if(!stars)createStars();
  stars.visible=true;if(guideEnabled&&!overlay){overlay=makeConstellationOverlay(atmo.scene,starU);status.constellationLinks=overlay.linkCount;}if(overlay)overlay.lines.visible=!!guideEnabled;status.constellations=!!(overlay&&guideEnabled);
  if(!force&&Math.abs(elapsed-lastSync)<30)return;
  lastSync=elapsed;
  const date=new Date(+epoch+elapsed*1000),r=celestialState(date);
  starU.uEQJ.value.copy(r.matrix);u.uRealMoon.value.copy(r.moon);u.uRealSolar.value.copy(r.sun);u.uRealMoonPhase.value=r.moonFraction;u.uRealMoonRadius.value=r.moonRadius;u.uRealGalPole.value.copy(r.galPole);u.uRealEclipticPole.value.copy(r.eclipticPole);
  status.moonFraction=r.moonFraction;status.moonAltitude=r.moonAltitude;status.moonAzimuth=r.moonAzimuth;status.moonElongation=r.moonElongation;status.sunAltitude=r.sunAltitude;status.simulationUTC=date.toISOString();
  // Existing night light represents moonlight. Respect actual phase and rise/set.
  // Weather palette attenuation captured on each apply. Keep sky/moon lighting coherent.
  atmo.u.uSun.value.copy(r.moon);alignParallelLight(atmo.sun,atmo.u.uSun.value);
  // Store the ephemeris factor separately: the weather update recomputes
  // baseSun every frame, so it must apply this factor to its own energy.
  const horizon=smooth(0,10,r.moonAltitude);
  atmo.lunarDirectFactor=Math.pow(r.moonFraction,1.35)*horizon;
  atmo.baseSun=nightSun*atmo.lunarDirectFactor;
  atmo.sun.intensity=atmo.baseSun;
 }
 let lastSync=-Infinity,nightSun=.34;
 const oldApply=atmo.apply.bind(atmo);
 atmo.apply=(...args)=>{const out=oldApply(...args);nightSun=atmo.baseSun;sync(atmo.u.uTime.value,true);return out;};
 const oldUpdate=atmo.update.bind(atmo);
 atmo.update=(f,camera,dt,detail,atmosphere,dpr,mistQuality)=>{sync(Number.isFinite(f?.time)?f.time:atmo.u.uTime.value+Math.max(0,dt||0));starU.uDPR.value=dpr||1;if(stars&&atmo.lightPreset==='night')stars.geometry.setDrawRange(0,detail==='low'?Math.min(STAR_COUNT,2620):STAR_COUNT);const out=oldUpdate(f,camera,dt,detail,atmosphere,dpr,mistQuality);if(stars){stars.visible=atmo.lightPreset==='night';status.starCountActive=stars.visible?stars.geometry.drawRange.count:0;}return out;};
 status.enabled=true;sync(atmo.u.uTime.value,true);
 return {status,setGuides(enabled){guideEnabled=!!enabled;sync(atmo.u.uTime.value,false);return status.constellations;},dispose(){if(stars){atmo.scene.remove(stars);stars.geometry.dispose();stars.material.dispose();stars=null;}if(overlay){overlay.dispose();overlay=null;}}};
}
