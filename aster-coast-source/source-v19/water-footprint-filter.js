// Optional water shading antialiasing. Geographic source geometry, coast
// distances, wave normals, reflection maps, samplers and quality tiers are
// untouched. Only otherwise-unfiltered subpixel shading is integrated.
// Original GLSL preserved byte-for-byte when disabled.
export function applyWaterFootprintFilter(base,enabled=false){
 if(!enabled)return base;
 let s=base;const one=(a,b)=>{const i=s.indexOf(a);if(i<0||s.indexOf(a,i+a.length)>=0)throw Error('Water footprint shader anchor changed: '+a.slice(0,80));s=s.slice(0,i)+b+s.slice(i+a.length);};
 one('float asterBand(float phase)',`
 // Area-equivalent pixel footprint keeps detail along a narrow perspective
 // axis. Values sampled below half a noise cell are exactly unchanged.
 float asterCoverage(float value,float cells,float mean){return mix(value,mean,smoothstep(.5,2.5,cells));}
 // Analytic antiderivative of the original cubic smoothstep. Box integration
 // widens only unresolved foam shading; the actual mapped shoreline stays put.
 float asterEdgeIntegral(float x,float a,float b){float t=clamp((x-a)/(b-a),0.,1.);return (b-a)*(t*t*t-.5*t*t*t*t)+max(0.,x-b);}
 float asterShoreEdge(float d,float a,float b,float footprint){
   float raw=1.-smoothstep(a,b,d),h=clamp(footprint*.5,0.,12.);
   if(h<=.5)return raw;
   float avg=1.-(asterEdgeIntegral(d+h,a,b)-asterEdgeIntegral(d-h,a,b))/(2.*h);
   return mix(raw,clamp(avg,0.,1.),smoothstep(.5,2.,h));
 }
 float asterBand(float phase)`);
 one('vec2 p=vWorld.xz,wind=vec2(uTime*.115,-uTime*.09);','vec2 p=vWorld.xz,wind=vec2(uTime*.115,-uTime*.09),pixelDx=dFdx(p),pixelDy=dFdy(p);float pixelFootprint=sqrt(max(0.,length(pixelDx)*length(pixelDy)));');
 one('float farChop=n2(p*.006+wind*.28),farFoam=smoothstep(.73,.96,farChop)*','float farChop=n2(p*.006+wind*.28),farFoam=asterCoverage(smoothstep(.73,.96,farChop),pixelFootprint*.006,.0613)*');
 one('grain=n2(p*.038+wind*.41);','grain=asterCoverage(n2(p*.038+wind*.41),pixelFootprint*.038,.5);');
 one('float foamGrain=waveBlend>.03?n2(p*.095+wind*.32):0.;','float foamCoverage=waveBlend>.03?asterCoverage(smoothstep(.52,.83,n2(p*.095+wind*.32)),pixelFootprint*.095,.2409):0.;');
 one('smoothstep(.52,.83,foamGrain)*waveBlend','foamCoverage*waveBlend');
 one('float runup=sin(uTime*1.35+n2(p*.035)*6.283)*1.8,edge=1.-smoothstep(2.+runup,10.5+runup,actualCoast);','float runup=sin(uTime*1.35+n2(p*.035)*6.283)*1.8*(1.-smoothstep(.5,2.5,pixelFootprint*.035)),edge=asterShoreEdge(actualCoast,2.+runup,10.5+runup,pixelFootprint);');
 one('float ragged=.26+.74*smoothstep(.22,.78,n2(p*.11+wind*.19)),chop=','float ragged=.26+.74*asterCoverage(smoothstep(.22,.78,n2(p*.11+wind*.19)),pixelFootprint*.11,.5),chop=');
 // Derivatives of p were evaluated in uniform flow above. Propagate the
 // radial gradient analytically rather than calling fwidth inside divergent
 // rain/range branches (undefined derivatives under GLSL ES).
 one('vec3 rainImpact(vec2 p,float tm,float scale,float seed)','vec3 rainImpact(vec2 p,float tm,float scale,float seed,vec2 dpdx,vec2 dpdy)');
 one('aa=1.-smoothstep(.055,.23,fwidth(r));float ring=cos((r-radius)*85.)*exp(-x*x)*(1.-a)*smoothstep(.0,.12,a)*aa;',`radialWidth=r>.015?(abs(dot(dv/r,dpdx))+abs(dot(dv/r,dpdy)))/scale:(length(dpdx)+length(dpdy))/scale,aa=1.-smoothstep(.055,.23,radialWidth);
 float slopeAA=1.-smoothstep(.28,1.85,85.*radialWidth);
 float ring=cos((r-radius)*85.)*exp(-x*x)*(1.-a)*smoothstep(.0,.12,a)*aa*slopeAA;`);
 one('rainImpact(p,uTime,2.75,43.2)','rainImpact(p,uTime,2.75,43.2,pixelDx,pixelDy)');
 one('rainImpact(rot*p+vec2(27.41,4.27),uTime,1.10,81.7)','rainImpact(rot*p+vec2(27.41,4.27),uTime,1.10,81.7,rot*pixelDx,rot*pixelDy)');
 return s;
}
