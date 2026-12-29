// Original analytic, world-anchored wind field. Four travelling wave bands:
// broad pressure / gusts / transverse eddies / small tip flutter. The same
// field drives crossed cards and geometric blades; no texture/mesh/pass cost.
// The prevailing direction follows Lofoten's modeled maritime wind (+x,-z).
export const grassWindGLSL=`
vec2 grassWind(vec2 root,float t,float seed){
  float broad=sin(dot(root,vec2(.036,-.024))-t*.29);
  float gust=sin(dot(root,vec2(.084,-.032))-t*.83);
  float eddy=sin(dot(root,vec2(.13,.18))-t*1.09);
  float tip=sin(dot(root,vec2(.63,-.38))-t*3.2+seed*1.7);
  return vec2(.83,-.56)*(.070+.095*broad+.052*gust)
       + vec2(.56,.83)*(.048*eddy+.025*tip);
}`;
