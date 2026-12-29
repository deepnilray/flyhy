import * as T from './vendor/three.module.min.js';
import {condensation} from './jet.js';
const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)};
export function makeJetContrails(){
 const root=new T.Group();root.name="Earth-fixed engine ice wakes";const MAX=160,pos=new Float32Array(MAX*4*2*3),uv=new Float32Array(MAX*4*2*2),opacity=new Float32Array(MAX*4*2),idx=new Uint16Array(4*(MAX-1)*6),slots=new Uint16Array(4),previousSlots=new Uint16Array(4);
 const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(pos,3).setUsage(T.DynamicDrawUsage));g.setAttribute('uv',new T.BufferAttribute(uv,2).setUsage(T.DynamicDrawUsage));g.setAttribute('aFade',new T.BufferAttribute(opacity,1).setUsage(T.DynamicDrawUsage));g.setIndex(new T.BufferAttribute(idx,1).setUsage(T.DynamicDrawUsage));g.setDrawRange(0,0);
 let mat=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,uniforms:{uSun:{value:new T.Vector3(.4,.7,.3)},uTime:{value:0}},vertexShader:`varying vec2 vUv;varying float vFade;attribute float aFade;varying vec3 vP;void main(){vUv=uv;vFade=aFade;vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
 fragmentShader:`varying vec2 vUv;varying float vFade;varying vec3 vP;uniform vec3 uSun;uniform float uTime;
 float hash(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}
 float no(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);}
 void main(){float r=abs(vUv.x*2.-1.);float age=vUv.y;float n=no(vP*.19+vec3(0.,uTime*.03,0.));float n2=no(vP*.81+vec3(12.5,2.1,3.4));float density=(1.-smoothstep(.26,.97,r+.14*(n-.5)))*(.48+.42*n+.10*n2);float core=1.-smoothstep(.04,.34,r);density=max(density,core*.94*(1.-smoothstep(.03,.6,age)*.64));float alpha=clamp(density*vFade*1.38+core*vFade*.24,0.,.80);if(alpha<.007)discard;vec3 c=mix(vec3(.45,.59,.75),vec3(1.72,1.76,1.81),smoothstep(-.12,.35,uSun.y));c=mix(c,vec3(.99,.80,.64),smoothstep(.0,.12,uSun.y)*(1.-smoothstep(.12,.45,uSun.y))*.27);gl_FragColor=vec4(c,alpha);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`});
 let mesh=new T.Mesh(g,mat);mesh.frustumCulled=false;mesh.visible=false;mesh.renderOrder=4;root.add(mesh);
 let trails=[[],[],[],[]],last=null,lastEmit=-Infinity,reset=false,stats={active:false,points:0,temperature:null,strength:0};let end=new T.Vector3(),sideVec=new T.Vector3(),tan=new T.Vector3(),camVec=new T.Vector3(),p0=new T.Vector3(),p1=new T.Vector3(),p2=new T.Vector3();
 function clear(){trails=[[],[],[],[]];last=null;lastEmit=-Infinity;mesh.visible=false;g.setDrawRange(0,0);slots.fill(0);previousSlots.fill(0);stats.points=0;stats.active=false;stats.submittedTriangles=stats.updatedSlots=0;reset=true;}
 // Dense indices contain only live strips, plus exactly one terminal zero-fade
 // node. The original terminal segment is preserved: removing it entirely
 // could alter the tail fade. Nothing beyond it can contribute a fragment.
 function indexVisible(){
  if(slots.every((v,i)=>v===previousSlots[i]))return;
  let count=0;for(let e=0;e<4;e++){const off=e*MAX*2;for(let j=0;j<slots[e]-1;j++){const a=off+j*2,b=a+2;idx[count++]=a;idx[count++]=b;idx[count++]=a+1;idx[count++]=a+1;idx[count++]=b;idx[count++]=b+1;}}
  previousSlots.set(slots);g.setDrawRange(0,count);if(count){g.index.clearUpdateRanges();g.index.addUpdateRange(0,count);g.index.needsUpdate=true;}
 }
 function update(f,plane,camera,weather,sun,detail='high'){const engines=f.aircraft==='concorde'?4:2;
  let c=condensation(f,weather),time=f.time||0;stats.temperature=c.temp;stats.strength=c.strength;
  if(last!==null&&(time<last.time-.001||Math.hypot(plane.position.x-last.x,plane.position.y-last.y,plane.position.z-last.z)>1100))clear();
  const step=detail==='low'?.72:.68,limit=detail==='low'?72:MAX;
  slots.fill(0);
  // No history and no possible condensation: no hidden airframe traversal,
  // geometry writes, shader updates or buffer upload requests. Keep the time
  // and last position so later live wakes seed exactly as before.
  if(f.aircraft==='prop'||(c.strength<=.015&&!trails.some(t=>t.length))){
   if(f.aircraft==='prop'&&trails.some(t=>t.length))clear();
   last={x:plane.position.x,y:plane.position.y,z:plane.position.z,time};indexVisible();mesh.visible=false;
   Object.assign(stats,{active:false,points:0,model:'bounded world-fixed engine ice ribbons with 3D curl advection',nodeLimit:limit*engines,maxWidth:13.13,submittedTriangles:0,updatedSlots:0});return;
  }
  plane.updateWorldMatrix(true,false);
  for(let e=0;e<engines;e++){
   end.fromArray(plane.userData.assetAnchors?.exhaust?.[e]??[e===0?-1.18:1.18,.51,2.80]).applyMatrix4(plane.matrixWorld);
   let tr=trails[e];if(c.strength>.015&&f.aircraft!=='prop'&&time-lastEmit>=step-.001){
    if(tr.length===0&&last===null){ // High-air-start represents an aircraft already cruising.
     const dir=new T.Vector3(0,-.016,1).applyQuaternion(plane.quaternion);
     for(let j=12;j>=1;j--){let pt=end.clone().addScaledVector(dir,j*f.speed*step);tr.push({p:pt,t:time-j*step,s:c.strength,life:c.life})}
    }
    tr.push({p:end.clone(),t:time,s:c.strength,life:c.life});}
   while(tr.length&&(time-tr[0].t>tr[0].life||tr.length>=limit))tr.shift();
   const live=c.strength>.015&&tr.length>0&&f.aircraft!=='prop',nodes=live?tr.concat([{p:end,t:time,s:c.strength,life:c.life}]):tr.slice();
   // Render newest to oldest. Segment whose age exceeds life is transparent.
   nodes.reverse();slots[e]=nodes.length?Math.min(MAX,nodes.length+1):0;for(let j=0;j<slots[e];j++){
    const q=nodes[Math.min(j,nodes.length-1)],old=nodes[Math.min(j+1,nodes.length-1)],young=nodes[Math.min(j-1<0?0:j-1,nodes.length-1)];
    const i=(e*MAX+j)*2;
    if(!q){for(let k=0;k<2;k++){opacity[i+k]=0;pos.fill(0,(i+k)*3,(i+k)*3+3)}continue}
    const age=Math.max(0,time-q.t),wind=Math.min(age,100);
    // Curl of 3D trigonometric vector potential: divergence-free, bounded displacement.
    const x=q.p.x*.024,y=q.p.y*.024,z=q.p.z*.024,phase=age*.045,scale=(1-Math.exp(-age*.07))*Math.min(13,age*.30);
    const a=Math.cos(y+z+phase),b=Math.cos(z+x+phase),c=Math.cos(x+y+phase);const cx=c-b,cy=a-c,cz=b-a;
    p0.copy(q.p);p0.x+=wind*.8+cx*scale;p0.y-=Math.min(age*.22,22)-cy*scale;p0.z+=wind*.28+cz*scale;
    tan.subVectors(old.p,young.p).normalize();camVec.subVectors(camera.position,p0).normalize();sideVec.crossVectors(tan,camVec).normalize();if(sideVec.lengthSq()<.001)sideVec.set(1,0,0);
    const width=.13+Math.min(13,Math.pow(age+.10,.66)*.80),fade=(j>=nodes.length?0:q.s*(.36+.64*smooth(.02,.8,age))*(1-.56*smooth(6,95,age))*(1-smooth(q.life*.36,q.life,age))*(1-smooth(limit*.75,limit,j)));
    for(let k=0;k<2;k++){p1.copy(p0).addScaledVector(sideVec,(k?1:-1)*width);p1.toArray(pos,(i+k)*3);uv[(i+k)*2]=k;uv[(i+k)*2+1]=age/80;opacity[i+k]=fade}
   }
  }
  if(c.strength>.015&&f.aircraft!=='prop'&&time-lastEmit>=step-.001)lastEmit=time;
  last={x:plane.position.x,y:plane.position.y,z:plane.position.z,time};
  mat.uniforms.uSun.value.copy(sun);mat.uniforms.uTime.value=time;
  indexVisible();
  mesh.visible=trails.some(t=>t.length>=2)&&f.aircraft!=='prop';
  if(mesh.visible)for(const key of ['position','uv','aFade']){const a=g.attributes[key];a.clearUpdateRanges();for(let e=0;e<engines;e++)if(slots[e])a.addUpdateRange(e*MAX*2*a.itemSize,slots[e]*2*a.itemSize);a.needsUpdate=true;}
  stats.active=mesh.visible;stats.points=trails.reduce((n,t)=>n+t.length,0);stats.model="bounded world-fixed engine ice ribbons with 3D curl advection";stats.nodeLimit=limit*engines;stats.maxWidth=13.13;stats.submittedTriangles=mesh.visible?g.drawRange.count/3:0;stats.updatedSlots=slots.reduce((n,v)=>n+v,0);
 }
 return{root,update,clear,info:()=>({...stats})};
}
