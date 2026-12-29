// Single transparent camera-facing beam shell; local fog rates sampled from the existing world mist field.
import * as T from './vendor/three.module.min.js';
export function makeLandingScatter(){
 const root=new T.Group(),g=new T.BufferGeometry(),v=new Float32Array(9*2*3),uv=new Float32Array(9*2*2),density=new Float32Array(9*2),indices=[];
 for(let i=0;i<8;i++){let a=i*2;indices.push(a,a+2,a+1,a+1,a+2,a+3)}
 g.setAttribute('position',new T.BufferAttribute(v,3));g.setAttribute('uv',new T.BufferAttribute(uv,2));g.setAttribute('density',new T.BufferAttribute(density,1));g.setIndex(indices);
 const m=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,uniforms:{strength:{value:0}},vertexShader:`
 attribute float density;varying vec2 q;varying float d;void main(){q=uv;d=density;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,fragmentShader:`varying vec2 q;varying float d;uniform float strength;void main(){float r=abs(q.x*2.-1.);float profile=pow(max(0.,1.-r*r),2.);float edge=smoothstep(0.,.13,q.y)*(1.-smoothstep(.58,1.,q.y));float a=profile*edge*d*strength*.21;if(a<.001)discard;gl_FragColor=vec4(vec3(1.,.88,.68),a); #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`.replace('; #include',';\n #include')});
 const mesh=new T.Mesh(g,m);mesh.frustumCulled=false;mesh.visible=false;mesh.renderOrder=5;root.add(mesh);root.name='Local landing lamp fog scatter';
 const axis=new T.Vector3(),side=new T.Vector3(),c=new T.Vector3(),offset=new T.Vector3(),p=new T.Vector3();let sampled=0;
 function update(light,cam,atmo,detail,groundHeight){
  mesh.visible=false;sampled=0;if(detail==='low'||light.intensity<=0)return;
  axis.subVectors(light.target.position,light.position).normalize();
  let L=100;
  for(let n=4;n<=100;n+=4){p.copy(light.position).addScaledVector(axis,n);if(p.y<groundHeight(p.x,p.z)+.08){L=n;break}}
  if(L<7)return;
  for(let i=0;i<=8;i++){let t=i/8;c.copy(light.position).addScaledVector(axis,Math.max(.4,t*L));side.subVectors(cam.position,c).cross(axis).normalize();if(side.lengthSq()<.001)side.set(1,0,0);let radius=.15+Math.tan(light.angle)*t*L,field=Math.min(1,atmo.mist.densityAt(c,atmo.u.uTime.value)*420),rain=atmo.u.uRainRate.value||0;field=Math.min(1,field+rain*.24);sampled=Math.max(sampled,field);for(let k=0;k<2;k++){let j=i*2+k;offset.copy(c).addScaledVector(side,(k?1:-1)*radius);offset.toArray(v,j*3);uv[j*2]=k;uv[j*2+1]=t;density[j]=field}}
  m.uniforms.strength.value=Math.min(1,light.intensity/36000);for(const a of Object.values(g.attributes))a.needsUpdate=true;mesh.visible=sampled>.025;
 }
 return {root,update,info:()=>({active:mesh.visible,sampledFog:sampled,model:'local world mist point samples, depth-tested feathered lamp beam'})};
}
