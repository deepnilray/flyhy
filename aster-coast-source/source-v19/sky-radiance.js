// Independent bounded atmosphere approximation. CPU and GLSL implement the same
// radiance equations; palette is an artistic boundary condition, not measured weather.
// Ground-level palette stays close to V18. Altitude changes the optical air mass,
// horizon depression and spectral extinction; no expensive texture lookups per ray.
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v)),mix=(a,b,t)=>a+(b-a)*t;
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t)};
const sum=(a,b)=>a.map((v,i)=>v+b[i]),scale=(a,t)=>a.map(v=>v*t),lerp=(a,b,t)=>a.map((v,i)=>mix(v,b[i],t));
export function skyRadiance({d,horizon,zenith,sun,scatter=.74,altitude=0}){
 const h=clamp(altitude,0,16000),dip=Math.sqrt(2*h/6371000),y=clamp(d[1]+dip,0,1),mu=clamp(d[0]*sun[0]+d[1]*sun[1]+d[2]*sun[2],-1,1),s=Math.max(mu,0);
 const dusk=1-smooth(.18,.55,sun[1]),zen=smooth(-.055,.56,d[1]+dip),thin=Math.exp(-h/8200),aerosol=Math.exp(-h/1600);
 if(Math.max(...horizon)<.06)return sum(sum(lerp(horizon,zenith,zen),scale([.004,.007,.012],s**18)),scale([.014,.020,.029],s**350));
 const sunward=smooth(-.65,.85,mu),antipode=lerp(horizon,[.15,.23,.35],dusk*(1-sunward)*.73);
 let a=lerp(antipode,zenith,zen);
 // Thin upper-air palette darkens and saturates naturally as column mass falls.
 a=a.map((v,i)=>v*mix(1, [0.46,.60,.79][i],(1-thin)*zen*.82));
 const od=1-Math.exp(-.16/(.095+y)),ray=.75*(1+mu*mu),g=.76,mie=(1-g*g)/Math.pow(Math.max(.055,1+g*g-2*g*mu),1.5);
 const solar=lerp([.83,.95,1],[1,.46,.19],dusk);
 a=sum(a,scale(solar,(.025*s**7*(1-.5*y)+.28*s**110)*mix(.65,1,aerosol)));
 a=sum(a,scale(sum(scale([.20,.48,1],.095*ray*thin),scale(solar,mie*.012*aerosol)),scatter*od));
 const anti=smooth(.26,.92,-mu),earthShadow=smooth(-.055,.13,-sun[1]),belt=(d[1]+dip-(.08+earthShadow*.075))*11;
 a=sum(a,scale([.060,.020,.030],dusk*anti*Math.exp(-belt*belt)*thin));
 a=scale(a,1-.20*dusk*anti*earthShadow*(1-smooth(-.02,.08+earthShadow*.045,d[1]+dip)));
 a=sum(a,scale([.008,.012,.019],scatter*od*(.5+.5*y)*thin));
 const oz=(1-smooth(-.16,.04,sun[1]))*zen;
 return a.map((v,i)=>Math.max(0,v*mix(1,[.76,.92,1.10][i],oz*.48)));
}
export function sunTransmission(elevation,altitude=0){
 // Spherical air-mass approximation, capped near the horizon. Relative optical
 // extinction is applied softly to the existing day/golden intensity and hue.
 const y=Math.max(.001,elevation),deg=Math.asin(y)*180/Math.PI;
 const mass=1/(y+.50572*Math.pow(deg+6.07995,-1.6364));
 const molecular=Math.exp(-Math.max(0,altitude)/8200),aerosol=Math.exp(-Math.max(0,altitude)/1600);
 return [0.038,0.079,0.154].map((k,i)=>Math.exp(-mass*(k*molecular+[.026,.038,.057][i]*aerosol)));
}
// Relative direct-sun chromaticity from one spectral transmission law.
 // Near-neutral incident sunlight, then wavelength-dependent atmospheric
 // transmission at the actual solar elevation. Normalize only chromaticity:
 // the established direct-light energy controls stay independent.
export function solarChromaticity(elevation){
 const tr=sunTransmission(clamp(elevation)),rgb=tr.map((v,i)=>v*[1,.965,.91][i]);
 const l=rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722;
 return rgb.map(v=>v/Math.max(1e-10,l));
}
export const ASTER_AIR_GLSL=`
vec3 asterAirColor(vec3 d,vec3 horizon,vec3 zenith,vec3 sun,float scatter){
 float h=clamp(cameraPosition.y,0.,16000.);
 float dip=sqrt(2.*h/6371000.);
 float y=clamp(d.y+dip,0.,1.),mu=clamp(dot(d,sun),-1.,1.),s=max(mu,0.);
 float dusk=1.-smoothstep(.18,.55,sun.y),zen=smoothstep(-.055,.56,d.y+dip);
 float thin=exp(-h/8200.),aerosol=exp(-h/1600.);
 if(max(max(horizon.r,horizon.g),horizon.b)<.06)return mix(horizon,zenith,zen)+vec3(.004,.007,.012)*pow(s,18.)+vec3(.014,.020,.029)*pow(s,350.);
 float sunward=smoothstep(-.65,.85,mu);
 vec3 antipode=mix(horizon,vec3(.15,.23,.35),dusk*(1.-sunward)*.73);
 vec3 air=mix(antipode,zenith,zen)*mix(vec3(1.),vec3(.46,.60,.79),(1.-thin)*zen*.82);
 float od=1.-exp(-.16/(.095+y)),rayleigh=.75*(1.+mu*mu),g=.76,mie=(1.-g*g)/pow(max(.055,1.+g*g-2.*g*mu),1.5);
 vec3 solar=mix(vec3(.83,.95,1.),vec3(1.,.46,.19),dusk);
 air+=solar*(.025*pow(s,7.)*(1.-.5*y)+.28*pow(s,110.))*mix(.65,1.,aerosol);
 air+=scatter*od*(vec3(.20,.48,1.)*.095*rayleigh*thin+solar*mie*.012*aerosol);
 float anti=smoothstep(.26,.92,-mu),earthShadow=smoothstep(-.055,.13,-sun.y),belt=(d.y+dip-(.08+earthShadow*.075))*11.;
 air+=dusk*vec3(.060,.020,.030)*anti*exp(-belt*belt)*thin;
 air*=1.-.20*dusk*anti*earthShadow*(1.-smoothstep(-.02,.08+earthShadow*.045,d.y+dip));
 air+=scatter*od*vec3(.008,.012,.019)*(.5+.5*y)*thin;
 float oz=(1.-smoothstep(-.16,.04,sun.y))*zen;
 return max(vec3(0.),air*mix(vec3(1.),vec3(.76,.92,1.10),oz*.48));
}
`;
