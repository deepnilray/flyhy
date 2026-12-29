// Cosmetic fictional civil J-12 articulation. Reads existing arcade state only;
// never alters flight pose, inputs, dynamics, speed or collision geometry.
import*as T from './vendor/three.module.min.js';
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v)),smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)},lerp=(a,b,t)=>a+(b-a)*t;
const ground=f=>['parked','taxi','takeoff','landed'].includes(f.phase),obj=h=>h?.object||h;
function getWingRegion(mesh,desc){
 const geometry=mesh.geometry,p=geometry.attributes.position,n=geometry.attributes.normal,uv=geometry.attributes.uv;
 if(!p||!n)return null;
 const rest=Float32Array.from(p.array),normal=Float32Array.from(n.array),span=new Float32Array(p.count),chord=new Float32Array(p.count),length=new Float32Array(p.count);
 const type=desc.type||'wing',vertical=type==='rudder',side=desc.side??(Math.sign(rest[0])||1),root=desc.rootX??(type==='wing'?.75:0),tip=desc.tipX??(type==='wing'?5.95:2.1);
 // Derive edge distances from actual geometry, preserving UV chord fractions.
 const edges=new Map();for(let i=0;i<p.count;i++){const j=i*3,x=vertical?rest[j+1]:Math.abs(rest[j]),k=Math.round(x*200),z=rest[j+2],e=edges.get(k);if(!e)edges.set(k,{lo:z,hi:z});else{e.lo=Math.min(e.lo,z);e.hi=Math.max(e.hi,z);}}
 for(let i=0;i<p.count;i++){const j=i*3,x=vertical?rest[j+1]:Math.abs(rest[j]),e=edges.get(Math.round(x*200)),c=Math.max(.001,e.hi-e.lo),u=uv?.getY(i);
 chord[i]=Number.isFinite(u)&&u>=0&&u<=1?u:clamp((rest[j+2]-e.lo)/c,0,1);length[i]=c;span[i]=clamp((x-root)/Math.max(.01,tip-root),0,1.25);}
 if(!geometry.boundingSphere)geometry.computeBoundingSphere();geometry.boundingSphere.radius+=.40;if(!geometry.boundingBox)geometry.computeBoundingBox();geometry.boundingBox.expandByScalar(.40);
 return{mesh,p,n,rest,normal,span,chord,length,root,tip,side,type,active:false};
}
function wingDeflection(s,t,side,bend,roll,flap){
 const outer=smooth(.55,.71,s)*(1.-smooth(.89,1.01,s)),inner=smooth(.09,.21,s)*(1.-smooth(.52,.67,s)),a=side*roll*.23*outer+flap*.30*inner,d=Math.max(0,t-.66)*smooth(.66,.75,t);
 return{bow:bend*clamp(s,0,1.1)**2,dy:-Math.sin(a)*d,dz:(Math.cos(a)-1)*d};
}
function deformWing(d,bend,roll,flap,pitch,yaw){
 const {p,n,rest,normal,span,chord,length,side,root,tip,type}=d,a=p.array,no=n.array,eps=.002;
 for(let i=0;i<p.count;i++){const j=i*3,s=span[i],t=chord[i],c=length[i];let dy=0,dz=0,gx=0,gz=0,shiftX=0,verticalGrad=0;
  if(type==='wing'){
   const m=wingDeflection(s,t,side,bend,roll,flap),a1=wingDeflection(s+eps,t,side,bend,roll,flap),a0=wingDeflection(s-eps,t,side,bend,roll,flap),b1=wingDeflection(s,t+eps,side,bend,roll,flap),b0=wingDeflection(s,t-eps,side,bend,roll,flap);
   dy=m.bow+m.dy*c;dz=m.dz*c;gx=side*((a1.bow-a0.bow)+(a1.dy-a0.dy)*c)/(2*eps*Math.max(.1,tip-root));gz=(b1.dy-b0.dy)/(2*eps);
  }else{
   // Contiguous trailing skin deformation, feathered near hinge; not fake overlays.
   const k=Math.max(0,t-.68)*smooth(.68,.77,t),k1=Math.max(0,t+eps-.68)*smooth(.68,.77,t+eps),k0=Math.max(0,t-eps-.68)*smooth(.68,.77,t-eps),ang=type==='rudder'?yaw*.22:pitch*.22,shift=-Math.sin(ang)*k*c;
   if(type==='rudder'){shiftX=shift;verticalGrad=-Math.sin(ang)*(k1-k0)/(2*eps);}else{dy=shift;gz=-Math.sin(ang)*(k1-k0)/(2*eps);}dz=(Math.cos(ang)-1)*k*c;
  }
  a[j]=rest[j]+shiftX;a[j+1]=rest[j+1]+dy;a[j+2]=rest[j+2]+dz;
  const nx=normal[j]-gx*normal[j+1],ny=normal[j+1],nz=normal[j+2]-gz*normal[j+1]-verticalGrad*normal[j],l=Math.hypot(nx,ny,nz)||1;no[j]=nx/l;no[j+1]=ny/l;no[j+2]=nz/l;
 }
 p.needsUpdate=true;n.needsUpdate=true;d.active=true;
}
function restoreWing(d){if(!d.active)return;d.p.array.set(d.rest);d.n.array.set(d.normal);d.p.needsUpdate=d.n.needsUpdate=true;d.active=false;}
const rotorVertex=`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
const rotorFragment=`
varying vec2 vUv;uniform float uPhase,uShutter,uCount;
void main(){vec2 p=vUv*2.-1.;float r=length(p);if(r<.27||r>1.)discard;
 float a=atan(p.y,p.x)+.38*r,occ=0.,duty=.27+.08*(1.-r);
 // Average geometric blade angular occupancy across a finite exposure interval.
 for(int i=0;i<9;i++){float t=(float(i)+.5)/9.-.5;float blade=abs(fract((a-uPhase-t*uShutter)*uCount/6.28318530718)-.5);occ+=1.-smoothstep(duty*.42,duty*.56,blade);}
 occ=mix(occ/9.,duty,smoothstep(1.3,4.,uShutter));float alpha=occ*.68*smoothstep(.28,.38,r)*(1.-smoothstep(.91,.995,r)),edge=.38+.22*cos(a*2.+.8)*r;
 gl_FragColor=vec4(vec3(edge*.80,edge*.88,edge),alpha);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`;
function createRotorBlur(desc){
 const fan=obj(desc),parent=fan?.parent;if(!parent)return null;const radius=desc.blurRadius||.31,material=new T.ShaderMaterial({vertexShader:rotorVertex,fragmentShader:rotorFragment,side:T.DoubleSide,transparent:true,depthTest:true,depthWrite:false,uniforms:{uPhase:{value:0},uShutter:{value:0},uCount:{value:desc.bladeCount||20}}});
 const mesh=new T.Mesh(new T.CircleGeometry(radius,32),material);mesh.name='J12 finite exposure fan disk';mesh.position.copy(fan.position);mesh.position.z-=.006;mesh.visible=false;parent.add(mesh);return{fan,mesh,material,visible:fan.visible};
}
export function installJetMotion(jet){
 const h=jet?.motion;if(!h)return{update(){},dispose(){},info:()=>({available:false,reason:'model did not provide motion handles'})};
 const flex=[...(h.flexMeshes||[]),...(h.tailMeshes||[])].map(x=>getWingRegion(x.mesh||obj(x),x)).filter(Boolean);
 const followers=(h.flexFollowers||[]).map(x=>({o:obj(x),side:x.side||1,x:x.x??Math.abs(obj(x).position.x),p:obj(x).position.clone(),rz:obj(x).rotation.z}));
 // All non-gear aircraft root groups/meshes follow the tiny visual body settle,
 // including the independent blended wing skins, tail, fan housings and doors.
 const gearRoots=new Set((h.gear||[]).map(x=>{let o=x.leg;while(o?.parent&&o.parent!==jet.plane)o=o.parent;return o}));
 const bodySet=new Set((jet.plane?.children||h.bodyGroups||[]).filter(o=>o&&!gearRoots.has(o)));
 const body=[...bodySet].map(o=>({o,p:o.position.clone()}));
 const legs=(h.gear||[]).filter(x=>x.leg&&x.wheel).map(x=>{const carrier=x.swivel||x.wheel;return{leg:x.leg,carrier,axle:x.swivel?null:x.axle,ly:x.leg.position.y,wy:carrier.position.y,ay:x.axle?.position.y,struts:(x.struts||x.leg.children.filter(o=>o.isMesh)).map(o=>({o,y:o.scale.y}))}});
 const hinges=[];for(const [type,arr] of [['aileron',h.ailerons],['flap',h.flaps],['elevator',h.elevators],['rudder',h.rudder?[h.rudder]:[]]])for(const x of arr||[]){const o=obj(x),axis=x.axis||(type==='rudder'?'y':'x');if(o?.rotation)hinges.push({o,type,axis,side:x.side||1,rest:o.rotation[axis]})}
 const fans=(h.fans||[]).map(createRotorBlur).filter(Boolean);let roll=0,pitch=0,yaw=0,flap=0,bow=0,compress=0,spool=0,lastPhase='',lastVertical=0,pulse=0,first=true;
 const stats={available:true,flexMeshes:flex.length,flexVertices:flex.reduce((n,m)=>n+m.p.count,0),hinges:hinges.length,followers:followers.length,gearLegs:legs.length,bodyGroups:body.length,fanCount:fans.length,fanBlur:0,visualOnly:true,drawsAdded:0};
 function update(f,dt=0,{quality='high',distance=12,agl=Infinity}={}){
  if(!f)return;const begin=performance.now();dt=clamp(Number(dt)||0,0,.13);const close=distance<95,high=['high','ultra','effectmax'].includes(quality),isGround=ground(f),crashed=f.phase==='crashed',settle=(a,b,k)=>first||!dt?b:lerp(a,b,1-Math.exp(-k*dt));
  roll=settle(roll,clamp(f.controlRoll||0,-1,1),8);pitch=settle(pitch,clamp(f.controlPitch||0,-1,1),7);yaw=settle(yaw,clamp((f.yawRate||0)*2.1,-1,1),5);
  const approach=!isGround&&agl<180&&(f.speed||0)<95;flap=settle(flap,crashed?0:(f.phase==='landed'||approach?1:f.phase==='takeoff'?.65:isGround?.16:0),3);
  bow=settle(bow,isGround||crashed?0:clamp((Number.isFinite(f.load)?f.load:1)*.042,0,.18),3.3);
  if(lastPhase==='airborne'&&isGround)pulse=clamp(.035+Math.abs(lastVertical)*.010,.035,.10);pulse*=Math.exp(-Math.max(0,dt)*5.5);
  const deployed=jet.gearState?.()??1;compress=settle(compress,isGround&&deployed>.95?.018+pulse:0,12);
  const gearShift=close?compress:0;
  for(const b of body)b.o.position.y=b.p.y-gearShift;
  for(const b of legs){b.leg.position.y=b.ly-gearShift;b.carrier.position.y=b.wy+gearShift;if(b.axle)b.axle.position.y=b.ay+gearShift;const k=1-gearShift/Math.max(.2,Math.abs(b.wy));for(const s of b.struts)s.o.scale.y=s.y*k;}
  const deform=close&&!crashed;let uploads=0;
  for(const d of flex){
   if(deform){const b=high&&d.type==='wing'?bow*(1+d.side*roll*.13):0,values=d.type==='wing'?[b,roll,flap]:d.type==='rudder'?[yaw]:[pitch],changed=!d.active||!d.last||values.some((v,i)=>Math.abs(v-d.last[i])>.0018);
    if(changed){deformWing(d,b,roll,flap,pitch,yaw);d.last=values;uploads++;}
   }else{if(d.active)uploads++;restoreWing(d);d.last=null;}
  }
  for(const w of followers){const s=clamp((Math.abs(w.x)-.75)/5.2,0,1.1),followerBow=deform&&high?bow*(1+w.side*roll*.13):0;w.o.position.y=w.p.y+followerBow*s*s-(bodySet.has(w.o)?gearShift:0);w.o.rotation.z=w.rz+w.side*followerBow*s*2/5.2;}
  for(const m of hinges){const angle=m.type==='aileron'?m.side*roll*.20:m.type==='flap'?flap*.27:m.type==='elevator'?pitch*.20:yaw*.20;m.o.rotation[m.axis]=m.rest+(deform?angle:0);}
  spool=settle(spool,crashed?0:clamp((f.throttle??0)*.8+(f.phase==='airborne'?.20:.07),0,1),2.2);
  let fanBlur=0;for(const r of fans){const on=high&&close&&distance<42&&spool>.22&&!crashed;r.fan.visible=!on&&r.visible&&distance<(quality==='low'?50:100);r.mesh.visible=on;r.mesh.position.y=r.fan.position.y;if(on){const u=r.material.uniforms;u.uPhase.value=r.fan.rotation.z;u.uShutter.value=lerp(.35,5.7,spool);fanBlur++;}}
  Object.assign(stats,{fanBlur,drawsAdded:0,wingBow:high&&deform?bow:0,rollDeflection:roll,pitchDeflection:pitch,yawDeflection:yaw,flap,gearCompression:gearShift,deformed:deform,geometryUploads:uploads,ms:performance.now()-begin});
  lastPhase=f.phase;lastVertical=f.vertical||0;first=false;
 }
 return{update,info:()=>({...stats}),dispose(){for(const d of flex)restoreWing(d);for(const w of followers){w.o.position.copy(w.p);w.o.rotation.z=w.rz;}for(const b of body)b.o.position.copy(b.p);for(const b of legs){b.leg.position.y=b.ly;b.carrier.position.y=b.wy;if(b.axle)b.axle.position.y=b.ay;for(const s of b.struts)s.o.scale.y=s.y;}for(const m of hinges)m.o.rotation[m.axis]=m.rest;for(const r of fans){r.fan.visible=r.visible;r.mesh.removeFromParent();r.mesh.geometry.dispose();r.material.dispose();}}};
}
