import {ASTER_AIR_GLSL,skyRadiance,sunTransmission} from './sky-radiance.js';
import {alignParallelLight} from './parallel-sun.js';
import {CLOUD_LIGHT_GLSL} from './cloud-shafts.js';
import{makeBathymetryUniforms,BATHYMETRY_GLSL}from './bathymetry.js';
import{makeCoastalWaterUniforms,COAST_DISTANCE_GLSL,RIPPLE_NORMAL_GLSL}from './coastal-water.js';
import {createSeaCoverage} from './sea-coverage.js';
import {createSeaGrid} from './sea-grid.js';
import*as T from'./vendor/three.module.min.js';import{installValleyMist}from'./valley-mist.js';import{noise,smooth,terrainHeight,mappedSurface}from'./world.js';
// Original daylight palettes in LINEAR light. Warmer twilight only near the setting sun;
// the opposite hemisphere remains blue rather than turning into one uniform orange sphere.
const PAL={golden:{sun:[-.74,.155,-.63],top:[.013,.062,.185],horizon:[.47,.25,.13],fog:[.29,.33,.38],sunColor:0xffbc76,light:2.1,hemi:1.35,water:[.011,.070,.087],cloud:[.90,.58,.36],shadow:[.12,.19,.29]},day:{sun:[-.59,.68,-.45],top:[.023,.142,.36],horizon:[.285,.46,.59],fog:[.40,.52,.60],sunColor:0xfff4df,light:2.75,hemi:1.92,water:[.014,.095,.125],cloud:[.90,.94,.98],shadow:[.20,.31,.44]},dusk:{sun:[-.8,.09,-.6],top:[.009,.027,.085],horizon:[.32,.17,.22],fog:[.24,.27,.36],sunColor:0xffbb96,light:1.7,hemi:1.2,water:[.013,.042,.077],cloud:[.62,.43,.48],shadow:[.10,.16,.27]},night:{sun:[-.52,.48,-.71],top:[.0015,.0045,.012],horizon:[.012,.023,.041],fog:[.014,.026,.044],sunColor:0x98bff0,light:.34,hemi:.28,water:[.0025,.0085,.015],cloud:[.052,.074,.115],shadow:[.009,.016,.031]}};
const glslNoise=`
float hash21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash21(i),hash21(i+vec2(1,0)),f.x),mix(hash21(i+vec2(0,1)),hash21(i+vec2(1,1)),f.x),f.y);}
`;
const AIR_COLOR=ASTER_AIR_GLSL;
const RAINBOW_GLSL=`
uniform float uRainbowAmount;
// Primary bow: outer red 42.2°, inner blue/violet about 40.4°. A depth-bounded
// foreground-rain optical contribution, not an unoccluded screen decal.
vec3 asterRainbow(vec3 base,vec3 ray,vec3 sun,float dist,float tau){
 if(uRainbowAmount<.001||sun.y<.006||dist<40.)return base;
 float c=dot(ray,-sun);if(c<.724||c>.785)return base;
 float ang=acos(clamp(c,-1.,1.));vec3 r=vec3(.7365,.7228,.7059);
 float width=max(.0045,fwidth(ang)*1.1);vec3 k=(vec3(ang)-r)/width;
 vec3 spectral=exp(-k*k*.40);float radial=max(max(spectral.r,spectral.g),spectral.b);
 if(radial<.003)return base;
 // Ray depth integrates rain only through the nearby atmosphere. Preserve the
 // sky/terrain seam by capping the effective aerosol path, and avoid glowing night rain.
 float path=(1.-exp(-min(dist,7000.)/1050.))*smoothstep(850.,2400.,dist);float trans=exp(-min(tau,1.30)*.46);
 float opacity=min(.28,uRainbowAmount)*radial*path*trans;
 vec3 hue=spectral/max(.003,radial);hue=hue*.72+vec3(.14,.12,.17);
 // Soft chroma over the actual backing radiance with translucent radial edges.
 return mix(base,hue*(.76+.28*max(sun.y,0.)),opacity);
}
`;
export const AERIAL_PERSPECTIVE=`
${AIR_COLOR}
${RAINBOW_GLSL}
// Analytic exponential optical-depth integral along a segment, not a flat fog by distance.
// Aerosol (low scale height) and Rayleigh (high scale height) terms preserve mountain relief.
float asterMeanDensity(float a,float b,float h){
 a=max(a,0.);b=max(b,0.);float x=(b-a)/h;
 return abs(x)<.002?exp(-.5*(a+b)/h):(exp(-a/h)-exp(-b/h))/x;
}
vec3 asterHaze(vec3 base,vec3 world,vec3 horizon,vec3 zenith,vec3 sun,float density,float scatter){
 vec3 delta=world-cameraPosition;float dist=length(delta);
 if(dist<.001)return base;
 vec3 d=delta/dist,air=asterAirColor(d,horizon,zenith,sun,scatter);
 float marineNeutral=.48*smoothstep(.000023,.000085,density)*(1.-smoothstep(.035,.20,d.y))*(1.-smoothstep(15000.,29000.,dist))*smoothstep(.15,.40,sun.y)*smoothstep(.15,.25,max(max(horizon.r,horizon.g),horizon.b));
 air=mix(air,vec3(dot(air,vec3(.2126,.7152,.0722))),marineNeutral);
 float mean=.56*asterMeanDensity(cameraPosition.y,world.y,1900.)+.44*asterMeanDensity(cameraPosition.y,world.y,8200.);
 // Lower coastal haze follows the ray through a 110m marine layer. The shared
 // terrain/sea calculation avoids a visible mist plane or world-space slab.
 float marine=max(0.,density-.000047)*asterMeanDensity(cameraPosition.y,world.y,110.);
 float tau=min(20.,dist*(density*mean*(.64+.36*smoothstep(350.,3700.,dist))+.68*marine));
 vec3 trans=exp(-tau*vec3(.88,1.,1.12));
 vec3 col=base*trans+air*(1.-trans);
 // The infinite water/horizon and distant land converge to the same sky without a seam.
 return asterRainbow(mix(col,air,smoothstep(21500.,42500.,dist)*.96),d,sun,dist,tau);
}
`;
const output=`
#include <tonemapping_fragment>
#include <colorspace_fragment>
`;
const skyVert=`varying vec3 vDir;void main(){vDir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
const skyFrag=`
uniform vec3 uSun,uZenith,uHorizon,uCloud,uShadow;uniform float uTime,uScatter,uWeatherCloud,uStormFlash,uAurora,uSkyDetail,uRainRate,uSnowCover,uHazeDensity,uCloudCoverBias,uShaftEnable;uniform vec2 uGeoCS;uniform highp sampler3D uCloudNoise;varying vec3 vDir;
${AIR_COLOR}
${RAINBOW_GLSL}
${glslNoise}
${CLOUD_LIGHT_GLSL}
void main(){
 vec3 d=normalize(vDir);vec3 col=asterAirColor(d,uHorizon,uZenith,uSun,uScatter);
 float s=max(dot(d,uSun),0.),solarDisc=smoothstep(.999982,.999991,s);
 // Refraction flattens the low solar disc; finite angular radius 0.267 degrees.
 if(s>.99990&&uSun.y<.12&&uSun.y>-.025){vec3 right=normalize(cross(vec3(0.,1.,0.),uSun)),up=normalize(cross(uSun,right));float flatten=mix(.77,1.,smoothstep(.0,.12,uSun.y));vec2 disc=vec2(dot(d,right),dot(d,up)/flatten)/.00465;solarDisc=1.-smoothstep(.89,1.08,length(disc));}
 vec3 solar=mix(vec3(1.,.91,.68),vec3(1.,.56,.25),1.-smoothstep(.14,.5,uSun.y));
 bool night=max(max(uHorizon.r,uHorizon.g),uHorizon.b)<.06;
 if(night){
   // Fictional seeded star field (not an astronomical map); filtered single-cell stars.
   vec2 grid=vec2(atan(d.z,d.x)/6.2831853+.5,asin(clamp(d.y,-1.,1.))/3.1415927+.5)*vec2(560.,280.);
   vec2 cell=floor(grid),uv=fract(grid);cell.x=mod(cell.x,560.);
   float rnd=hash21(cell+vec2(91.7,13.2));vec2 starCenter=.22+.56*vec2(hash21(cell+17.4),hash21(cell+37.9));
   float starSize=.035+.035*pow(hash21(cell+49.8),3.),pixel=max(fwidth(grid.x),fwidth(grid.y));
   float st=(1.-smoothstep(starSize,starSize+clamp(pixel*.65,.016,.22),length(uv-starCenter)))*step(.991,rnd);
   float bright=.21+.58*pow(hash21(cell+4.6),3.);
   // Low stars scintillate; overhead stars stay steady. Slow, modest variation.
   bright*=1.+.13*(1.-smoothstep(.06,.36,d.y))*sin(uTime*2.1+hash21(cell+31.1)*6.2831853);
   col+=st*bright*mix(vec3(.69,.79,1.),vec3(1.,.85,.62),hash21(cell+57.4))*smoothstep(.018,.12,d.y)*(1.-smoothstep(.993,.9998,s));
   vec3 gal=normalize(vec3(.33,.58,-.55));float gd=dot(gal,d)*8.;float dust=exp(-gd*gd);
   col+=vec3(.0016,.0021,.0030)*dust*texture(uCloudNoise,d*.83+.34).r*smoothstep(.01,.12,d.y);
   // A finite gibbous moon, subtle procedural surface detail and moonlight halo.
   vec3 mr=normalize(cross(vec3(0.,1.,0.),uSun)),mu=normalize(cross(uSun,mr));
   vec2 md=vec2(dot(d,mr),dot(d,mu))/.0051;float rr=length(md);
   if(s>.9999){float disc=1.-smoothstep(.92,1.05,rr),lit=smoothstep(-.76,-.60,md.x),moon=disc*lit;
     float mottled=.68+.32*texture(uCloudNoise,vec3(md*.67,.41)).r;
     col+=vec3(.77,.85,1.)*moon*mottled*.83+vec3(.034,.047,.065)*disc*(1.-lit)*mottled;
   }
   col+=vec3(.008,.014,.023)*pow(s,150.);
   // Quiet night airglow; a rare, short seeded meteor is not a real forecast.
   float ag=(d.y-.13)*13.;col+=vec3(.0011,.0024,.0015)*exp(-ag*ag)*(1.-uWeatherCloud);
   float event=floor(uTime/37.),mt=mod(uTime,37.)-17.4;
   if(mt>0.&&mt<1.28&&uWeatherCloud<.25){
     float a=hash21(vec2(event+3.,91.))*6.2831853,el=.32+.41*hash21(vec2(event+7.,18.));
     vec3 v=normalize(vec3(cos(a)*cos(el),sin(el),sin(a)*cos(el))),right=normalize(cross(vec3(0.,1.,0.),v)),down=-normalize(cross(v,right));
     vec3 motion=normalize(right*.74+down*.67),head=normalize(v+motion*(mt*.18-.06)),tail=normalize(head-motion*.052);
     float along=clamp(dot(d-tail,head-tail)/max(.0001,dot(head-tail,head-tail)),0.,1.);vec3 nearest=normalize(mix(tail,head,along));
     float mdist=length(d-nearest),trail=(1.-smoothstep(.0008,.0025,mdist))*pow(along,.8);
     float envelope=smoothstep(0.,.14,mt)*(1.-smoothstep(.78,1.28,mt));col+=vec3(.65,.79,1.)*trail*envelope*.55;
   }
   // Procedural northern-latitude auroral curtain. Angular base elevation varies
   // smoothly across azimuth; striations run upward along field-like columns.
   // A fictional display, not an observation or space-weather forecast.
   vec2 geographic=vec2(uGeoCS.x*d.x-uGeoCS.y*d.z,uGeoCS.y*d.x+uGeoCS.x*d.z);
   if(uAurora>.001 && geographic.y<-.03 && d.y>.015){
     float az=atan(geographic.x,-geographic.y),el=asin(clamp(d.y,-1.,1.)),t=uTime*.033;
     float gate=smoothstep(.03,.32,-geographic.y)*smoothstep(.015,.11,d.y);
     float base=.24+.055*sin(az*3.8+t)+.027*sin(az*10.5-t*.64)+.018*sin(az*16.1+t*.24);
     float h=el-base,entry=smoothstep(-.010,.027,h),top=exp(-max(h,.0)*5.0)*(1.-smoothstep(.55,.95,h));
     float stripe=texture(uCloudNoise,vec3(az*6.1+.25+sin(h*2.5)*.12,t*.19,.61)).r;
     float folds=.34+.66*smoothstep(.18,.75,stripe),billow=.52+.48*sin(az*5.5+sin(az*12.2+t)*.8+t*.32)*.5+.24;
     float curtain=entry*top*folds*billow*gate;
     float secondBase=base+.11+.035*sin(az*8.1-t*.19),h2=el-secondBase;
     float second=smoothstep(-.018,.025,h2)*exp(-max(h2,0.)*8.)*(.35+.65*texture(uCloudNoise,vec3(az*4.2-.31,t*.13,.15)).r)*gate;
     vec3 green=vec3(.014,.13,.071),violet=vec3(.052,.018,.065);
     vec3 aurora=mix(green,violet,smoothstep(.12,.44,h))*curtain+green*.30*second;
     col+=aurora*uAurora;
   }
 }else{float discTrans=1.;if(uShaftEnable>.5&&s>.98&&uSun.y>.014&&cameraPosition.y<2300.)discTrans=shaftTransmission(cameraPosition,uSun,uTime,uCloudCoverBias,uSkyDetail);col+=solar*(1.-.98*smoothstep(.71,.99,uWeatherCloud))*(7.*solarDisc*discTrans+.36*pow(s,900.)*sqrt(discTrans)+.11*pow(s,50.));}
 // Separate thin, high cirrus; two filtered volumetric-noise reads, no nested fBm.
 float cirrusMask=0.;
 if(d.y>.008){
   vec2 p=d.xz/(d.y+.24)*.43+vec2(uTime*.0008,-uTime*.0004);
   float a=texture(uCloudNoise,vec3(p*vec2(.61,2.1),.24)).r,b=texture(uCloudNoise,vec3(p*vec2(1.9,7.2)+.27,.66)).r;
   float wisps=smoothstep(.58,.81,a*.67+b*.33)*smoothstep(.008,.18,d.y)*(1.-smoothstep(5500.,8000.,cameraPosition.y));cirrusMask=wisps;
   col=mix(col,mix(uShadow*.8,uCloud,.66+.28*pow(s,9.)),wisps*(night?.64:.42));
 }
 // Ice crystal 22-degree ring across thin high cloud; dimmed by thick low cloud.
 if(uSnowCover>.1 && d.y>.015){float h=(dot(d,uSun)-.92718)*122.;float halo=exp(-h*h)*smoothstep(.015,.10,d.y);col+=mix(vec3(.20,.19,.18),vec3(.29,.36,.44),float(night))*.15*halo;}
 // Low and high clouds are integrated in world space below; do not apply
 // a camera-locked painted weather dome. Lightning is local to the storm.
 col+=vec3(.11,.14,.18)*uStormFlash*smoothstep(-.02,.45,d.y)*(1.-smoothstep(780.,1600.,cameraPosition.y));
 // Actual light transmission sampled along this view ray through the low cloud gaps.
 // No angular painted spokes or full-screen additive overlay.
 if(uShaftEnable>.5&&!night&&uSun.y>.014){float sh=shaftSky(cameraPosition,d,uSun,uTime,uCloudCoverBias,uSkyDetail);float low=1.-smoothstep(.09,.62,uSun.y);float direct=(1.-uWeatherCloud*.78);col+=solar*sh*mix(.18,.59,low)*direct;}
 // Same bow as the depth-limited terrain and sea aerial-perspective function.
 col=asterRainbow(col,d,uSun,7000.,uHazeDensity*6500.);
 gl_FragColor=vec4(col,1.); ${output}
}`;
const worldVert=`varying vec3 vWorld;void main(){vWorld=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(vWorld,1.);}`;

// A low-resolution local field, updated incrementally only while visible water/clouds could use it.
// Height encodes at 11.8m/byte; separate water depth channel encodes at 0.7m/byte.
const TERRAIN_SAMPLE=`
uniform sampler2D uLocalTerrain;uniform vec4 uLocalInfo;
vec3 localTerrainAt(vec2 p){
 vec2 uv=(p-uLocalInfo.xy)/uLocalInfo.z;
 float gate=smoothstep(0.,.055,min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y)))*uLocalInfo.w;
 vec2 t=texture2D(uLocalTerrain,(clamp(uv,0.,1.)*95.+.5)/96.).rg;
 return vec3(t.r*3000.-180.,t.g*180.,gate);
}
float localCoastAt(vec2 p){vec2 uv=(p-uLocalInfo.xy)/uLocalInfo.z;float gate=smoothstep(0.,.055,min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y)))*uLocalInfo.w;return texture2D(uLocalTerrain,(clamp(uv,0.,1.)*95.+.5)/96.).b*gate;}
`;
const waterFrag=`
varying vec3 vWorld;uniform vec3 uSun,uHorizon,uWater,uZenith,uCloud,uShadow,uSurfaceSky,uSurfaceSunColor;uniform float uSurfaceSunPower,uTime,uWaterDetail,uHazeDensity,uScatter,uCloudCoverBias,uWetness,uRainRate,uGeoWater,uLakeSurface; ${glslNoise}
${AERIAL_PERSPECTIVE}
${TERRAIN_SAMPLE}
${COAST_DISTANCE_GLSL}
${RIPPLE_NORMAL_GLSL}
${BATHYMETRY_GLSL}
// Derivative-filtered wave orientations. Fine ripples fade smoothly with angle/range; coastal
// color is keyed to actual sampled land elevations and not a generic wave texture.
float asterBand(float phase){return cos(phase)*(1.-smoothstep(.28,1.85,fwidth(phase)));}
// Random staggered impact centers/ages, outward travelling ring normals. The
// wider visible scale aggregates rain impacts over a pixel footprint, not metre-sized droplets.
vec3 rainImpact(vec2 p,float tm,float scale,float seed){vec2 q=p/scale,cell=floor(q),f=fract(q);float h=hash21(cell+seed),a=fract(tm*(.72+.54*h)+h);vec2 center=.26+.48*vec2(hash21(cell+seed+11.2),hash21(cell+seed+38.7));vec2 dv=f-center;float r=length(dv),radius=.06+a*.46,x=(r-radius)*22.,aa=1.-smoothstep(.055,.23,fwidth(r));float ring=cos((r-radius)*85.)*exp(-x*x)*(1.-a)*smoothstep(.0,.12,a)*aa;float crest=exp(-x*x*1.3)*(1.-a)*aa;return vec3(dv/max(.015,r)*ring,crest);}
void main(){
 vec3 delta=cameraPosition-vWorld;float dist=length(delta);vec3 view=delta/max(dist,.1);
 float lake=uLakeSurface,altitude=max(0.,cameraPosition.y-vWorld.y*lake),rangeScale=mix(1.,.52,smoothstep(550.,2500.,altitude));
 float nearEnd=mix(10500.,17600.,uWaterDetail)*rangeScale,waveBlend=(1.-smoothstep(nearEnd*.35,nearEnd,dist))*smoothstep(.003,.035,abs(view.y));
 vec2 p=vWorld.xz,wind=vec2(uTime*.115,-uTime*.09);
 // Continuous oriented wind swell with analytic derivatives, no geometry displacement.
 // Mostly common wind direction, with coherent long wave groups (10–60m
 // wavelength), not opposing regular sinusoidal grids. The two slow noise
 // fields bend and break crests without a noisy screen-space pattern.
 float warp=waveBlend>.001?n2(p*.0048+wind*.035+vec2(4.8,16.3))-.5:0.,warp2=waveBlend>.001?n2(p*.0123-wind*.028+vec2(-11.3,7.1))-.5:0.;
 vec2 dA=vec2(.86,.51),dB=vec2(.725,.689),dC=vec2(.940,.341),dD=vec2(.586,.810);
 // Spatially varying wave packets break up long, intersecting regular trains.
 // Use independent group envelopes for swell and wind chop.
 float packet=n2(p*.018+vec2(2.1,-8.6)-dA*uTime*.076);
 float pa=dot(p,dA)*.105-uTime*1.015+warp*12.8+warp2*5.4+packet*2.7,pb=dot(p,dB)*.167-uTime*1.28-warp*8.1+warp2*9.3-packet*3.1,pc=dot(p,dC)*.292-uTime*1.69+warp*4.2-warp2*5.;
 float pd=dot(p,dD)*.541-uTime*2.30+warp2*6.3,detailWave=asterBand(pd);
 float a=asterBand(pa),b=asterBand(pb),c=asterBand(pc);
 vec2 rippleP=p+vec2(warp+warp2*.26,warp2-warp*.35)*19.,rippleDx=dFdx(rippleP),rippleDy=dFdy(rippleP);
 // Weather-driven wind is an illustrative preset, not an observed marine forecast.
 float windStrength=mix(.53,1.,clamp(uWetness+uRainRate*.25,0.,1.));
 vec2 cloudPointFar=p+uSun.xz*655./max(uSun.y,.09),cloudQ=cloudPointFar*.00105+vec2(uTime*.0024,-uTime*.0015);
 float cloudFar=smoothstep(.42+uCloudCoverBias,.55+uCloudCoverBias,n2(cloudQ*.34+vec2(33.,27.)))*smoothstep(.4,.68,n2(cloudQ));
 vec3 N=vec3(0.,1.,0.);float tint=1.,sparkle=1.,shadow=1.-.20*cloudFar,shore=0.,whitewater=0.,caustic=0.;
 // Distant distributed whitecaps retain fractional pixel coverage rather than disappearing.
 float farChop=n2(p*.006+wind*.28),farFoam=smoothstep(.73,.96,farChop)*windStrength*windStrength*.16*(1.-waveBlend)*smoothstep(.005,.045,abs(view.y));
 whitewater=farFoam*mix(1.,.18,lake);
 if(waveBlend>.001){
   // Slow oriented swell + actual mipmapped two-/three-layer derivative normal maps.
   // Replaces broad circular granular glint blobs with finer directional capillaries.
   vec2 nw=(dA*a*.040*(.36+.85*packet)+dB*b*.028*(1.18-packet)+dC*c*.015+dD*detailWave*.009);
   float swellPatch=n2(p*.006+wind*.12),grain=n2(p*.038+wind*.41);
   nw*=mix(.64,1.32,smoothstep(.12,.88,swellPatch));
   // Clear calm fjords have gentler aerial-scale waves; retain actual
   // capillary structure, close detail, rain and stronger weather waves.
   float aerialCalm=(1.-lake)*smoothstep(350.,1800.,dist)*(1.-smoothstep(.12,.65,uWetness+uRainRate*.25));
   nw*=mix(1.,.55,aerialCalm);
   vec2 ripple=coastalRippleSlopes(rippleP,wind,uWaterDetail,rippleDx,rippleDy);nw+=ripple*mix(1.,.84,aerialCalm);
   if(uWaterDetail>.5){
     vec2 cloudPoint=p+uSun.xz*max(0.,655.-vWorld.y)/max(uSun.y,.09);vec2 q=cloudPoint*.00105+vec2(uTime*.0024,-uTime*.0015);
     float nm=.56*n2(q)+.29*n2(q*2.08+17.2)+.15*n2(q*4.13+vec2(8.2,14.7));
     shadow=mix(shadow,1.-.24*smoothstep(.4,.68,nm)*smoothstep(.42+uCloudCoverBias,.55+uCloudCoverBias,n2(q*.34+vec2(33.,27.))),waveBlend);
   }
   if(uRainRate>.001&&dist<1500.){float impactFade=uRainRate*(1.-smoothstep(380.,1500.,dist));vec3 impact=rainImpact(p,uTime,2.75,43.2);nw+=impact.xy*.100*impactFade;whitewater+=impact.z*.052*impactFade;if(uWaterDetail>.5){mat2 rot=mat2(.64,-.768,.768,.64);vec3 small=rainImpact(rot*p+vec2(27.41,4.27),uTime,1.10,81.7);nw+=transpose(rot)*small.xy*.075*impactFade;whitewater+=small.z*.036*impactFade;}}
   nw*=mix(.88,1.32,windStrength)*mix(1.,.48,lake);float normalFade=waveBlend*(.88+.12*smoothstep(.012,.09,abs(view.y)));N=normalize(vec3(nw.x*normalFade,1.,nw.y*normalFade));
   float face=smoothstep(-.65,.65,.66*a+.22*b+.12*c);tint=mix(1.,.90+.15*swellPatch+.045*face,waveBlend);sparkle=mix(1.,.77+.46*grain,waveBlend);
   // Wind-driven whitecaps on rough water; static flat ocean has none. Rare short
   // crests are filtered by the same range/angle LOD as the normal waves.
   float crest=smoothstep(.79,.98,.50+.33*a+.12*b+.05*c);float foamGrain=waveBlend>.03?n2(p*.095+wind*.32):0.;
   whitewater=max(whitewater,crest*smoothstep(.56,.87,swellPatch)*smoothstep(.52,.83,foamGrain)*waveBlend*windStrength*.25*mix(1.,.12,lake));
 }
 if(dist<10500.&&lake<.5){
   vec3 terrain=localTerrainAt(p);float fade=1.-smoothstep(6000.,10500.,dist);
   // Norway's DEM/N50 identifies land and sea, not the seabed. The blue local-map
   // channel stores proximity to dry mapped land instead of fictitious bathymetry.
   // Higher lakes have unknown bathymetry and never share this sea tint or foam.
   float coastal=uGeoWater>.5?localCoastAt(p):(1.-smoothstep(5.,75.,terrain.y))*terrain.z;
   float actualCoast=uGeoWater>.5?coastDistanceMeters(p):72.;
   float precise=(1.-smoothstep(9.,64.,actualCoast));shore=max(coastal*.32,precise)*fade;
   if(uGeoWater>.5&&actualCoast<32.){
     // Fixed mapped marine edge, gently breathed foam with continuous falloff.
     // Width reflects map raster resolution, not claimed wave runup/bathymetry.
     float runup=sin(uTime*1.35+n2(p*.035)*6.283)*1.8,edge=1.-smoothstep(2.+runup,10.5+runup,actualCoast);
     float ragged=.26+.74*smoothstep(.22,.78,n2(p*.11+wind*.19)),chop=.62+.38*smoothstep(-.7,.8,a+b*.45);
     whitewater=max(whitewater,edge*ragged*chop*(.40+.24*uWetness)*(1.-smoothstep(3300.,8200.,dist)));
   }
   if(waveBlend>.001&&shore>.05){
      whitewater=max(whitewater,coastal*coastal*waveBlend*smoothstep(.89,.995,.53+.26*a+.21*b)*.13);
      // Only the synthetic legacy world has modeled undersea height. Never imply
      // a known real-Norway seabed or render fake caustics from DEM sea sentinel.
      if(uGeoWater<.5&&uWaterDetail>.5&&dist<230.&&uSun.y>.025&&uWetness<.25){float net=abs(sin(p.x*.87+p.y*.34+warp*3.+uTime*.43)+sin(p.y*1.02-p.x*.31-warp*2.5-uTime*.32));caustic=(1.-smoothstep(.05,.19,net))*terrain.z*(1.-smoothstep(3.,14.,terrain.y))*(1.-smoothstep(70.,230.,dist))*.075;}
   }
 }

 float ndv=clamp(dot(N,view),0.,1.),fres=.0204+.9796*pow(1.-ndv,5.),rough=mix(.055,.018,waveBlend);
 vec3 reflDir=reflect(-view,N),refl=asterAirColor(reflDir,uHorizon,uZenith,uSun,uScatter);
 // Reflection of the same advected broad cloud field, evaluated only near visible
 // water at high tier; not a recursive planar scene draw.
 if(uWaterDetail>.5&&waveBlend>.001&&reflDir.y>.035){vec2 cp=p+reflDir.xz*max(0.,655.-vWorld.y)/max(reflDir.y,.07);vec2 q=cp*.00105+vec2(uTime*.0024,-uTime*.0015);float cover=smoothstep(.42+uCloudCoverBias,.55+uCloudCoverBias,n2(q*.34+vec2(33.,27.)));float cn=.65*n2(q)+.35*n2(q*2.08+17.2);float cloud=smoothstep(.43,.69,cn)*cover*waveBlend*smoothstep(.035,.10,reflDir.y);refl=mix(refl,mix(uShadow,uCloud,.70),cloud*.39*(1.-uWetness*.6));}
 // Low-cost fallback for every water tier: query the actual local DEM along
 // reflected rays. This produces softly occluded mountain/shore reflections
 // even when the cached planar mirror is unavailable and on inland lakes.
 // The 168m raster is an approximation, not a photoreal reflected panorama.
 if(uGeoWater>.5&&dist<9800.&&reflDir.y<.58&&uLocalInfo.w>.01){
  float occ=0.,hit=0.,hitHeight=0.;
  vec3 rd=normalize(vec3(reflDir.x,max(.008,reflDir.y),reflDir.z));
  for(int i=0;i<7;i++){
    float t=i==0?180.:i==1?440.:i==2?850.:i==3?1480.:i==4?2500.:i==5?4000.:6200.;
    vec3 dem=localTerrainAt(p+rd.xz*t);float expected=vWorld.y+4.+rd.y*t;
    float k=dem.z*smoothstep(-50.-t*.006,32.+t*.012,dem.x-expected)*smoothstep(vWorld.y+5.,vWorld.y+45.,dem.x);
    // Accumulate near-to-far. A distant ridge may only fill the portion
    // of the reflection that a closer shoreline has not already covered.
    float weight=(1.-occ)*clamp(k,0.,1.);
    hit+=t*weight;hitHeight+=dem.x*weight;occ+=weight;
    if(occ>.998)break;
  }
  float invCoverage=1./max(occ,.0001);
  hit*=invCoverage;hitHeight*=invCoverage;
  vec3 reflectedLand=mix(vec3(.026,.042,.039),vec3(.080,.096,.095),smoothstep(320.,750.,hitHeight));
  // Reflected rock takes the current time of day and local cloud shadow.
  vec3 diffuseLight=(uSurfaceSky+uSurfaceSunColor*uSurfaceSunPower*max(0.,uSun.y)*shadow)*.31831;
  reflectedLand*=clamp(diffuseLight,vec3(.07),vec3(1.45));
  reflectedLand=mix(reflectedLand,uHorizon,1.-exp(-hit*(.000074+.00008*uWetness)));
  float confidence=(1.-smoothstep(.42,.58,reflDir.y))*smoothstep(-.05,.025,reflDir.y);
  refl=mix(refl,reflectedLand,occ*.88*confidence*(1.-smoothstep(6500.,9800.,dist)));
 }
 vec3 directBeam=max(vec3(0.),uSurfaceSunColor*uSurfaceSunPower);
 vec3 surfaceDiffuse=max(vec3(0.),uSurfaceSky+directBeam*max(0.,uSun.y))*.318309886;
 vec3 waterBody=mix(uWater*tint*mix(vec3(1.),vec3(.78,1.06,.90),lake),mix(uWater*1.36,vec3(.032,.137,.119)*surfaceDiffuse,.47),shore*.67)*shadow+vec3(.33,.52,.48)*caustic*directBeam*.58;
 // Actual marine mean DTM only controls optical tint; mapped N50 geometry remains authoritative.
 if(uGeoWater>.5&&lake<.5){vec2 bathy=mappedOpticalDepth(p);
   float depth=max(.1,bathy.x),shallow=exp(-depth*.078)*bathy.y;
   vec3 shoal=mix(uWater*1.35,vec3(.030,.178,.148)*surfaceDiffuse,.57)*shadow;
   vec3 deep=uWater*vec3(.68,.80,.98)*shadow*tint;
   waterBody=mix(waterBody,deep,bathy.y*smoothstep(18.,65.,depth)*.27);
   waterBody=mix(waterBody,shoal,shallow*.75*mix(.48,1.,smoothstep(.05,.5,uSun.y)));
   // Only known shallow bathymetry, close clear sunlit water: a restrained
   // refracted-light proxy. No claim that seabed composition is known.
   if(uWaterDetail>.45&&dist<440.&&uWetness<.28&&depth<13.&&bathy.y>.2){
    float a1=sin(dot(p,vec2(.70,.37))+.37*uTime+warp*2.4),a2=sin(dot(p,vec2(-.31,.85))-.29*uTime+warp2*2.8);
    float net=abs(a1+a2),ca=(1.-smoothstep(.035,.18,net))*(1.-smoothstep(65.,440.,dist))*exp(-depth*.16)*bathy.y*smoothstep(.12,.40,uSun.y);
    waterBody+=vec3(.038,.088,.069)*ca*directBeam*.58;
   }
 }
 vec3 col=mix(waterBody,refl,fres);
 // Bounded Fresnel-GGX sun specular response, Smith visibility and footprint roughness.
 vec3 h=normalize(uSun+view);float nh=max(0.,dot(N,h)),nl=max(0.,dot(N,uSun)),vh=max(0.,dot(view,h));
 float glintFilter=1.-smoothstep(.008,.07,fwidth(nh));
 float alpha=mix(.27,.155,waveBlend*glintFilter)+.035*windStrength+.07*uWetness,a2=alpha*alpha;
 float denom=nh*nh*(a2-1.)+1.,D=a2/(3.141593*denom*denom);
 float k=alpha*.5,G=(ndv/(ndv*(1.-k)+k+.0001))*(nl/(nl*(1.-k)+k+.0001));
 float F=.0204+.9796*pow(1.-vh,5.);
 float brdf=D*G*F/max(.06,4.*ndv*nl);
 vec3 solar=directBeam*.68;
 // Wide unresolved microfacet lobe supports visible glitter from flight altitude.
 float broadA=.24+.07*windStrength,broadA2=broadA*broadA,bd=nh*nh*(broadA2-1.)+1.;
 float broadD=broadA2/max(.001,3.141593*bd*bd);float broadBRDF=broadD*G*F/max(.06,4.*ndv*nl);
 col+=solar*min(2.25,(brdf*.88+broadBRDF*.24)*nl*1.75)*sparkle*smoothstep(.015,.12,uSun.y)*shadow*(1.-uWetness*.66);
 // Very soft forward crest transmission, only illuminated windward marine slopes.
 float crestScatter=waveBlend*windStrength*smoothstep(.025,.082,length(N.xz))*smoothstep(.25,.85,dot(-view,uSun))*(1.-lake)*.040;
 col+=vec3(.025,.16,.12)*crestScatter*shadow*smoothstep(.015,.22,uSun.y)*directBeam*.58;
 vec3 foamTint=vec3(.70,.79,.83)*surfaceDiffuse;col=mix(col,foamTint,clamp(whitewater,0.,.78));col=asterHaze(col,vWorld,uHorizon,uZenith,uSun,uHazeDensity,uScatter);
 gl_FragColor=vec4(col,1.); ${output}
}`;

// One screen-aligned cloud layer. The old entry-plane alpha compositing imposed a hard depth
// plane; this one reconstructs the view ray and projects a meaningful optical depth instead.
const cloudVert=`
varying vec3 vRay;
void main(){vec4 world=modelMatrix*vec4(position,1.);vRay=world.xyz-cameraPosition;gl_Position=projectionMatrix*viewMatrix*world;}
`;
const CLOUD_CAST=`
uniform float uLocalFogCloud,uCloudLayer;varying vec3 vRay;
float asterCloudHorizon(vec3 ray){
 // The ray interval defines actual cloud thickness. At grazing angles outside
 // a layer only the far-distance extinction gate suppresses underresolved
 // paths. Within a layer, horizontal views must retain their cloud opacity.
 float lo=uCloudLayer>.5?1250.:465.,hi=uCloudLayer>.5?2300.:845.,cy=cameraPosition.y;
 float inside=smoothstep(lo-50.,lo+55.,cy)*(1.-smoothstep(hi-55.,hi+50.,cy));
 return mix(smoothstep(.003,.035,abs(ray.y)),1.,max(inside,uLocalFogCloud));
}
// Path to the top of this real cloud layer along the incident sun ray.
 // Bounded near the horizon to avoid pretending the slab is infinitely wide.
float asterCloudSunPath(vec3 p,vec3 sun){
 float top=uCloudLayer>.5?2300.:845.;
 return clamp((top-p.y)/max(.045,sun.y),25.,1050.);
}
bool asterCloudInterval(vec3 ray,out float t0,out float t1){
 float yd=ray.y,cy=cameraPosition.y,lo=uCloudLayer>.5?1250.:465.,hi=uCloudLayer>.5?2300.:845.;
 if(abs(yd)<.00012){
   if(cy<=lo||cy>=hi)return false;t0=0.;t1=6500.;return true;
 }
 float a=(lo-cy)/yd,b=(hi-cy)/yd;t0=max(0.,min(a,b));t1=min(max(a,b),t0+6500.);
 return t1>t0&&t0<29000.;
}

`;
const BROCKEN_GLSL=`
vec3 brockenGlory(vec3 ray,vec3 sun,float opacity,float distance){
 float a=acos(clamp(dot(ray,-sun),-1.,1.));
 float gate=smoothstep(.05,.21,sun.y)*smoothstep(840.,1050.,cameraPosition.y)*smoothstep(.08,.5,opacity)*(1.-smoothstep(10000.,22000.,distance))*smoothstep(.05,.18,-ray.y);
 // Wave-optical glory rings centered around the antisolar point; broad,
 // low contrast and only on an actual cloud integration hit. Not a rainbow sky overlay.
 float red=exp(-pow((a-.062)/.010,2.)),green=exp(-pow((a-.050)/.009,2.)),blue=exp(-pow((a-.041)/.009,2.));
 float second=exp(-pow((a-.105)/.016,2.));
 float shadow=exp(-pow(a/.006,2.));
 return gate*(vec3(red,green,blue)*.15+vec3(.092,.073,.11)*second*.37-shadow*.025);
}`;
// Effective second scattering order. Reuse the density and the direct
// visibility already integrated along the solar ray, including on Low.
const CLOUD_LIGHT=`
uniform float uWeatherCloud,uHazeDensity,uStormFlash;
// A continuous stratus floor fills the gaps between individual convective
// cells only in heavy weather. Both detail paths use the same height field.
float rainDeck(float n,float variation){
 float wet=smoothstep(.80,.99,uWeatherCloud);
 return wet*(.20+.39*n+.09*variation);
}
vec3 suspendedLight(float density,float visibility,float height,float phase){
 float daylight=smoothstep(-.06,.16,uSun.y);
 float diffuse=sqrt(visibility)*(1.-visibility)*daylight;
 float ambient=mix(.48,.92,height);
 // Scatter less direct light into the dense underside. Edge droplets
 // still catch light through the thinner portions of the same volume.
 float ceiling=smoothstep(.62,1.,uWeatherCloud)*(1.-height);
 float transmitted=visibility*(.62+.22*height)*(1.-.54*ceiling);
 float rim=min(.28,phase*.026)*(1.-density*.85)*visibility*daylight;
 vec3 base=mix(uShadow*ambient,uCloud,clamp(.055+transmitted+.14*height+.24*diffuse,0.,1.));
 return base*(1.-.22*ceiling*density)+uCloud*rim*(1.-.66*ceiling);
}
// Ragged bases and trailing scud use world coordinates, so they translate
// with the lower cloud field rather than sliding when the pilot looks around.
vec3 cloudBaseLight(vec3 col,vec3 ray,float distance){
 if(uCloudLayer>.5||cameraPosition.y>840.)return col;
 vec3 p=cameraPosition+ray*distance;
 vec2 q=(p.xz+vec2(2.29,-1.43)*uTime)*.0026;
 float a=n2(q),b=n2(q*2.34+vec2(.51*a,12.67)),c=n2(q*6.73+.72*b);
 float billow=smoothstep(.18,.82,.53*a+.32*b+.15*c);
 float relief=(billow-.5)*(.34+.50*uWeatherCloud);
 float shadow=1.-smoothstep(5200.,12700.,distance);
 return col*(1.+relief*shadow*(1.-smoothstep(480.,840.,cameraPosition.y)));
}
float cloudAerialMix(float metres){
 // Increase aerosol extinction in damp air and preserve visibility above it.
 float lower=1.-smoothstep(800.,3400.,cameraPosition.y);
 float extinction=mix(.000039,.000082+.000069*uWeatherCloud,lower);
 return .89*(1.-exp(-max(metres,0.)*max(extinction,uHazeDensity*.83)));
}
`;
const cloudFrag=`
uniform vec3 uSun,uCloud,uShadow,uHorizon,uZenith;uniform float uTime,uSteps,uShadowSteps,uScatter,uCloudCoverBias;uniform highp sampler3D uCloudNoise;
${glslNoise}
${AIR_COLOR}
${TERRAIN_SAMPLE}
${CLOUD_CAST}
${BROCKEN_GLSL}
${CLOUD_LIGHT}
float cn(vec2 p){return .56*n2(p)+.29*n2(p*2.08+17.2)+.15*n2(p*4.13+vec2(8.2,14.7));}
float upperCloud(vec3 p,bool detail){
 vec2 q=p.xz*.00038+vec2(uTime*.0014,-uTime*.0008)+vec2(p.y*.00023,-p.y*.00012);
 float humidity=n2(q*.64+vec2(40.4,17.9)),cover=smoothstep(.52+uCloudCoverBias*.75,.73+uCloudCoverBias*.75,humidity);
 if(cover<.002)return 0.;
 float l=.59*n2(q)+.30*n2(q*2.23+14.7)+.11*n2(q*4.43-9.7);
 float top=1770.+500.*n2(q*.31+7.2),shell=smoothstep(1260.,1500.,p.y)*(1.-smoothstep(top-270.,top,p.y));
 float b=smoothstep(.44,.74,l+.12*(humidity-.5));if(detail)b=smoothstep(.10,.90,b+(texture(uCloudNoise,p*.0031+vec3(uTime*.003,.42,-uTime*.002)).r-.5)*.38);
 return cover*shell*b*.50;
}
float broadCloud(vec3 p,bool detail){if(uCloudLayer>.5)return upperCloud(p,detail);
 vec2 q=p.xz*.00105+vec2(uTime*.0024,-uTime*.0015)+vec2((p.y-655.)*.00073,-(p.y-655.)*.00042);
 float cover=smoothstep(.42+uCloudCoverBias,.55+uCloudCoverBias,n2(q*.34+vec2(33.,27.)));if(cover<.001&&uWeatherCloud<=.80)return 0.;
 float c,variation=n2(q*.29+11.7);
 if(detail)c=cn(q+vec2(n2(q*.43+6.2)*.8,n2(q*.51+19.2)*.8));
 else c=cn(q);
 float shell=smoothstep(475.+83.*variation,576.+31.*variation,p.y)*(1.-smoothstep(711.+40.*variation,845.,p.y));
 float b=smoothstep(.43,.68,c+.19*(variation-.45));
 if(detail){
   float turb=texture(uCloudNoise,p*.0053+vec3(uTime*.0043,0.,-uTime*.0033)).r;
   float fine=texture(uCloudNoise,p*.0147+vec3(uTime*.009,-.31,-uTime*.0063)).r;
   b=smoothstep(.07,.94,b+(turb-.50)*.32+(fine-.5)*.12);
 }
 return shell*max(b*cover,rainDeck(c,variation));
}
void main(){
 vec3 ray=normalize(vRay);float t0,t1;if(!asterCloudInterval(ray,t0,t1))discard;
 float fade=(1.-smoothstep(14500.,29000.,t0))*asterCloudHorizon(ray),path=t1-t0;if(fade<.004)discard;float minimum=uCloudLayer>.5?min(uSteps,6.):uSteps;
 // Long grazing paths need more volume samples, but only High/Cinema uses
 // this branch, and the original twelve-iteration ceiling remains.
 float maximum=uCloudLayer>.5?(uSteps>8.?10.:8.):(uSteps>8.?12.:10.);
 float steps=clamp(ceil(path/(uCloudLayer>.5?260.:180.)),minimum,maximum),len=path/steps;
 // Deterministic midpoint sampling prevents pixelwise depth-proxy noise at silhouettes.
 float jitter=.34+.32*n2(ray.xz*31.7+vec2(2.4,17.9));
 float opacity=0.,weighted=0.,occluded=0.;vec3 accum=vec3(0.);
 float s=dot(ray,uSun),g=.58,phase=(1.-g*g)/pow(max(.12,1.+g*g-2.*g*s),1.5);
 for(int i=0;i<12;i++){
   if(float(i)>=steps)break;float t=t0+(float(i)+jitter)*len;vec3 p=cameraPosition+ray*t;
   // A conservative local height field stops march through thick mountain silhouettes.
   if(uLocalInfo.w>.01){vec3 land=localTerrainAt(p.xz);occluded=max(occluded,land.z*(1.-smoothstep(-75.,42.,p.y-land.x)));}
   float density=broadCloud(p,true)*(1.-occluded);if(density<.001)continue;
   // Same one/two shadow-density fetch budget, but integrate optical depth
   // over the actual light path instead of fixed 105/235m probes.
   float sunlight;
   if(uSun.y>.02){
    float lightPath=asterCloudSunPath(p,uSun);
    float meanDensity;
    if(uShadowSteps>1.)meanDensity=.5*(broadCloud(p+uSun*(lightPath*.25),false)+broadCloud(p+uSun*(lightPath*.75),false));
    else meanDensity=.25*density+.75*broadCloud(p+uSun*(lightPath*.5),false);
    sunlight=exp(-meanDensity*lightPath*(uCloudLayer>.5?.0038:.006));
   }else{
    float od=broadCloud(p+uSun*105.,false)*.83;
    if(uShadowSteps>1.)od+=broadCloud(p+uSun*235.,false)*.56;
    sunlight=exp(-od*1.76);
   }
   float vertical=uCloudLayer>.5?smoothstep(1420.,2300.,p.y):smoothstep(510.,845.,p.y);
   vec3 color=suspendedLight(density,sunlight,vertical,phase);
   color+=uStormFlash*vec3(.30,.37,.48)*exp(-length(p.xz-vec2(1400.,-2300.))*.00017)*density;
   float sa=1.-exp(-density*len*(uCloudLayer>.5?.0028:.0059)),weight=(1.-opacity)*sa;
   accum+=weight*color;weighted+=weight*t;opacity+=weight;
   if(opacity>.983)break;
 }
 if(opacity*fade<.004)discard;
 float meanT=weighted/max(.001,opacity),fog=cloudAerialMix(meanT);
 vec3 col=mix(cloudBaseLight(accum/max(opacity,.001),ray,meanT),asterAirColor(ray,uHorizon,uZenith,uSun,uScatter),fog);col=max(vec3(0.),col+brockenGlory(ray,uSun,opacity,meanT));
 // Depth is the real world-space entry surface. No driver-dependent gl_FragDepth.
 gl_FragColor=vec4(col,min(uCloudLayer>.5?.78:.96,opacity*fade));${output}
}`;
const simpleFrag=`
uniform vec3 uCloud,uShadow,uHorizon,uZenith,uSun;uniform float uTime,uScatter,uCloudCoverBias; ${glslNoise}
${AIR_COLOR}
${TERRAIN_SAMPLE}
${CLOUD_CAST}
${BROCKEN_GLSL}
${CLOUD_LIGHT}
float simpleDensity(vec3 p,out float n){
 if(uCloudLayer>.5){vec2 q=p.xz*.00038+vec2(uTime*.0014,-uTime*.0008)+vec2(p.y*.00023,-p.y*.00012);float h=n2(q*.64+vec2(40.4,17.9));n=.59*n2(q)+.30*n2(q*2.23+14.7)+.11*n2(q*4.43-9.7);float top=1770.+500.*n2(q*.31+7.2);return smoothstep(.52+uCloudCoverBias*.75,.73+uCloudCoverBias*.75,h)*smoothstep(.44,.74,n+.12*(h-.5))*smoothstep(1260.,1500.,p.y)*(1.-smoothstep(top-270.,top,p.y))*.50;}
 vec2 q=p.xz*.00105+vec2(uTime*.0024,-uTime*.0015)+vec2((p.y-655.)*.00073,-(p.y-655.)*.00042);
 float cover=smoothstep(.42+uCloudCoverBias,.55+uCloudCoverBias,n2(q*.34+vec2(33.,27.)));
 if(cover<.001&&uWeatherCloud<=.80){n=0.;return 0.;}
 n=.56*n2(q)+.29*n2(q*2.08+17.2)+.15*n2(q*4.13+vec2(8.2,14.7));
 float variation=n2(q*.29+11.7),shell=smoothstep(475.+83.*variation,576.+31.*variation,p.y)*(1.-smoothstep(711.+40.*variation,845.,p.y));
 return shell*max(smoothstep(.43,.68,n+.19*(variation-.45))*cover,rainDeck(n,variation));
}
void main(){
 vec3 ray=normalize(vRay);float t0,t1;if(!asterCloudInterval(ray,t0,t1))discard;
 float fade=(1.-smoothstep(14500.,29000.,t0))*asterCloudHorizon(ray);
 if(fade<.004)discard;
 // Ordered Beer-Lambert samples inside the exact real layer interval. More
 // stable near and within a cloud than two samples composited as a painted sheet.
 float len=(t1-t0)/4.,jitter=.42+.16*n2(ray.xz*31.7+vec2(2.4,17.9)),opacity=0.,weighted=0.,occluded=0.;
 vec3 accum=vec3(0.);
 float solarDot=dot(ray,uSun),g=.58,phase=(1.-g*g)/pow(max(.12,1.+g*g-2.*g*solarDot),1.5);
 for(int i=0;i<4;i++){
   float t=t0+(float(i)+jitter)*len;vec3 p=cameraPosition+ray*t;float n;
   if(uLocalInfo.w>.01){vec3 land=localTerrainAt(p.xz);occluded=max(occluded,land.z*(1.-smoothstep(-75.,42.,p.y-land.x)));}
   float density=simpleDensity(p,n)*(1.-occluded);
   if(density<.001)continue;
   // One coarse sun tap, only when there is condensed cloud at this point.
   float ns,lightPath=asterCloudSunPath(p,uSun);
   float d=simpleDensity(p+uSun*(uSun.y>.02?lightPath*.5:110.),ns);
   float sunlight=uSun.y>.02?exp(-(.25*density+.75*d)*lightPath*(uCloudLayer>.5?.0038:.006)):exp(-d*1.46);
   float vertical=uCloudLayer>.5?smoothstep(1420.,2300.,p.y):smoothstep(510.,845.,p.y);
   vec3 color=suspendedLight(density,sunlight,vertical,phase);
   color+=uStormFlash*vec3(.30,.37,.48)*exp(-length(p.xz-vec2(1400.,-2300.))*.00017)*density;
   float sa=1.-exp(-density*len*(uCloudLayer>.5?.0028:.0059)),weight=(1.-opacity)*sa;
   accum+=weight*color;weighted+=weight*t;opacity+=weight;
   if(opacity>.985)break;
 }
 if(opacity*fade<.004)discard;
 float distance=weighted/max(.001,opacity);
 vec3 col=mix(cloudBaseLight(accum/max(.001,opacity),ray,distance),asterAirColor(ray,uHorizon,uZenith,uSun,uScatter),cloudAerialMix(distance));
 col=max(vec3(0.),col+brockenGlory(ray,uSun,opacity,distance));
 gl_FragColor=vec4(col,min(uCloudLayer>.5?.86:.98,opacity*fade));${output}
}
`;
const pv=`attribute vec3 seed;uniform vec3 uCamera,uSun;uniform float uTime,uDensity,uPixelRatio;varying float vAlpha,vLight;
void main(){vec3 volume=vec3(260.,125.,260.),wind=vec3(.017,-.003,.009)*uTime,p=(fract(seed+wind-uCamera/volume)-.5)*volume+uCamera;vec4 mv=viewMatrix*vec4(p,1.);float dist=length(mv.xyz);vAlpha=uDensity*smoothstep(4.,17.,dist)*(1.-smoothstep(70.,125.,dist))*(.30+.55*seed.y);vLight=clamp(.55+.3*dot(normalize(uCamera-p),uSun),0.,1.);gl_Position=projectionMatrix*mv;gl_PointSize=clamp((.17+seed.x*.24)*760./max(12.,dist),.7,3.4)*uPixelRatio;}`;
const pf=`varying float vAlpha,vLight;void main(){float r=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(mix(vec3(.58,.72,.78),vec3(1.,.90,.72),vLight),(1.-smoothstep(.1,1.,r))*vAlpha);}`;
// Fixed geometry; GPU-only, world-periodic rain/snow. Recycles on a local volume;
// distance and terrain fade prevent lens streaks or drops below ground. One active draw.
const precipitationVertex=`attribute vec3 seed;attribute float endPoint;uniform vec3 uPrecipCamera;uniform float uTime,uPrecipAmount,uSnow,uPixelRatio;varying float vAlpha,vEnd;${TERRAIN_SAMPLE}
void main(){vec3 volume=vec3(115.,84.,115.);float snow=uSnow;vec3 flow=mix(vec3(3.5,-18.,1.6),vec3(.84,-2.0,.40),snow);vec3 p=(fract(seed+uTime*flow/volume-uPrecipCamera/volume)-.5)*volume+uPrecipCamera;p.xz+=snow*vec2(sin(uTime*.9+seed.x*34.),cos(uTime*.71+seed.z*29.))*.8;vec3 land=localTerrainAt(p.xz);float floorHeight=mix(0.,max(0.,land.x),land.z);vec4 mv=viewMatrix*vec4(p,1.);float dist=length(mv.xyz);float fade=smoothstep(4.,12.,dist)*(1.-smoothstep(40.,67.,dist))*smoothstep(floorHeight+.2,floorHeight+3.,p.y)*step(.35,-mv.z);float edge=1.-smoothstep(.40,.49,max(max(abs(p.x-uPrecipCamera.x)/volume.x,abs(p.y-uPrecipCamera.y)/volume.y),abs(p.z-uPrecipCamera.z)/volume.z));vAlpha=fade*edge*uPrecipAmount*mix(.33,.72,snow)*(.45+.55*seed.x);vEnd=endPoint;p+=normalize(flow)*(.42+.8*seed.y)*endPoint*(1.-snow);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);gl_PointSize=clamp((.055+.09*seed.y)*680./max(4.,dist),.8,6.)*uPixelRatio;}`;
// Integrate wind in the world frame. Multiplying the latest gust by the
// entire flight time would make drops jump when the wind changes.
export function rainMotion(f,weather,wind,prior,time=f.time??0){
 // Standard Full flight stores its own air-mass velocity. The native
 // bridge may inherit stale initialization fields and needs the preset.
 if(!wind&&f.physicsMode==='full'&&f.fdmModel!=='ac07-jsbsim')wind=f.wind;
 let wx=wind?.x,wy=wind?.y??0,wz=wind?.z;
 if(!Number.isFinite(wx)||!Number.isFinite(wz)||!Number.isFinite(wy)){
  // Match Full, Accessible and AC-07 preset gusts in simulation seconds.
  const storm=weather==='storm',amp=storm?3.2:weather==='rain'?1:0;
  wx=amp?(storm?10:5)+amp*Math.sin(.37*time+(f.x??0)*.0009):0;
  wy=amp?(storm?0:.1)+.25*amp*Math.sin(.71*time+(f.z??0)*.0013):0;
  wz=amp?(storm?-6:-3)+.7*amp*Math.sin(.53*time+(f.z??0)*.0006):0;
 }
 const vertical=Number.isFinite(f.vertical)?f.vertical:(f.vy??0);
 let vx=f.vx,vz=f.vz;
 if(!Number.isFinite(vx)||!Number.isFinite(vz)){
  const track=f.track??f.heading??0;
  const speed=f.groundSpeed??(f.speed??0)*Math.cos(f.gamma??0);
  vx=speed*Math.sin(track);vz=-speed*Math.cos(track);
 }
 const dt=prior&&time>=prior.time?time-prior.time:0;
 // Both streak volumes (1 and 0.68 scale) repeat after 17 full widths.
 const advance=(offset,a,b,size)=>dt?(offset+(a+b)*.5*dt)%(17*size):time===prior?.time?offset:0;
 return {time,wx,wy,wz,vx,vy:vertical,vz,
  x:advance(prior?.x,prior?.wx,wx,115),y:advance(prior?.y,prior?.wy,wy,84),z:advance(prior?.z,prior?.wz,wz,115)};
}
const rainStreakVertex=`
attribute vec3 seed;uniform vec3 uPrecipCamera,uObserverVelocity,uRainWind,uRainOffset;uniform float uDownpour;uniform float uTime,uPrecipAmount,uRainShutter;uniform vec2 uPrecipViewport;varying float vAlpha;varying vec2 vStreak;${TERRAIN_SAMPLE}
void main(){vec3 volume=vec3(115.,84.,115.),fall=vec3(0.,-6.-4.*seed.z,0.),flow=uRainWind+fall;volume*=mix(1.,.68,uDownpour*step(.46,fract(seed.y*173.)));vec3 p=(fract(seed+(uRainOffset+uTime*fall)/volume-uPrecipCamera/volume)-.5)*volume+uPrecipCamera;
 vec3 land=localTerrainAt(p.xz);float floorHeight=mix(0.,max(0.,land.x),land.z);vec4 mv=viewMatrix*vec4(p,1.);float dist=length(mv.xyz);
 float fade=smoothstep(3.,10.,dist)*(1.-smoothstep(42.,68.,dist))*smoothstep(floorHeight+.2,floorHeight+3.,p.y)*step(.7,-mv.z);
 float edge=1.-smoothstep(.40,.49,max(max(abs(p.x-uPrecipCamera.x)/volume.x,abs(p.y-uPrecipCamera.y)/volume.y),abs(p.z-uPrecipCamera.z)/volume.z));
 // Exposure length derives from rain terminal velocity minus actual aircraft
 // observer velocity; the projected streak changes angle with heading, speed, bank.
 vec3 relative=flow-uObserverVelocity,travel=relative*uRainShutter*(.70+.64*seed.z);float m=length(travel);travel*=min(1.,4.5/max(.001,m));
 vec4 a=projectionMatrix*viewMatrix*vec4(p-travel*.5,1.),b=projectionMatrix*viewMatrix*vec4(p+travel*.5,1.);
 vec2 screenDir=(b.xy/max(.001,b.w)-a.xy/max(.001,a.w))*uPrecipViewport*.5;float screenLen=length(screenDir);vec2 along=screenLen>.01?screenDir/screenLen:vec2(.12,-.992),side=vec2(-along.y,along.x);
 // Cap rare near-lens blur to 32px; retain physically oriented feathered streak.
 if(screenLen>32.){vec4 center=(a+b)*.5;a=mix(center,a,32./screenLen);b=mix(center,b,32./screenLen);}
 float width=(.57+.65*seed.x)*mix(1.19,.73,smoothstep(9.,51.,dist));vec4 clip=mix(a,b,position.y);clip.xy+=side*position.x*width*2./uPrecipViewport*clip.w;
 vStreak=vec2(position.x,position.y);vAlpha=fade*edge*uPrecipAmount*(.27+.36*seed.x)*clamp(sqrt(1.5/max(.40,m)),.40,1.);
 if(vAlpha<.001||a.w<.06||b.w<.06)clip=vec4(2.,2.,2.,1.);gl_Position=clip;
}`;
const rainFragment=`varying float vAlpha;varying vec2 vStreak;uniform vec3 uRainColor;
void main(){float core=exp(-vStreak.x*vStreak.x*3.6),tip=smoothstep(0.,.13,vStreak.y)*(1.-smoothstep(.61,1.,vStreak.y));float alpha=vAlpha*core*tip;if(alpha<.002)discard;vec3 c=.12+uRainColor*1.15;gl_FragColor=vec4(c,alpha);${output}}`;
const snowFragment=`varying float vAlpha;void main(){float a=1.-smoothstep(.20,.52,length(gl_PointCoord-.5));gl_FragColor=vec4(vec3(.86,.91,.97),a*vAlpha);}`;
// Representative solar-time samples, in local ENU: x east, y up, z south.
// Solar altitude/azimuth are calculated from latitude, declination and hour angle;
// no network or live ephemeris, no claim that today's sky matches this exact scene.
function arcticSolar(latitude,declination,hours){const r=Math.PI/180,lat=latitude*r,dec=declination*r,H=(hours-12)*15*r;return [-Math.cos(dec)*Math.sin(H),Math.sin(lat)*Math.sin(dec)+Math.cos(lat)*Math.cos(dec)*Math.cos(H),Math.sin(lat)*Math.cos(dec)*Math.cos(H)-Math.cos(lat)*Math.sin(dec)];}
function arcticPalette(base,key){
 if(key==='night')return {...base,top:[.0012,.0038,.010],horizon:[.010,.019,.032],fog:[.013,.023,.039]};
 if(key==='day')return {...base,sun:arcticSolar(68.2,18,12),top:[.020,.115,.295],horizon:[.34,.47,.61],fog:[.37,.49,.61],sunColor:0xfff0da,light:2.38,hemi:1.72,cloud:[.96,.97,.99],shadow:[.20,.30,.42],water:[.012,.078,.109]};
 // First Light: representative summer dawn at 11° solar altitude. Retains
 // a long, low-angle golden sun but avoids near-civil-twilight illumination
 // on the first airborne/airport mission of the summer landscape.
 if(key==='golden')return {...base,sun:arcticSolar(68.2,18,5.0),top:[.018,.078,.205],horizon:[.49,.35,.24],fog:[.32,.39,.47],sunColor:0xffc895,light:1.87,hemi:1.54,cloud:[.91,.72,.54],shadow:[.18,.26,.38]};
 if(key==='polar')return {...base,sun:arcticSolar(68.2,-23.44,12),top:[.013,.036,.101],horizon:[.27,.19,.24],fog:[.20,.26,.34],sunColor:0xffbb94,light:0,hemi:.90,cloud:[.50,.44,.51],shadow:[.095,.15,.27],water:[.011,.044,.076]};
 return {...base,sun:arcticSolar(68.2,0,18.60),top:[.007,.024,.078],horizon:[.28,.16,.21],fog:[.20,.26,.34],sunColor:0xffbbaa,light:0,hemi:.70,cloud:[.48,.35,.44],shadow:[.085,.12,.24],water:[.009,.029,.064]};
}
const WEATHER={maritime:{cloud:.68,wet:.66,snow:0,rain:.31,haze:.000077,bias:-.095,light:.69},clear:{cloud:0,wet:0,snow:0,rain:0,haze:0,bias:0,light:1},overcast:{cloud:.83,wet:0,snow:0,rain:0,haze:.000075,bias:-.12,light:.60},rain:{cloud:.93,wet:.85,snow:0,rain:.90,haze:.00018,bias:-.16,light:.42},snow:{cloud:.85,wet:.10,snow:.72,rain:0,haze:.00013,bias:-.11,light:.65},storm:{cloud:1,wet:1,snow:0,rain:1,haze:.00132,bias:-.32,light:.12}};
function makePrecipitation(scene,shared,snow){
 const n=snow?1250:6600;let geo,obj;
 if(snow){const positions=new Float32Array(n*3),seeds=new Float32Array(n*3),end=new Float32Array(n);for(let i=0;i<n;i++){seeds[i*3]=hash3(i,31,77);seeds[i*3+1]=hash3(i,53,167);seeds[i*3+2]=hash3(i,113,43);}geo=new T.BufferGeometry();geo.setAttribute('position',new T.BufferAttribute(positions,3));geo.setAttribute('seed',new T.BufferAttribute(seeds,3));geo.setAttribute('endPoint',new T.BufferAttribute(end,1));geo.setDrawRange(0,0);obj=new T.Points(geo,new T.ShaderMaterial({uniforms:shared,vertexShader:precipitationVertex,fragmentShader:snowFragment,transparent:true,depthWrite:false}));}
 else{const seeds=new Float32Array(n*3);for(let i=0;i<n;i++){seeds[i*3]=hash3(i,31,77);seeds[i*3+1]=hash3(i,53,167);seeds[i*3+2]=hash3(i,113,43);}geo=new T.InstancedBufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute([-1,0,0,1,0,0,1,1,0,-1,1,0],3));geo.setIndex([0,1,2,0,2,3]);geo.setAttribute('seed',new T.InstancedBufferAttribute(seeds,3));geo.instanceCount=0;obj=new T.Mesh(geo,new T.ShaderMaterial({uniforms:shared,vertexShader:rainStreakVertex,fragmentShader:rainFragment,transparent:true,depthWrite:false,side:T.DoubleSide}));obj.name='Camera-relative rain exposure streaks';}
 obj.frustumCulled=false;obj.visible=false;obj.renderOrder=8;scene.add(obj);return obj;
}
function weatherPalette(p,w,night){
 if(!w.cloud)return p;
 const g=night?.058:1,gray=(a,b,t)=>a.map((x,i)=>mix(x,b[i]*g,t));
 return {...p,top:gray(p.top,[.10,.14,.21],w.cloud*.34),horizon:gray(p.horizon,[.25,.29,.36],w.cloud*.48),fog:gray(p.fog,[.30,.36,.42],w.cloud*.42),cloud:gray(p.cloud,[.62,.67,.74],w.cloud*.61),shadow:gray(p.shadow,[.095,.13,.18],w.cloud*.65),water:gray(p.water,[.017,.043,.054],w.cloud*.46),light:p.light*w.light,hemi:p.hemi*(.70+w.light*.24),sunColor:night?0x98bff0:0xe1e5e9};
}

const vec=a=>new T.Vector3(...a),clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),mix=(a,b,t)=>a+(b-a)*t,fract=x=>x-Math.floor(x);
function hash3(x,y,z){let a=Math.imul(x,73856093)^Math.imul(y,19349663)^Math.imul(z,83492791)^0x6c8e9cf5;a=Math.imul(a^(a>>>16),0x45d9f3b);return((a^(a>>>16))>>>0)/4294967295}
function tileNoise(x,y,z,f){
 x*=f;y*=f;z*=f;let a=Math.floor(x),b=Math.floor(y),c=Math.floor(z),i=fract(x),j=fract(y),k=fract(z);
 i=i*i*(3-2*i);j=j*j*(3-2*j);k=k*k*(3-2*k);const h=(x,y,z)=>hash3((x+f)%f,(y+f)%f,(z+f)%f);
 let v0=mix(mix(h(a,b,c),h(a+1,b,c),i),mix(h(a,b+1,c),h(a+1,b+1,c),i),j),v1=mix(mix(h(a,b,c+1),h(a+1,b,c+1),i),mix(h(a,b+1,c+1),h(a+1,b+1,c+1),i),j);
 return mix(v0,v1,k);
}
function makeCloudNoise(){
 const n=32,data=new Uint8Array(n*n*n);let i=0;
 for(let z=0;z<n;z++)for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const u=x/n,v=y/n,w=z/n;data[i++]=Math.round(255*(.57*tileNoise(u,v,w,4)+.29*tileNoise(u,v,w,8)+.14*tileNoise(u,v,w,16)));
 }
 const t=new T.Data3DTexture(data,n,n,n);t.format=T.RedFormat;t.type=T.UnsignedByteType;t.wrapS=t.wrapT=t.wrapR=T.RepeatWrapping;t.minFilter=t.magFilter=T.LinearFilter;t.unpackAlignment=1;t.needsUpdate=true;return t;
}
// JS equivalent of the broad density field: fog/particles activate only inside actual cloud
// coverage. Earlier code applied the entire altitude slab's fog even in clear gaps.
function hash2(x,y){x=fract(x*123.34);y=fract(y*456.21);let n=x*(x+45.32)+y*(y+45.32);return fract((x+n)*(y+n))}
function n2JS(x,y){let a=Math.floor(x),b=Math.floor(y),u=fract(x),v=fract(y);u=u*u*(3-2*u);v=v*v*(3-2*v);return mix(mix(hash2(a,b),hash2(a+1,b),u),mix(hash2(a,b+1),hash2(a+1,b+1),u),v)}
function localCloud(p,time,high,bias,cloud){
 if(p.y>=1250&&p.y<=2300){const x=p.x*.00038+time*.0014+p.y*.00023,z=p.z*.00038-time*.0008-p.y*.00012,h=n2JS(x*.64+40.4,z*.64+17.9),n=.59*n2JS(x,z)+.30*n2JS(x*2.23+14.7,z*2.23+14.7)+.11*n2JS(x*4.43-9.7,z*4.43-9.7),top=1770+500*n2JS(x*.31+7.2,z*.31+7.2);return .50*smooth(.52+bias*.75,.73+bias*.75,h)*smooth(.44,.74,n+.12*(h-.5))*smooth(1260,1500,p.y)*(1-smooth(top-270,top,p.y));}

 const x=p.x*.00105+time*.0024+(p.y-655)*.00073,z=p.z*.00105-time*.0015-(p.y-655)*.00042;
 const variation=n2JS(x*.29+11.7,z*.29+11.7),shell=smooth(475+83*variation,576+31*variation,p.y)*(1-smooth(711+40*variation,845,p.y));
 if(shell<.001)return 0;
 const a=high?x+n2JS(x*.43+6.2,z*.43+6.2)*.8:x,b=high?z+n2JS(x*.51+19.2,z*.51+19.2)*.8:z;
 const n=.56*n2JS(a,b)+.29*n2JS(a*2.08+17.2,b*2.08+17.2)+.15*n2JS(a*4.13+8.2,b*4.13+14.7)+.19*(variation-.45);
 const cover=smooth(.42+bias,.55+bias,n2JS(x*.34+33,z*.34+27));
 return shell*Math.max(cover*smooth(.43,.68,n),smooth(.80,.99,cloud)*(.20+.39*(n-.19*(variation-.45))+.09*variation));
}
function linearSRGB(c){c=clamp(c);return c<=.0031308?12.92*c:1.055*Math.pow(c,1/2.4)-.055}
function paletteEnvironment(p,alt=0){
 // Linear HDR radiance texture; the visible sky and reflected sky share the same function.
 // Do not put the full solar disc in PMREM: directional sunlight already contributes it.
 const width=128,height=64,data=new Uint16Array(width*height*4),sun=vec(p.sun).normalize().toArray();let i=0;
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const lat=Math.PI*((y+.5)/height-.5),phi=2*Math.PI*((x+.5)/width-.5),dy=Math.sin(lat),xz=Math.cos(lat),d=[xz*Math.cos(phi),dy,xz*Math.sin(phi)];
  let rgb=skyRadiance({d,horizon:p.horizon,zenith:p.top,sun,scatter:p.scatter??.63,altitude:alt});
  if(dy<-.03){const ground=smooth(-.76,-.03,dy);rgb=rgb.map((v,j)=>mix(p.water[j]*1.9,v,ground))}
  for(const v of rgb)data[i++]=T.DataUtils.toHalfFloat(Math.min(8,Math.max(0,v)));data[i++]=T.DataUtils.toHalfFloat(1);
 }
 const tex=new T.DataTexture(data,width,height,T.RGBAFormat,T.HalfFloatType);tex.colorSpace=T.LinearSRGBColorSpace;tex.mapping=T.EquirectangularReflectionMapping;tex.minFilter=tex.magFilter=T.LinearFilter;tex.needsUpdate=true;return tex;
}
export class Atmosphere{
constructor(scene){
 this.scene=scene;let p=PAL.golden;
 this.u={uSun:{value:vec(p.sun).normalize()},uZenith:{value:vec(p.top)},uHorizon:{value:vec(p.horizon)},uCloud:{value:vec(p.cloud)},uShadow:{value:vec(p.shadow)},uWater:{value:vec(p.water)},uTime:{value:0},uScatter:{value:.7},uSteps:{value:7},uShadowSteps:{value:1},uWaterDetail:{value:0},uHazeDensity:{value:.000048},uCloudNoise:{value:makeCloudNoise()},uInvProjection:{value:new T.Matrix4()},uCameraWorld:{value:new T.Matrix4()},uCloudVP:{value:new T.Matrix4()},uLocalFogCloud:{value:0},uCloudCoverBias:{value:.04},uWetness:{value:0},uSnowCover:{value:0},uRainRate:{value:0},uWeatherCloud:{value:0},uStormFlash:{value:0},uSkyDetail:{value:0},uGeoWater:{value:0},uLakeSurface:{value:0},uAurora:{value:0},uGeoCS:{value:new T.Vector2(1,0)},uLocalTerrain:{value:null},uLocalInfo:{value:new T.Vector4(0,0,16000,0)}};
 const marine=makeCoastalWaterUniforms(),bathy=makeBathymetryUniforms();Object.assign(this.u,marine.uniforms,bathy.uniforms,{uRainbowAmount:{value:0},uShaftEnable:{value:1}});this.marineStats={...marine.stats,bathymetry:bathy.stats};this.localData=new Uint8Array(96*96*4);let tile=new T.DataTexture(this.localData,96,96,T.RGBAFormat,T.UnsignedByteType);tile.minFilter=tile.magFilter=T.LinearFilter;tile.needsUpdate=true;this.u.uLocalTerrain.value=tile;this.localJob=null;this.localCenter=null;this.localFade=0;
 this.sky=new T.Mesh(new T.SphereGeometry(50000,32,18),new T.ShaderMaterial({uniforms:this.u,vertexShader:skyVert,fragmentShader:skyFrag,side:T.BackSide,depthWrite:false}));this.sky.renderOrder=10;this.sky.frustumCulled=false;scene.add(this.sky);
 this.u.uSurfaceSky={value:new T.Vector3()};this.u.uSurfaceGround={value:new T.Vector3()};this.u.uSurfaceSunColor={value:new T.Color(0)};this.u.uSurfaceSunPower={value:0};this.seaGrid=createSeaGrid(T);this.seaCoverage=createSeaCoverage(T);this.water=new T.Mesh(this.seaGrid.geometry,new T.ShaderMaterial({uniforms:this.u,vertexShader:worldVert,fragmentShader:waterFrag,side:T.DoubleSide}));this.water.rotation.x=-Math.PI/2;scene.add(this.water);
 this.cloudEntry=new T.PlaneGeometry(92000,92000);this.cloudEntry.rotateX(-Math.PI/2);this.cloudInterior=new T.SphereGeometry(33000,24,14);
 let quad=(frag,layer=0)=>new T.Mesh(this.cloudEntry,new T.ShaderMaterial({uniforms:{...this.u,uCloudLayer:{value:layer}},vertexShader:cloudVert,fragmentShader:frag,side:T.DoubleSide,transparent:true,depthWrite:false,depthTest:true}));
 this.volume=quad(cloudFrag);this.simple=quad(simpleFrag);for(let c of[this.volume,this.simple]){c.renderOrder=3;c.frustumCulled=false;scene.add(c)}
 // Keep the historical fields public for diagnostics. One ray interval now covers BOTH
 // upper and lower cloud directions without seam or overlapping transparent layers.
 this.volume2=quad(cloudFrag,1);this.simple2=quad(simpleFrag,1);for(const c of [this.volume2,this.simple2]){c.renderOrder=2;c.frustumCulled=false;c.visible=false;scene.add(c)}
 let n=1500,positions=new Float32Array(n*3),seeds=new Float32Array(n*3);for(let i=0;i<n;i++){seeds[i*3]=noise(i*.73,17.2);seeds[i*3+1]=noise(i*.43,83.2);seeds[i*3+2]=noise(i*.93,187.4)}let geo=new T.BufferGeometry();geo.setAttribute('position',new T.BufferAttribute(positions,3));geo.setAttribute('seed',new T.BufferAttribute(seeds,3));let pu={uTime:this.u.uTime,uSun:this.u.uSun,uCamera:{value:new T.Vector3()},uDensity:{value:0},uPixelRatio:{value:1}};this.particles=new T.Points(geo,new T.ShaderMaterial({uniforms:pu,vertexShader:pv,fragmentShader:pf,transparent:true,depthWrite:false}));this.particles.frustumCulled=false;this.particles.renderOrder=6;scene.add(this.particles);const shared={uTime:this.u.uTime,uLocalTerrain:this.u.uLocalTerrain,uLocalInfo:this.u.uLocalInfo,uPrecipCamera:{value:new T.Vector3()},uPrecipAmount:{value:0},uSnow:{value:0},uPixelRatio:{value:1},uObserverVelocity:{value:new T.Vector3()},uDownpour:{value:0},uRainOffset:{value:new T.Vector3()},uRainWind:{value:new T.Vector3()},uRainShutter:{value:.024},uPrecipViewport:{value:new T.Vector2(1,1)},uRainColor:this.u.uHorizon};this.rain=makePrecipitation(scene,shared,false);this.snow=makePrecipitation(scene,{...shared,uSnow:{value:1}},true);this.precipUniforms=shared;this.precipCount=0;this.rainStreakStats={observerSpeed:0,relativeSpeed:18.4,shutter:.024};
 scene.fog=new T.FogExp2(0xa4a4a0,.000048);this.hemi=new T.HemisphereLight(0xc2d8ed,0x766657,1.35);this.sun=new T.DirectionalLight(0xffbc76,2.1);this.fill=new T.DirectionalLight(0xfdf1dc,.68);this.fill.position.set(1200,2400,3200);scene.add(this.hemi,this.sun,this.fill);this.environments=new Map();this.mist=installValleyMist(scene,this);this.apply('golden');
}
apply(light,weather='clear',region='default'){let arctic=region==='lofoten',key=arctic&&light==='polar'?'polar':PAL[light]?light:'golden',mode=WEATHER[weather]?weather:'clear',w=WEATHER[mode],base=PAL[key==='polar'?'dusk':key],clear=arctic?arcticPalette(base,key):base,p=weatherPalette(clear,w,key==='night');this.clearPalette=clear;this.region=arctic?'lofoten':'default';this.u.uGeoWater.value=arctic?1:0;const theta=arctic?.223133453:0,c=Math.cos(theta),sn=Math.sin(theta);this.u.uGeoCS.value.set(c,sn);if(arctic){const [e,y,south]=p.sun;p={...p,sun:[c*e+sn*south,y,-sn*e+c*south]};}this.lightPreset=key;this.auroraTarget=arctic&&key==='night'&&mode==='clear'?1:0;this.u.uAurora.value=this.auroraTarget;this.weather=mode;this.weatherPreset=w;this.baseSun=p.light;this.clearSun=clear.light;this.u.uWetness.value=w.wet;this.u.uSnowCover.value=w.snow;this.u.uRainRate.value=w.rain;this.u.uWeatherCloud.value=w.cloud;this.u.uStormFlash.value=0;this.u.uSun.value.copy(vec(p.sun).normalize());this.u.uZenith.value.copy(vec(p.top));this.u.uHorizon.value.copy(vec(p.horizon));this.u.uCloud.value.copy(vec(p.cloud));this.u.uShadow.value.copy(vec(p.shadow));this.u.uWater.value.copy(vec(p.water));this.scene.fog.color.setRGB(...p.fog);this.sun.color.set(p.sunColor);if(key!=='night'&&p.sun[1]>.005){const tr=sunTransmission(p.sun[1]),max=Math.max(...tr);this.sun.color.multiply(new T.Color(...tr.map(v=>mix(1,v/max,.30))));const atten=mix(.80,1,Math.sqrt(max));this.baseSun*=atten;this.clearSun*=atten;}this.sun.intensity=this.baseSun;alignParallelLight(this.sun,this.u.uSun.value);this.hemi.intensity=p.hemi;this.u.uCloudCoverBias.value=(key==='day'?.095:key==='night'?.075:key==='dusk'?.055:.04)+w.bias;this.hemi.color.set(key==='night'?0x9dbfe9:0xc2d8ed);this.hemi.groundColor.set(key==='night'?0x344155:0x766657);this.fill.intensity=(key==='night'?.035:arctic&&(key==='dusk'||key==='polar')?.17:.68)*(w.cloud?(.45+w.light*.45):1);
 // The same palette and world sun direction drive the material environment at each light preset.
 // At most three small textures cached; no recursive scene renderer or reflection pass.
 this.envPalette={...p,sun:p.sun,scatter:.63};this.envBaseKey=this.region+':'+key+':'+mode;this.envAlt=-1;this.updateSkyEnvironment(0);this.scene.environmentIntensity=(key==='night'?.31:.64)*(w.cloud?(.65+w.light*.30):1);this.baseHemi=this.hemi.intensity;this.baseFill=this.fill.intensity;this.baseEnvironment=this.scene.environmentIntensity;
}
updateSkyEnvironment(y){
 const altitude=y<1800?0:y<5500?2800:y<10500?7500:13000;
 // Hysteresis: only change a retained band after crossing its threshold plus margin.
 if(this.envAlt>=0&&Math.abs(altitude-this.envAlt)<2000)return;
 if(this.envAlt===0&&y<2100||this.envAlt===2800&&y>1500&&y<5900||this.envAlt===7500&&y>5100&&y<11000||this.envAlt===13000&&y>10000)return;
 const k=this.envBaseKey+':'+altitude;
 if(!this.environments.has(k)){if(this.environments.size>=3){const old=this.environments.keys().next().value;this.environments.get(old).dispose();this.environments.delete(old)}this.environments.set(k,paletteEnvironment(this.envPalette,altitude))}
 this.scene.environment=this.environments.get(k);this.envAlt=altitude;
}
weatherInfo(){return {preset:this.weather,region:this.region,light:this.lightPreset,solarAltitude:this.lightPreset==='night'?null:Math.asin(this.u.uSun.value.y)*180/Math.PI,celestialAltitude:Math.asin(this.u.uSun.value.y)*180/Math.PI,aurora:this.u.uAurora.value>0,precipitation:this.rain.visible?'rain':this.snow.visible?'snow':'off',particles:this.precipCount,wetness:this.u.uWetness.value,snowCover:this.u.uSnowCover.value,flash:this.u.uStormFlash.value,drawCalls:this.precipCount?1:0,mist:this.mist.info(),rainStreaks:{...this.rainStreakStats,instances:this.rain.geometry.instanceCount,model:'camera-relative tapered motion exposure quads'},skyRadiance:{model:'shared altitude-aware analytic spectral radiance; linear HDR environment with geometric cloud integration',environmentAltitude:this.envAlt,cloudLayers:[[465,845],[1250,2300]],upperCloudVisible:this.volume2.visible||this.simple2.visible,localCloudDensity:this.u.uLocalFogCloud.value,localOvercast:this.u.uWeatherCloud.value,cloudCoverBias:this.u.uCloudCoverBias.value,hazeDensity:this.u.uHazeDensity.value,cloudTime:this.u.uTime.value,sunIntensity:this.sun.intensity,diffuseSkyIntensity:this.hemi.intensity,environmentIntensity:this.scene.environmentIntensity,visualAtmosphere:'altitude-dependent ambient/direct split',mode:this.volume.visible?'volume':this.simple.visible?'ordered-four-sample':'off'},rainbow:{peakOpacity:this.u.uRainbowAmount.value,depthBlended:true,angularRadius:[40.4,42.2]},marine:this.marineStats};}
updateLocalTerrain(camera,dt,visible){
 if(!visible)return;
 let x=camera.position.x,z=camera.position.z,span=16000;
 if(!this.localJob&&(!this.localCenter||Math.hypot(x-this.localCenter.x,z-this.localCenter.z)>3000)){
   let cx=Math.round(x/1000)*1000,cz=Math.round(z/1000)*1000;this.localJob={cx,cz,minX:cx-span*.5,minZ:cz-span*.5,row:0,data:new Uint8Array(96*96*4)};
 }
 if(this.localJob){
   let job=this.localJob,t0=performance.now();
   // A few rows/frame, at most ~2ms excluding one row, no blocking re-generation.
   do {
     let j=job.row++,i=j*96*4,wz=job.minZ+span*j/95;
     for(let a=0;a<96;a++){let wx=job.minX+span*a/95,h=terrainHeight(wx,wz),m=this.region==='lofoten'?mappedSurface(wx,wz).kind:0;job.data[i++]=Math.round(255*clamp((h+180)/3000));job.data[i++]=Math.round(255*clamp(-h/180));job.data[i++]=(m===1||(m===0&&h>2))?255:0;job.data[i++]=255}
   }while(job.row<96&&performance.now()-t0<1.65);
   if(job.row===96){
     // Two-pass chamfer distance-to-dry-land; 96² fixed-size field, no extra texture.
     // One cell is about 168m at this local resolution, so this is a coast-proximity
     // aesthetic cue, never a bathymetric measurement or a precision shoal map.
     const n=96,d=new Float32Array(n*n);for(let j=0;j<d.length;j++)d[j]=job.data[j*4+2]>127?0:99;
     for(let y=0;y<n;y++)for(let x=0;x<n;x++){let k=y*n+x,v=d[k];if(x)v=Math.min(v,d[k-1]+1);if(y)v=Math.min(v,d[k-n]+1);if(x&&y)v=Math.min(v,d[k-n-1]+1.414);if(x+1<n&&y)v=Math.min(v,d[k-n+1]+1.414);d[k]=v;}
     for(let y=n-1;y>=0;y--)for(let x=n-1;x>=0;x--){let k=y*n+x,v=d[k];if(x+1<n)v=Math.min(v,d[k+1]+1);if(y+1<n)v=Math.min(v,d[k+n]+1);if(x+1<n&&y+1<n)v=Math.min(v,d[k+n+1]+1.414);if(x&&y+1<n)v=Math.min(v,d[k+n-1]+1.414);d[k]=v;job.data[k*4+2]=Math.round(255*(1-smooth(0,6,v)));}
     this.u.uLocalTerrain.value.image.data=job.data;this.u.uLocalTerrain.value.needsUpdate=true;this.u.uLocalInfo.value.set(job.minX,job.minZ,span,0);this.localCenter={x:job.cx,z:job.cz};this.localJob=null;this.localFade=0;
   }
 }
 if(this.localCenter){this.localFade=Math.min(1,this.localFade+Math.max(.018,dt)*1.9);this.u.uLocalInfo.value.w=this.localFade}
}
update(f,camera,dt,detail,atmosphere,dpr,mistQuality='auto'){
 this.u.uTime.value=Number.isFinite(f.time)?f.time:this.u.uTime.value+dt;this.u.uWaterDetail.value=detail==='high'?1:detail==='medium'?.46:0;this.sky.position.copy(camera.position);this.water.position.set(f.x,0,f.z);
 let high=detail==='high'&&atmosphere!=='off',cinema=high&&atmosphere==='high';
 const cy=camera.position.y,inside=cy>=465&&cy<=845;this.updateSkyEnvironment(cy);
 const q=camera.quaternion,elev=Math.asin(clamp(2*(q.x*q.w-q.y*q.z),-1,1)),halfDiag=Math.atan(Math.tan(camera.fov*Math.PI/360)/Math.max(.01,camera.zoom||1)*Math.hypot(1,camera.aspect)),canUp=elev+halfDiag>-.003,canDown=elev-halfDiag<.003,visible=inside||(cy>=845?canDown:canUp);
 this.water.visible=cy<=.3||canDown;if(this.water.visible)this.seaGrid.updateHalf(this.seaCoverage(camera,f.x,f.z));this.volume.visible=high&&visible;this.simple.visible=!high&&atmosphere!=='off'&&visible;const upperInside=cy>=1250&&cy<=2300,upperVisible=upperInside||(cy>=2300?canDown:canUp);
 this.volume2.visible=high&&upperVisible;this.simple2.visible=!high&&atmosphere!=='off'&&upperVisible;this.volume.renderOrder=this.simple.renderOrder=cy<1250?3:2;this.volume2.renderOrder=this.simple2.renderOrder=cy<1250?2:3;
 const w=this.weather==='maritime'&&f.maritimeWeather?f.maritimeWeather:(this.weatherPreset||WEATHER.clear);
 const breaking=clamp(w.breaks||0),aboveLower=smooth(750,1150,cy),aboveUpper=smooth(1900,2450,cy);
 const localOvercast=clamp(w.cloud*(1-.75*aboveLower)*(1-.90*aboveUpper));
 const daylight=this.lightPreset==='day',golden=this.lightPreset==='golden',readableDaylight=daylight||golden;
 const palette=weatherPalette(this.clearPalette,{...w,cloud:localOvercast},this.lightPreset==='night');
 if(daylight){
   palette.top= this.clearPalette.top.map((v,i)=>mix(v,[.12,.17,.23][i],localOvercast*.25));
   palette.horizon=this.clearPalette.horizon.map((v,i)=>mix(v,[.34,.40,.48][i],localOvercast*.36));
   palette.fog=this.clearPalette.fog.map((v,i)=>mix(v,[.35,.42,.49][i],localOvercast*.36));
   palette.cloud=this.clearPalette.cloud.map((v,i)=>mix(v,[.76,.81,.87][i],localOvercast*.62));
   palette.shadow=this.clearPalette.shadow.map((v,i)=>mix(v,[.16,.22,.30][i],localOvercast*.62));
 }else if(golden){
   // Warm sun and cloud tops remain. Diffuse overcast dawn light is more
   // neutral and sufficiently luminous to read paved ground/flight deck.
   palette.top=this.clearPalette.top.map((v,i)=>mix(v,[.10,.14,.21][i],localOvercast*.24));
   palette.horizon=this.clearPalette.horizon.map((v,i)=>mix(v,[.40,.37,.35][i],localOvercast*.47));
   palette.fog=this.clearPalette.fog.map((v,i)=>mix(v,[.34,.38,.44][i],localOvercast*.35));
   palette.cloud=this.clearPalette.cloud.map((v,i)=>mix(v,[.77,.75,.71][i],localOvercast*.66));
   palette.shadow=this.clearPalette.shadow.map((v,i)=>mix(v,[.19,.24,.30][i],localOvercast*.55));
 }
 // A squall absorbs the beam and scatters the remaining sky light.
 // Retain the warmer horizon at sunset and the dark adaptation at night.
 const squall=this.weather==='storm'?localOvercast:0;
 if(squall>0){
  const energy=daylight?1:golden?.73:this.lightPreset==='night'?.052:.43;
  for(const [name,tint] of Object.entries({
   top:[.052,.081,.112],horizon:[.22,.27,.31],fog:[.20,.25,.29],
   cloud:[.45,.52,.60],shadow:[.048,.073,.106],water:[.014,.037,.050]
  }))palette[name]=palette[name].map((c,i)=>mix(c,tint[i]*energy,.91*squall));
 }
 this.u.uZenith.value.set(...palette.top);this.u.uHorizon.value.set(...palette.horizon);this.u.uCloud.value.set(...palette.cloud);this.u.uShadow.value.set(...palette.shadow);this.u.uWater.value.set(...palette.water);this.scene.fog.color.setRGB(...palette.fog);
 this.u.uWetness.value=w.wet;this.u.uRainRate.value=w.rain;this.u.uWeatherCloud.value=localOvercast;
 // The same deterministic maritime breaks that remove rain also open gaps
 // in the geometric cloud field. No random preset swaps or sudden clearing.
 this.u.uCloudCoverBias.value=(this.lightPreset==='day'?.095:this.lightPreset==='night'?.075:this.lightPreset==='dusk'?.055:.04)+w.bias+.20*breaking+.14*(1-smooth(0,.30,w.cloud));
 // Weather attenuation and true lunar phase/rise-set are independent.
 // Never overwrite the celestial factor with the constant night preset.
 this.baseSun=this.clearSun*mix(w.light,1,aboveLower*.78+aboveUpper*.22)*(this.lightPreset==='night'?(this.lunarDirectFactor??0):1);
 // Redistribution: the direct solar term remains dim in rain/overcast, but
 // cloud scattering forms a broad neutral diffuse sky rather than black
 // shadows. Three's existing SH probe carries this radiance (no extra lights,
 // render passes, material emissive edits, or indiscriminate exposure gain).
 this.baseHemi=this.clearPalette.hemi*(readableDaylight?1+(golden?.22:.20)*localOvercast:(.85+.15*mix(w.light,1,aboveLower)));
 this.baseFill=(this.lightPreset==='night'?.035:this.region==='lofoten'&&(this.lightPreset==='dusk'||this.lightPreset==='polar')?.17:readableDaylight?.76:.68)*mix(readableDaylight?.80+.20*w.light:.48+.52*w.light,1,aboveLower);
 this.baseEnvironment=readableDaylight?.68+.08*localOvercast:(this.lightPreset==='night'?.31:.64)*mix(.65+.35*w.light,1,aboveLower);
 this.baseHemi*=1-.34*squall;this.baseEnvironment*=1-.40*squall;this.baseFill*=1-.35*squall;
 this.u.uSkyDetail.value=high?1:0;this.u.uShaftEnable.value=atmosphere!=='off'&&new URLSearchParams(globalThis.location?.search||'').get('cloudShafts')!=='off'?1:0;this.u.uAurora.value=atmosphere==='off'?0:(this.auroraTarget||0)*(detail==='high'?1:.72);this.u.uScatter.value=(atmosphere==='off'?.25:.63)*(1.-localOvercast*.28);
 const local=atmosphere==='off'?0:localCloud(camera.position,this.u.uTime.value,high,this.u.uCloudCoverBias.value,localOvercast),inCloud=smooth(.045,.62,local);
 this.u.uLocalFogCloud.value=inCloud;let weatherFog=w.haze*(readableDaylight?mix(.19,.41,smooth(0,.80,w.rain)): .56)*(1.-smooth(650,1800,cy))*(.89+.11*Math.sin(this.u.uTime.value*.091+camera.position.x*.0007+camera.position.z*.0005));
 this.scene.fog.density=(daylight?(high?.000015:.000013):golden?(high?.000018:.000016):(high?.000021:.000019))+.00105*inCloud+weatherFog;
 this.u.uHazeDensity.value=(daylight?(high?.000017:.000015):golden?(high?.000020:.000018):(high?.000023:.000021))+.00125*inCloud+weatherFog;
 // Gentle distant glow once per 47 seconds at most, only in explicitly selected storm.
 const flashT=this.u.uTime.value%47,flash=this.weather==='storm'?smooth(24,24.65,flashT)*(1.-smooth(24.65,26.4,flashT))*.38:0;this.u.uStormFlash.value=flash;const mistDetail=['low','medium','high'].includes(mistQuality)?mistQuality:detail;const vm=this.mist.update(camera,dt,mistDetail,atmosphere!=='off'&&this.region==='lofoten',this.weather,this.lightPreset);this.cloudAdapt=mix(this.cloudAdapt??inCloud,inCloud,1-Math.exp(-Math.max(0,dt)/(inCloud>(this.cloudAdapt??0)?1.35:2.7)));const dim=1-(1-vm.adapted)*(1-.82*this.cloudAdapt);this.mistExposure=1.02+.10*dim;this.sun.intensity=this.baseSun*(1-.52*dim)+flash*.45;this.hemi.intensity=this.baseHemi*(1-.20*Math.round(dim*20)/20);this.fill.intensity=this.baseFill*(1-.28*Math.round(dim*20)/20);this.scene.environmentIntensity=this.baseEnvironment*(1-.22*dim);
 const precipLayer=(1.-smooth(w.snow?950:790,w.snow?1300:1050,cy)),amt=precipLayer*Math.max(w.rain,w.snow>.001?.80:0)*(atmosphere==='off'?0:1);this.rain.visible=amt>.025&&w.rain>.001;this.snow.visible=amt>.025&&w.snow>.001;let count=this.rain.visible?(this.weather==='storm'?(high?6600:3600):(high?2900:1400)):this.snow.visible?(detail==='high'?1250:440):0;this.precipCount=count;this.rain.geometry.instanceCount=this.rain.visible?count:0;this.snow.geometry.setDrawRange(0,this.snow.visible?count:0);this.precipUniforms.uPrecipCamera.value.copy(camera.position);this.precipUniforms.uPrecipAmount.value=amt;this.precipUniforms.uPixelRatio.value=dpr;
 const motion=rainMotion(f,this.weather,f.rainWind??w.wind,this.rainMotion,this.u.uTime.value);
 this.rainMotion=motion;
 const {wx,wy,wz,vx,vy,vz}=motion;
 this.precipUniforms.uObserverVelocity.value.set(vx,vy,vz);
 this.precipUniforms.uDownpour.value=this.weather==='storm'?1:0;
 this.precipUniforms.uRainWind.value.set(wx,wy,wz);
 this.precipUniforms.uRainOffset.value.set(motion.x,motion.y,motion.z);
 this.precipUniforms.uRainShutter.value=this.weather==='storm'?.061:high?.036:.032;
 this.precipUniforms.uPrecipViewport.value.set(Math.max(1,(globalThis.innerWidth||1)*dpr),Math.max(1,(globalThis.innerHeight||1)*dpr));
 this.rainStreakStats={observerSpeed:Math.hypot(vx,vy,vz),relativeSpeed:Math.hypot(wx-vx,wy-8-vy,wz-vz),shutter:this.precipUniforms.uRainShutter.value};
 // Primary rainbow needs rain AND a representative low/moderate direct sun; storm, night and snow do not permit it. Peak optical opacity bounded at .28.
 this.u.uRainbowAmount.value=this.weather==='rain'&&this.lightPreset!=='night'&&atmosphere!=='off'? .065*smooth(.006,.06,this.u.uSun.value.y)*(1.-smooth(.64,.84,this.u.uSun.value.y)):0;
 this.u.uSteps.value=cinema?10:7;this.u.uShadowSteps.value=cinema?2:1;
 if(this.volume.visible||this.simple.visible){
   // At the outside of the volume, the real entry plane depth naturally rejects
   // terrain in front. Inside, a far sphere draws only the unobstructed sky;
   // near terrain/cloud intersection comes from continuous local density fog.
   // These are persistent geometries and one draw, not a second full-screen pass.
   const mesh=this.volume.visible?this.volume:this.simple;mesh.geometry=inside?this.cloudInterior:this.cloudEntry;mesh.position.set(camera.position.x,inside?cy:cy<=465?465:845,camera.position.z);
 }
 if(this.volume2.visible||this.simple2.visible){const mesh=this.volume2.visible?this.volume2:this.simple2;mesh.geometry=upperInside?this.cloudInterior:this.cloudEntry;mesh.position.set(camera.position.x,upperInside?cy:cy<=1250?1250:2300,camera.position.z);}
 this.updateLocalTerrain(camera,dt,this.water.visible||this.volume.visible||this.simple.visible||this.rain.visible||this.snow.visible);
 this.particles.visible=high&&inCloud>.12&&!this.rain.visible&&!this.snow.visible;let u=this.particles.material.uniforms;u.uCamera.value.copy(camera.position);u.uPixelRatio.value=dpr;u.uDensity.value=high?.12*inCloud:0;
 }
}
