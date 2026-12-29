// Briefing-only character grounding, original procedural shading for Flyhy.
// No source anatomy or animation keyframes modified, no scene-global lights.
import * as T from './vendor/three.module.min.js';
const strength={value:1};
const getFlags=()=>new URLSearchParams(globalThis.location?.search||'');
export function setCastLight(active=true){strength.value=active&&getFlags().get('castLight')!=='off'?1:0}
// Camera-relative warm area-key surrogate, cool hemisphere fill and narrow
// rim. Only cast materials call this; no other scene light/color/exposure changes.
export function installCastLocalLight(material){
 const prior=material.onBeforeCompile?.bind(material),priorKey=material.customProgramCacheKey?.bind(material),baseKey=priorKey?.()||'';
 material.onBeforeCompile=shader=>{
  prior?.(shader);shader.uniforms.uCastLocalRig=strength;
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nuniform float uCastLocalRig;')
   .replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
   if(uCastLocalRig>.1){
    vec3 castN=normalize(normal),castV=normalize(vViewPosition);
    vec3 keyDir=normalize(vec3(-.60,.72,.53)),rimDir=normalize(vec3(.76,.48,-.43));
    float key=max(0.,dot(castN,keyDir));
    float hemi=.45+.55*max(0.,castN.y);
    float rim=pow(1.-max(0.,dot(castN,castV)),2.25)*max(0.,dot(castN,rimDir));
    vec3 localIrradiance=vec3(1.,.76,.54)*(.47*key)+vec3(.48,.67,1.)*(.19*hemi)+vec3(1.,.83,.63)*(.20*rim);
    reflectedLight.indirectDiffuse+=diffuseColor.rgb*localIrradiance;
    // Low restrained hair/jacket edge spec, not an emission halo.
    reflectedLight.directSpecular+=vec3(1.,.78,.55)*rim*.024;
   }
  `);
 };
 material.customProgramCacheKey=()=>baseKey+'|flyhy-cast-local-light-v1';return material;
}
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const smooth=(a,b,x)=>{let t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)};
const Q=new T.Quaternion(),NORMAL=new T.Vector3(0,1,0),UP=new T.Vector3(0,1,0),FWD=new T.Vector3(),RIGHT=new T.Vector3(),M=new T.Matrix4(),ROT=new T.Matrix4(),P=new T.Vector3(),S=new T.Vector3(),V=new T.Vector3();
function makeFootProbe(a){
 // Bind-space sole indices are taken directly from the approved shoes,
 // not guessed ankle offsets. All transforms use actual skinned vertices.
 const near=a.legs.map(l=>{const mesh=l.hip.children.find(x=>x.isSkinnedMesh),p=mesh?.geometry.attributes.position;
  if(!p)return null;let ids=[];for(let i=0;i<p.count;i++)if(p.getY(i)<-.8425)ids.push(i);return{mesh,ids,ankle:l.ankle,side:l.side}}).filter(Boolean);
 const farMesh=a.distant.children.find(x=>x.isMesh),fp=farMesh?.geometry.attributes.position,far=[-1,1].map(side=>{
  let ids=[];if(fp)for(let i=0;i<fp.count;i++)if(fp.getY(i)<.026&&Math.sign(fp.getX(i))===side)ids.push(i);return{mesh:farMesh,ids,ankle:a.root,side}
 });
 return{near,far};
}
function sampleFoot(probe,apron){
 if(!probe.mesh||!probe.ids.length)return null;
 let x=0,z=0,n=0,minGap=Infinity,minY=Infinity,ground=0;
 for(const id of probe.ids){probe.mesh.getVertexPosition(id,V);V.applyMatrix4(probe.mesh.matrixWorld);let g=apron.at(V.x,V.z);if(!Number.isFinite(g))continue;
  x+=V.x;z+=V.z;n++;minGap=Math.min(minGap,V.y-g);minY=Math.min(minY,V.y);ground+=g;
 }
 if(!n)return null;probe.ankle.getWorldQuaternion(Q);FWD.set(0,0,1).applyQuaternion(Q);FWD.y=0;if(FWD.lengthSq()<1e-7)FWD.set(0,0,1);else FWD.normalize();
 return{x:x/n,z:z/n,gap:minGap,minY,ground:ground/n,yaw:Math.atan2(FWD.x,FWD.z),points:n};
}
export function createFootGrounding(root,cast,apron){
 const flags=getFlags(),enabled=flags.get('castGrounding')!=='off',probes=new Map(cast.map(a=>[a,makeFootProbe(a)])),max=cast.length*3,
  strengthA=new Float32Array(max),coreA=new Float32Array(max),geo=new T.PlaneGeometry(2,2);
 geo.rotateX(-Math.PI/2);geo.setAttribute('footOpacity',new T.InstancedBufferAttribute(strengthA,1).setUsage(T.DynamicDrawUsage));geo.setAttribute('footCore',new T.InstancedBufferAttribute(coreA,1).setUsage(T.DynamicDrawUsage));
 const mat=new T.ShaderMaterial({transparent:true,depthWrite:false,depthTest:true,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-4,side:T.DoubleSide,
 vertexShader:`attribute float footOpacity,footCore;varying vec2 vUv;varying float vOpacity,vCore;void main(){vUv=uv;vOpacity=footOpacity;vCore=footCore;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
 fragmentShader:`varying vec2 vUv;varying float vOpacity,vCore;void main(){
  vec2 p=(vUv-.5)*2.;float q=dot(p,p);float feather=1.-smoothstep(.67,1.,q);
  float ambient=exp(-q*2.65)*feather;
  float core=1.-smoothstep(.08,.43,q);
  float alpha=clamp((.60*ambient+.46*core*vCore)*vOpacity,0.,.95);
  gl_FragColor=vec4(.010,.013,.017,alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
 }`});
 const mesh=new T.InstancedMesh(geo,mat,max);mesh.name='Bone-aligned per-foot apron contacts';mesh.frustumCulled=false;mesh.renderOrder=6;mesh.count=0;mesh.visible=enabled;root.add(mesh);
 // Called after every NPC has been posed. Ground pad can be tilted from exact
 // mapped apron sample, but no fake pad or altered geography is constructed.
 let stats={enabled,entries:0,contacts:0,maxCorrection:0,lowestGap:0,highestGroundedGap:0,probePoints:0,footPairs:[]},index=0;
 function stamp(x,z,yaw,w,l,opacity,core){
  if(index>=max||opacity<=.001)return;const y=apron.at(x,z);if(!Number.isFinite(y))return;
  let e=apron.at(x+.13,z),ww=apron.at(x-.13,z),n=apron.at(x,z+.13),ss=apron.at(x,z-.13);
  NORMAL.set(Number.isFinite(e)&&Number.isFinite(ww)?(ww-e)/.26:0,1,Number.isFinite(n)&&Number.isFinite(ss)?(ss-n)/.26:0).normalize();
  FWD.set(Math.sin(yaw),0,Math.cos(yaw));FWD.addScaledVector(NORMAL,-FWD.dot(NORMAL)).normalize();RIGHT.copy(NORMAL).cross(FWD).normalize();
  ROT.makeBasis(RIGHT,NORMAL,FWD);Q.setFromRotationMatrix(ROT);
  P.set(x,y+.007,z);S.set(w*.5,1,l*.5);M.compose(P,Q,S);mesh.setMatrixAt(index,M);strengthA[index]=opacity;coreA[index]=core;index++;
 }
 function update(){
  mesh.visible=enabled;index=0;stats={enabled,entries:0,contacts:0,maxCorrection:0,lowestGap:Infinity,highestGroundedGap:0,probePoints:0,footPairs:[]};
  if(!enabled){mesh.count=0;stats.lowestGap=0;return}
  for(const a of cast){if(!a.root.visible)continue;
   a.root.updateMatrixWorld(true);
   let pp=probes.get(a),which=a.distant.visible?pp.far:pp.near,feet=which.map(p=>sampleFoot(p,apron)).filter(Boolean);
   if(!feet.length)continue;
   let minGap=Math.min(...feet.map(x=>x.gap));
   // Translate root vertically only: the lowest measured shoe sole is fixed
   // to the mapped apron, preserving relative lift of the other foot and
   // every original bone angle and motion sample.
   const corr=clamp(.002-minGap,-.12,.12);a.root.position.y+=corr;
   a.root.updateMatrixWorld(true);
   feet=which.map(p=>sampleFoot(p,apron)).filter(Boolean);
   stats.maxCorrection=Math.max(stats.maxCorrection,Math.abs(corr));stats.probePoints+=feet.reduce((m,f)=>m+f.points,0);
   if(feet.length)stats.footPairs.push({role:a.role,near:!a.distant.visible,correction:+corr.toFixed(5),gaps:feet.map(f=>+f.gap.toFixed(5)),locations:feet.map(f=>[+f.x.toFixed(4),+f.z.toFixed(4)])});
   if(feet.length===2){
    const [l,r]=feet;const x=(l.x+r.x)*.5,z=(l.z+r.z)*.5;
    // Soft body AO around both soles, underneath distinct contact cores.
    stamp(x,z,l.yaw,.62,.59,.46,0);
   }
   for(let f of feet){let gap=Math.max(0,f.gap),spread=smooth(.012,.20,gap),scale=a.root.scale.x;
    stats.lowestGap=Math.min(stats.lowestGap,f.gap);
    if(gap<.03){stats.contacts++;stats.highestGroundedGap=Math.max(stats.highestGroundedGap,gap)}
    stamp(f.x,f.z,f.yaw,scale*(.26+.14*spread),scale*(.43+.14*spread),1-.49*spread,1-.83*spread);
   }
  }
  mesh.count=index;mesh.instanceMatrix.needsUpdate=true;geo.attributes.footOpacity.needsUpdate=true;geo.attributes.footCore.needsUpdate=true;stats.entries=index;
  if(!Number.isFinite(stats.lowestGap))stats.lowestGap=0;
 }
 return{mesh,update,info:()=>({...stats,active:root.visible&&enabled,draws:root.visible&&mesh.visible&&mesh.count?1:0,localLight:strength.value>0&&root.visible})};
}
