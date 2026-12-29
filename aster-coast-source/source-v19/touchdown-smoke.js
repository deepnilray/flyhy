// One small world-fixed particle draw, only on an actual airborne→landed event.
// Dry tire friction vapor or wet spray; no continuous smoke/fake contrails.
import * as T from './vendor/three.module.min.js';
const wheels={jet:[[-1.72,-1.43,.69],[1.72,-1.43,.69]],prop:[[-.89,-1.255,-.5],[.89,-1.255,-.5]]};
const N=40;
export function makeTouchdownSmoke(){
 const root=new T.Group(),positions=new Float32Array(N*3),sizes=new Float32Array(N),alphas=new Float32Array(N),seeds=new Float32Array(N),wet=new Float32Array(N);
 const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(positions,3).setUsage(T.DynamicDrawUsage));for(const [k,a]of[['aSize',sizes],['aAlpha',alphas],['aSeed',seeds],['aWet',wet]])g.setAttribute(k,new T.BufferAttribute(a,1).setUsage(T.DynamicDrawUsage));
 const m=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{uPixel:{value:500},uTime:{value:0}},vertexShader:`
 attribute float aSize,aAlpha,aSeed,aWet;uniform float uPixel;varying float vAlpha,vSeed,vWet;
 void main(){vAlpha=aAlpha;vSeed=aSeed;vWet=aWet;vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=clamp(aSize*uPixel/max(.8,-p.z),1.,64.);if(aAlpha<.005||p.z>-.45)gl_Position=vec4(2.,2.,2.,1.);}
 `,fragmentShader:`
 varying float vAlpha,vSeed,vWet;uniform float uTime;
 float h(vec2 p){return fract(sin(dot(p,vec2(17.37,53.81))+vSeed*16.3)*43758.54);}
 float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
 void main(){vec2 p=gl_PointCoord*2.-1.;float field=n(p*3.5+vec2(uTime*.3,vSeed*3.));float a=(1.-smoothstep(.20,1.,length(p)+.22*(field-.5)))*vAlpha*(.55+.45*field);if(a<.006)discard;vec3 col=mix(vec3(.66,.65,.61),vec3(.57,.66,.72),vWet);gl_FragColor=vec4(col,a);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }
 `});
 const mesh=new T.Points(g,m);mesh.frustumCulled=false;mesh.renderOrder=4;root.add(mesh);root.name='Touchdown tire contact puff';g.setDrawRange(0,0);mesh.visible=false;
 const puffs=[];let previous=null,serial=0,rng=923981,eventCount=0;const v=new T.Vector3(),dir=new T.Vector3(),rand=()=>{rng=(rng*1664525+1013904223)>>>0;return rng/4294967296;};
 function update(f,airframe,camera,{dt=0,quality='low',wetness=0,surfaceHeight=()=>0,pixelHeight=720}={}){
  const t=Math.max(0,Number(dt)||0),phase=f.phase,reset=previous&&((f.time||0)<previous.time-.1||Math.hypot(f.x-previous.x,f.z-previous.z)>350);
  if(reset)puffs.length=0;
  const landed=previous?.phase==='airborne'&&phase==='landed'&&(f.speed||0)>25&&!reset;
  if(landed&&quality!=='low'){
   eventCount++;airframe.updateMatrixWorld(true);dir.set(0,0,1).applyQuaternion(airframe.quaternion);
   for(const local of airframe.userData.assetAnchors?.wheels?.slice(0,2)||wheels[f.aircraft]||wheels.prop){v.fromArray(local).applyMatrix4(airframe.matrixWorld);const y=Math.max(v.y,surfaceHeight(v.x,v.z))+.05;
    for(let i=0;i<12;i++){let a=rand(),b=rand();puffs.push({x:v.x+(a-.5)*.32,y,z:v.z+(b-.5)*.22,vx:dir.x*(3+rand()*4)+(rand()-.5)*1.8,vz:dir.z*(3+rand()*4)+(rand()-.5)*1.8,vy:.25+rand()*.7,age:0,life:.75+rand()*.45,base:.16+rand()*.25,wet:Math.min(1,Math.max(0,wetness)),seed:++serial%997/997});}
   }
  }
  previous={phase,time:f.time||0,x:f.x,z:f.z};
  if(quality==='low'||phase==='crashed')puffs.length=0;
  for(let i=puffs.length-1;i>=0;i--){let q=puffs[i];q.age+=Math.min(t,.1);if(q.age>=q.life){puffs.splice(i,1);continue;}q.x+=q.vx*t;q.z+=q.vz*t;q.y=Math.max(surfaceHeight(q.x,q.z)+.1,q.y+q.vy*t);q.vx*=Math.exp(-t*3);q.vz*=Math.exp(-t*3);}
  let k=0;for(const q of puffs.slice(0,N)){let a=q.age/q.life;positions[k*3]=q.x;positions[k*3+1]=q.y;positions[k*3+2]=q.z;sizes[k]=q.base+1.35*a;alphas[k]=Math.sin(Math.PI*Math.min(1,a+.08))*.45*(1-a);seeds[k]=q.seed;wet[k]=q.wet;k++;}
  g.setDrawRange(0,k);for(const a of Object.values(g.attributes))a.needsUpdate=true;mesh.visible=k>0;m.uniforms.uTime.value=f.time||0;m.uniforms.uPixel.value=pixelHeight/(2*Math.tan((camera.fov||54)*Math.PI/360))*Math.max(.65,camera.zoom||1);
 }
 return{root,update,info:()=>({active:puffs.length>0,puffs:puffs.length,events:eventCount,draws:puffs.length?1:0})};
}
