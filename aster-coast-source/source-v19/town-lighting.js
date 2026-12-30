// Inferred roadside lighting along actual mapped urban roads. Location estimates,
// not OSM streetlamp records. Shared instancing and bounded visible effects.
import * as T from './vendor/three.module.min.js';
import {createNearbyLampIndex} from './nearby-lamp-index.js';
export function makeTownLighting(sectors,height){
 const root=new T.Group(),d=new T.Object3D(),phase={value:0},wet={value:0};
 const poleMat=new T.MeshStandardMaterial({color:0x6b7378,roughness:.6,metalness:.72});
 const bulbMat=new T.MeshStandardMaterial({color:0x91846b,emissive:0xffc484,emissiveIntensity:0,roughness:.28,metalness:0});
 const glowMat=new T.ShaderMaterial({uniforms:{phase},transparent:true,depthWrite:false,blending:T.AdditiveBlending,vertexShader:`
 varying vec2 vUv;varying float vDistance;
 void main(){vUv=uv;vec4 mv=modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.);vDistance=length(mv.xyz);mv.xy+=position.xy;gl_Position=projectionMatrix*mv;}`,
 fragmentShader:`uniform float phase;varying vec2 vUv;varying float vDistance;void main(){float r=length(vUv-.5)*2.;float k=pow(max(0.,1.-r),3.0);gl_FragColor=vec4(vec3(1.,.57,.23)*k,.60*phase*(1.-smoothstep(1700.,3300.,vDistance)));}`});
 const poolMat=new T.ShaderMaterial({uniforms:{phase,wet},transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,fragmentShader:`uniform float phase,wet;varying vec2 vUv;void main(){vec2 p=(vUv-.5)*2.;float k=pow(max(0.,1.-length(p)),1.9);float streak=pow(max(0.,1.-abs(p.x)*2.),4.)*pow(max(0.,1.-abs(p.y)),2.);gl_FragColor=vec4(vec3(1.,.60,.27)*(.66*k+.45*wet*streak),phase*.48);}`});
 const poleG=new T.CylinderGeometry(.065,.11,6,5),bulbG=new T.SphereGeometry(.19,7,4),glowG=new T.PlaneGeometry(11,11),poolG=new T.PlaneGeometry(12,15);poolG.rotateX(-Math.PI/2);
 const batches=[],allLights=[];let total=0;
 const activeLights=[new T.PointLight(0xffcf9f,0,36,2),new T.PointLight(0xffdfb8,0,36,2)];root.add(...activeLights);
 for(const [key,points] of sectors){if(!points.length)continue;
  allLights.push(...points);
  const pole=new T.InstancedMesh(poleG,poleMat,points.length),head=new T.InstancedMesh(bulbG,bulbMat,points.length),glow=new T.InstancedMesh(glowG,glowMat,points.length),pool=new T.InstancedMesh(poolG,poolMat,points.length);
  for(let i=0;i<points.length;i++){let p=points[i];d.rotation.set(0,0,0);d.scale.set(1,1,1);d.position.set(p.x,p.y+3,p.z);d.updateMatrix();pole.setMatrixAt(i,d.matrix);d.position.y=p.y+6;d.updateMatrix();head.setMatrixAt(i,d.matrix);glow.setMatrixAt(i,d.matrix);d.position.set(p.roadX,height(p.roadX,p.roadZ)+.85,p.roadZ);d.rotation.y=p.angle;d.updateMatrix();pool.setMatrixAt(i,d.matrix);}
  for(let m of [pole,head,glow,pool]){m.computeBoundingSphere();m.frustumCulled=true;m.visible=false;root.add(m)}
  // Billboard geometry extends outside the instance bounds; conservative radius.
  glow.boundingSphere.radius+=12;pool.boundingSphere.radius+=10;total+=points.length;batches.push({pole,head,glow,pool,bound:pole.boundingSphere});
 }
 const lampGridEnabled=new URLSearchParams(globalThis.location?.search||'').get('lampGrid')!=='off',lampIndex=lampGridEnabled?createNearbyLampIndex(allLights):null,nearest={};
 root.userData.stats={inferredLamps:total,visible:0,activeRealLights:0,nearbyCandidateChecks:0};
 root.userData.update=(camera,detail,light,wetness,bounce)=>{phase.value=light==='night'||light==='polar'?1:light==='dusk'?.52:0;wet.value=wetness;bulbMat.emissiveIntensity=phase.value*2.4;let n=0;
 for(const b of batches){const dist=Math.max(0,camera.position.distanceTo(b.bound.center)-b.bound.radius),close=dist<(detail==='high'?1500:650),far=dist<(detail==='high'?3200:1300);b.pole.visible=b.head.visible=close;b.glow.visible=far&&phase.value>0;b.pool.visible=close&&phase.value>0;if(b.glow.visible)n++;}root.userData.stats.visible=n;
 // Keep light count constant to avoid shader recompiles. Limit real lighting to two
 // lamps within 90 m of the camera; the rest use the mapped surfacing/pool decals.
 let a=null,b=null,da=90*90,db=da,checked=0;if(phase.value>0){if(lampIndex){lampIndex.query(camera.position,nearest);a=nearest.a;b=nearest.b;checked=nearest.checked;}else for(const p of allLights){checked++;let dx=p.x-camera.position.x,dy=p.y+6-camera.position.y,dz=p.z-camera.position.z,q=dx*dx+dy*dy+dz*dz;if(q<da){b=a;db=da;a=p;da=q;}else if(q<db){b=p;db=q;}}}root.userData.stats.nearbyCandidateChecks=checked;
 let count=0;for(let i=0;i<2;i++){const p=i===0?a:b,l=activeLights[i];if(p){l.position.set(p.x,p.y+6,p.z);l.intensity=phase.value*150;count++;}else l.intensity=0;}if(bounce?.intensity>0){const l=activeLights[1];if(l.intensity<=0)count++;l.position.copy(bounce.position);l.intensity=bounce.intensity;l.distance=18;l.color.set(0xffdfaf);}else{activeLights[1].distance=36;activeLights[1].color.set(0xffdfb8);}root.userData.stats.activeRealLights=count;};
 return root;
}
