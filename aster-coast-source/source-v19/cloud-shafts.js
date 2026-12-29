// Same horizontally advected density field and vertical slab as broadCloud.
// Direct sun transmission from a world sample to the 600/735m cloud layers.
// The cheaper version uses one optical-depth estimate, rich uses two.
export const CLOUD_LIGHT_GLSL=`
float shaftHash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float shaftNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(shaftHash(i),shaftHash(i+vec2(1,0)),f.x),mix(shaftHash(i+vec2(0,1)),shaftHash(i+vec2(1,1)),f.x),f.y);}
float shaftCloudDensity(vec3 p,float t,float bias){
 vec2 q=p.xz*.00105+vec2(t*.0024,-t*.0015)+vec2((p.y-655.)*.00073,-(p.y-655.)*.00042);
 float cover=smoothstep(.42+bias,.55+bias,shaftNoise(q*.34+vec2(33.,27.)));if(cover<.001)return 0.;
 float variation=shaftNoise(q*.29+11.7);
 float v=.56*shaftNoise(q)+.29*shaftNoise(q*2.08+17.2)+.15*shaftNoise(q*4.13+vec2(8.2,14.7));
 float shell=smoothstep(498.+54.*variation,585.+22.*variation,p.y)*(1.-smoothstep(711.+40.*variation,845.,p.y));
 return smoothstep(.43,.68,v+.19*(variation-.45))*shell*cover;
}
float shaftUpperDensity(vec3 p,float t,float bias){
 vec2 q=p.xz*.00038+vec2(t*.0014,-t*.0008)+vec2(p.y*.00023,-p.y*.00012);
 float h=shaftNoise(q*.64+vec2(40.4,17.9)),n=.59*shaftNoise(q)+.30*shaftNoise(q*2.23+14.7)+.11*shaftNoise(q*4.43-9.7),top=1770.+500.*shaftNoise(q*.31+7.2);
 return smoothstep(.52+bias*.75,.73+bias*.75,h)*smoothstep(.44,.74,n+.12*(h-.5))*smoothstep(1260.,1500.,p.y)*(1.-smoothstep(top-270.,top,p.y))*.50;
}
float shaftTransmission(vec3 p,vec3 sun,float t,float bias,float rich){
 if(sun.y<.012||p.y>2300.)return 1.;
 float y=max(.025,sun.y);float a=max(0.,(625.-p.y)/y);float ta=p.y<845.?shaftCloudDensity(p+sun*a,t,bias):0.;float od=ta*2.3;
 if(rich>.5&&p.y<845.){float b=max(0.,(735.-p.y)/y);od=ta*1.35+shaftCloudDensity(p+sun*b,t,bias)*1.55;}
 // Higher sheet is optically thin; one extra coarse sample only on rich or above lower deck.
 if(rich>.5||p.y>845.){float up=max(0.,(1750.-p.y)/y);od+=shaftUpperDensity(p+sun*up,t,bias)*.80;}
 return exp(-od*mix(1.75,.95,smoothstep(.05,.46,sun.y)));
}
// World-space scattering interval below cloud. Sky geometry is depth-tested
// against opaque terrain; separate mist lighting uses the same transmission.
float shaftSky(vec3 eye,vec3 ray,vec3 sun,float t,float bias,float rich){
 if(sun.y<.014||eye.y>550.||ray.y<-.025)return 0.;
 float toward=dot(ray,sun);if(toward<.45)return 0.;
 float cap=ray.y>.008?min(10500.,max(0.,(535.-eye.y)/ray.y)):10500.;
 if(cap<30.)return 0.;float integral=0.,normalizer=0.;
 int count=rich>.5?5:2;
 for(int i=0;i<5;i++){if(i>=count)break;float q=(float(i)+.5)/float(count);float d=cap*q;vec3 p=eye+ray*d;if(p.y<-3.)continue;
  float a=shaftTransmission(p,sun,t,bias,rich);float w=exp(-max(p.y,0.)*.0011)*exp(-d*.00009);
  // Direct contribution is strongest along a gap, much weaker behind clouds.
  integral+=w*pow(a,2.1);normalizer+=w;
 }
 float g=.78;float phase=(1.-g*g)/pow(max(.08,1.+g*g-2.*g*toward),1.5);
 return (integral/max(.001,normalizer))*(1.-exp(-cap*.00018))*min(1.35,phase*.15)*smoothstep(.45,.77,toward);
}
`;
