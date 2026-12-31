import {runwayLighting} from './rain-lighting.js';
// Svolvær Helle runway: real mapped alignment and simplified grade, shared in world.js.
import * as T from './vendor/three.module.min.js';
import {AIRFIELD, noise} from './world.js';

// Original tileable, colour/roughness/normal textures, generated once locally.
const atlasCache=new Map();
function surfaceAtlas(kind){
 if(atlasCache.has(kind))return atlasCache.get(kind);
 const n=128,a=new Uint8Array(n*n*4),nm=new Uint8Array(n*n*4),rm=new Uint8Array(n*n*4),he=new Float32Array(n*n);
 const byte=v=>Math.max(0,Math.min(255,Math.round(v*255)));
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){const u=x/n,v=y/n,i=y*n+x,k=i*4;let grit=noise(x*.89+11,y*.82+31),coarse=noise(u*14+5,v*14+2),wash=noise(u*4+3,v*4+6),t=.86+.085*wash+.065*grit,rough=.9,h=(grit-.5)*.20+(coarse-.5)*.13;
  if(kind==='asphalt'){t=.79+.11*wash+.09*coarse+.09*grit;rough=.79+.12*grit;h*=.9;}
  else if(kind==='apron'){const j=Math.min(x,n-x,y,n-y),joint=1-Math.min(1,j/.9);t=.82+.11*wash+.059*grit-.22*joint;rough=.86+.08*grit;h=(grit-.5)*.08-.12*joint;}
  else if(kind==='shoulder'){t=.77+.15*wash+.10*coarse+.10*grit;h*=1.65;}
  else if(kind==='mark'){let worn=noise(u*24+12,v*24+16);t=.93+.05*grit-.23*Math.pow(1-worn,4);rough=.88;h=(grit-.5)*.04;}
  else if(kind==='metal'){let seam=Math.exp(-.5*Math.pow(Math.min(x,n-x)/1.5,2));t=.87+.075*wash+.02*grit-.11*seam;rough=.66+.13*grit;h=.03*Math.sin(u*Math.PI*2)-seam*.15;}
  else if(kind==='roof'){let rib=Math.pow(.5+.5*Math.cos(u*Math.PI*2*8),14);t=.81+.09*wash+.04*grit+.09*rib;rough=.69+.16*grit;h=.25*rib;}
  a.set([byte(t),byte(t),byte(t),255],k);rm.set([byte(rough),byte(rough),byte(rough),255],k);he[i]=h;
 }
 const at=(x,y)=>he[((y+n)%n)*n+(x+n)%n];
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){let dx=(at(x+1,y)-at(x-1,y))*.8,dy=(at(x,y+1)-at(x,y-1))*.8,l=Math.hypot(dx,dy,1);nm.set([byte(.5-.5*dx/l),byte(.5-.5*dy/l),byte(.5+.5/l),255],(y*n+x)*4);}
 function tex(data,color){const t=new T.DataTexture(data,n,n,T.RGBAFormat);t.colorSpace=color;t.wrapS=t.wrapT=T.RepeatWrapping;t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=2;t.needsUpdate=true;return t;}
 const ans={map:tex(a,T.SRGBColorSpace),normalMap:tex(nm,T.NoColorSpace),roughnessMap:tex(rm,T.NoColorSpace),normalScale:new T.Vector2(kind==='shoulder'?.36:.21,kind==='shoulder'?.36:.21)};atlasCache.set(kind,ans);return ans;
}
function mapped(g,mat){const tile=mat.userData.tile;if(!tile)return;const pos=g.attributes.position,norm=g.attributes.normal,uv=g.attributes.uv;for(let i=0;i<pos.count;i++){const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i),nx=Math.abs(norm.getX(i)),ny=Math.abs(norm.getY(i)),nz=Math.abs(norm.getZ(i));uv.setXY(i,(ny>.6?x:nx>nz?z:x)/tile,(ny>.6?z:y)/tile);}uv.needsUpdate=true;}


export function makeAirport(A=AIRFIELD){
 const root=new T.Group();root.name=A.name+' runway (simplified game grade)';root.position.set(A.x,A.height,A.z);root.rotation.order='YXZ';root.rotation.y=-(A.heading||0);root.rotation.x=-Math.atan(A.slope||0);
 const standard=(color,roughness=.93,kind=null,tile=1,metalness=0)=>{const m=new T.MeshStandardMaterial({color,roughness,metalness,...(kind?surfaceAtlas(kind):{})});if(kind)m.userData.tile=tile;return m};
 const asphalt=standard(0x41474b,.88,'asphalt',8),shoulder=standard(0x74786c,1,'shoulder',5),white=standard(0xf1e9d3,.64,'mark',2),frame=standard(0x26343c,.79,'metal',1,0);
 const wetU={value:0},lampMats=[],groundGlows=[];
 // Dry runway remains rough with two softly polished wheel paths. Rain
 // darkens porous asphalt and lowers roughness without modifying geometry.
 function weatherMaterial(material,mode='shoulder'){
  const tracks=mode==='asphalt',paint=mode==='paint',target=tracks?.40:paint?.43:.52;
  material.onBeforeCompile=shader=>{
   shader.uniforms.uRunwayWet=wetU;
   shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vRunwayLocal;').replace('#include <begin_vertex>','#include <begin_vertex>\nvRunwayLocal=position;');
   shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
    uniform float uRunwayWet; varying vec3 vRunwayLocal;
    float rwHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
    float rwNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(rwHash(i),rwHash(i+vec2(1,0)),f.x),mix(rwHash(i+vec2(0,1)),rwHash(i+1.),f.x),f.y);}
   `).replace('#include <map_fragment>',`#include <map_fragment>
    float track=${tracks?'exp(-pow((abs(vRunwayLocal.x)-1.9)/.75,2.))':'0.'};
    float worn=rwNoise(vRunwayLocal.xz*vec2(.32,.11));
    float saturated=rwNoise(vRunwayLocal.xz*vec2(.19,.13)+vec2(4.8,8.2));
    float puddle=${tracks?'smoothstep(.69,.93,saturated+uRunwayWet*.07)*smoothstep(.52,.96,uRunwayWet)':'0.'};
    diffuseColor.rgb*=mix(1.,.91+.03*worn,track)*mix(1.,${paint?'.84':'.59+.10*saturated'},uRunwayWet);
    diffuseColor.rgb*=mix(1.,.78,puddle);
   `).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
    float targetR=${target.toFixed(3)}+.035*(saturated-.5);
    roughnessFactor=mix(roughnessFactor,roughnessFactor*.79,track*(1.-uRunwayWet));
    roughnessFactor=mix(roughnessFactor,targetR,uRunwayWet);
    roughnessFactor=mix(roughnessFactor,.28,puddle);
   `).replace('#include <normal_fragment_maps>',T.ShaderChunk.normal_fragment_maps.replace('mapN.xy *= normalScale;','mapN.xy *= normalScale*mix(1.,.76,uRunwayWet)*mix(1.,.58,puddle);'));
  };material.customProgramCacheKey=()=> 'runway-v18-porous-film-'+mode;
 }
 weatherMaterial(asphalt,'asphalt');weatherMaterial(shoulder,'shoulder');weatherMaterial(white,'paint');
 // Layered surfaces are only centimetres apart, but distant depth precision is coarser.
 // Use raster depth bias (not taller physical geometry) to prevent shimmering.
 for(const [m,bias] of [[shoulder,-1],[asphalt,-3],[white,-8]]){m.polygonOffset=true;m.polygonOffsetFactor=-1;m.polygonOffsetUnits=bias;}
 const mats=new Map();
 function slab(x,z,w,l,mat,y=.065){let g=new T.PlaneGeometry(w,l);g.rotateX(-Math.PI/2);g.translate(x,y,z);mapped(g,mat);if(!mats.has(mat))mats.set(mat,[]);mats.get(mat).push(g);}
 function box(x,y,z,w,h,l,mat,rz=0){const g=new T.BoxGeometry(w,h,l);if(rz)g.rotateZ(rz);g.translate(x,y,z);mapped(g,mat);if(!mats.has(mat))mats.set(mat,[]);mats.get(mat).push(g);}
 // Runway dimensions are shared with contact physics. Apron, taxi lane and shoulders are all on the same plateau.
 slab(0,0,A.runwayWidth+15,A.runwayLength+25,shoulder,.042);
 slab(0,0,A.runwayWidth,A.runwayLength,asphalt,.070);




 // Local worn centre rubber track, softly decaying at far end. Generated strip alpha texture.
 const rc=document.createElement('canvas');rc.width=128;rc.height=512;const rd=rc.getContext('2d'),rimg=rd.createImageData(128,512);
 for(let y=0;y<512;y++)for(let x=0;x<128;x++){let u=x/127*16-8,v=y/511,tyres=Math.max(Math.exp(-((u-1.6)**2)/.32),Math.exp(-((u+1.6)**2)/.32))*.94,patch=.52+.45*noise(x*.18,y*.15),touch=Math.max(Math.exp(-((v-.17)**2)/.02),Math.exp(-((v-.83)**2)/.02)),i=(y*128+x)*4;rimg.data.set([18,22,24,Math.round(Math.min(1,tyres*patch*touch*.45)*255)],i);}
 rd.putImageData(rimg,0,0);const rtex=new T.CanvasTexture(rc);rtex.colorSpace=T.SRGBColorSpace;const rubber=new T.Mesh(new T.PlaneGeometry(16,A.runwayLength-36),new T.MeshStandardMaterial({map:rtex,roughness:.9,metalness:0,transparent:true,depthWrite:false,opacity:.88,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-5}));rubber.rotation.x=-Math.PI/2;rubber.position.y=.082;root.add(rubber);
 // Threshold identification, one local two-number texture.
 const nc=document.createElement('canvas');nc.width=128;nc.height=128;const nd=nc.getContext('2d');nd.fillStyle='#eee6d5';nd.textAlign='center';nd.textBaseline='middle';nd.font='bold 99px Arial';nd.fillText('36',64,65);const nt=new T.CanvasTexture(nc);nt.colorSpace=T.SRGBColorSpace;const mt=new T.MeshStandardMaterial({map:nt,roughness:.64,metalness:0,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-10});
 function number(z,opposite=false){const t=opposite?nt.clone():nt;if(opposite){const alt=document.createElement('canvas');alt.width=alt.height=128;const d=alt.getContext('2d');d.fillStyle='#eee6d5';d.textAlign='center';d.textBaseline='middle';d.font='bold 99px Arial';d.fillText('18',64,65);t.image=alt;t.needsUpdate=true;}const m=new T.Mesh(new T.PlaneGeometry(11,11),opposite?mt.clone():mt);m.material.map=t;m.rotation.set(-Math.PI/2,0,opposite?Math.PI:0);m.position.set(0,.101,z);root.add(m);}
 if(A.id!=='leknes'){number(A.threshold-32);number(-A.threshold+32,true);}
 for(let side of[-1,1]){
  slab(side*(A.runwayWidth/2-2.3),0,.40,A.runwayLength-36,white,.094);
  for(let z of[-A.threshold+9,A.threshold-9])
   for(let i=0;i<4;i++)slab(side*(2.5+i*2.9),z,1.1,12,white,.096);
 }
 for(let z=-A.threshold+67;z<=A.threshold-67;z+=34)slab(0,z,0.7,16,white,.097);
 // Local colour-coded lights. Instanced, no expensive point-light count.
 const colors=[0xe6d9a0,0x78cece,0xb9edbe,0xd34d3c];
 const lamps=[[],[],[],[]];
 for(let z=-A.runwayLength/2+10;z<=A.runwayLength/2-10;z+=42)for(let side of[-1,1])lamps[0].push([side*(A.runwayWidth/2+3),.23,z]);
 for(let x=-12;x<=12;x+=4)for(let z of[-A.threshold,A.threshold])lamps[2].push([x,.28,z]);for(let x=-12;x<=12;x+=4)for(let z of[-A.runwayLength/2,A.runwayLength/2])lamps[3].push([x,.28,z]);

 const glowC=document.createElement('canvas');glowC.width=glowC.height=64;const gd=glowC.getContext('2d'),gg=gd.createRadialGradient(32,32,1,32,32,31);gg.addColorStop(0,'rgba(255,255,255,.72)');gg.addColorStop(.24,'rgba(255,255,255,.28)');gg.addColorStop(1,'rgba(255,255,255,0)');gd.fillStyle=gg;gd.fillRect(0,0,64,64);const glowTex=new T.CanvasTexture(glowC);
 const all=lamps.flat(),bg=new T.InstancedMesh(new T.BoxGeometry(.40,.15,.40),frame,all.length),mx=new T.Matrix4();all.forEach((p,j)=>bg.setMatrixAt(j,mx.makeTranslation(p[0],.15,p[2])));bg.computeBoundingSphere();root.add(bg);
 lamps.forEach((points,i)=>{if(!points.length)return;const lm=new T.MeshStandardMaterial({color:colors[i],roughness:.12,metalness:0,emissive:colors[i],emissiveIntensity:.12});lampMats.push(lm);const m=new T.InstancedMesh(new T.CylinderGeometry(.15,.19,.19,6),lm,points.length),mat=new T.Matrix4();points.forEach((p,j)=>m.setMatrixAt(j,mat.makeTranslation(p[0],p[1]+.02,p[2])));m.computeBoundingSphere();root.add(m);
  const g=new T.PlaneGeometry(i===2?4.4:3.3,i===2?4.4:3.3);g.rotateX(-Math.PI/2);const glow=new T.InstancedMesh(g,new T.MeshBasicMaterial({color:colors[i],map:glowTex,transparent:true,depthWrite:false,blending:T.AdditiveBlending,opacity:.45,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-9}),points.length);points.forEach((p,j)=>glow.setMatrixAt(j,mat.makeTranslation(p[0],.106,p[2])));glow.computeBoundingSphere();glow.renderOrder=1;
  glow.visible=false;groundGlows.push(glow);root.add(glow);
 });
 // One batched halo and one wet-only elongated reflection card set.
 // Both are actual runway light colours; no general full-screen fog/bloom pass.
 const lightFX=new T.Group(),haloScale={value:1},haloPixels={value:0},haloHeight={value:280},haloMat=new T.MeshBasicMaterial({color:0xffffff,map:glowTex,transparent:true,depthWrite:false,blending:T.AdditiveBlending,opacity:.5});
 haloMat.onBeforeCompile=shader=>{shader.uniforms.uHaloScale=haloScale;shader.uniforms.uHaloPixels=haloPixels;shader.uniforms.uHaloHeight=haloHeight;shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nuniform float uHaloScale,uHaloPixels,uHaloHeight;').replace('#include <project_vertex>',`vec4 mvPosition=modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.);// Keep a subpixel physical light's emissive image visible at the actual framebuffer resolution.
 float minScale=2.0*abs(mvPosition.z)*uHaloPixels/(2.8*max(1.0,uHaloHeight)*projectionMatrix[1][1]);
 mvPosition.xy+=position.xy*max(uHaloScale,minScale);gl_Position=projectionMatrix*mvPosition;`);};haloMat.customProgramCacheKey=()=> 'runway-camera-halo-v2-pixel-footprint';
 const halo=new T.InstancedMesh(new T.PlaneGeometry(2.8,2.8),haloMat,all.length),streakGeo=new T.PlaneGeometry(1.25,6.7);streakGeo.rotateX(-Math.PI/2);
 const streakMat=new T.MeshBasicMaterial({color:0xffffff,map:glowTex,transparent:true,depthWrite:false,blending:T.AdditiveBlending,opacity:.0,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-9});
 const streak=new T.InstancedMesh(streakGeo,streakMat,all.length);let nn=0;
 lamps.forEach((points,i)=>points.forEach(p=>{let color=new T.Color(colors[i]);halo.setMatrixAt(nn,mx.makeTranslation(p[0],p[1]+.16,p[2]));halo.setColorAt(nn,color);streak.setMatrixAt(nn,mx.makeTranslation(p[0],.109,p[2]));streak.setColorAt(nn,color);nn++;}));
 halo.computeBoundingSphere();streak.computeBoundingSphere();halo.renderOrder=3;streak.renderOrder=2;halo.visible=false;streak.visible=false;lightFX.add(halo,streak);root.add(lightFX);
 root.userData.effectInfo={runwayWeather:true,wetAsphaltRoughness:[.28,.435],wetPaintRoughness:.43,dryPaintRoughness:.64,dryAsphaltRoughness:.88,wetNormalFlattening:true,reflectivePaint:true,wetPatchGrunge:true,polishedTyreTracks:true,fogHalo:true,wetLampStreak:true,actualLights:all.length};
 root.userData.update=(camera,detail='low',wet=0,light='day',fogDensity=.000045,pixelHeight=280,rain=0)=>{
  wetU.value=Math.max(0,Math.min(1,Number(wet)||0));let dark=['night','dusk','polar'].includes(light),pos=camera.position||camera,dist=Math.max(0,pos.distanceTo(root.position)-A.runwayLength*.50),range=detail==='high'?2200:1350,mist=Math.max(0,Math.min(1.2,(fogDensity-.000043)*3700));
  if(!(Number(rain)>0)){
  for(const m of lampMats)m.emissiveIntensity=dark?1.32:.065;
  for(const glow of groundGlows){glow.visible=dark&&dist<range;glow.material.opacity=(.28+.18*wetU.value+.14*mist)*Math.max(.15,1-dist/range);}
  // All emitters remain at the true modeled runway locations and depth-tested.
  // Only the image footprint of distant existing lights changes, not a mesh or navigation marker.
  const fade01=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)};
  const distant=fade01((dist-350)/350),farRange=1-fade01((dist-5000)/1500);
  const nearOpacity=(.45+.23*mist)*Math.max(.10,1-dist/(detail==='high'?1550:780));
  const farOpacity=(dark?.55:wetU.value>.12?.42:.36)*Math.exp(-Math.max(.00007,fogDensity)*dist*.8)*farRange;
  haloPixels.value=distant*(dark?2:1.5);haloHeight.value=Math.max(1,pixelHeight||280);haloScale.value=1+.68*mist;
  haloMat.opacity=(dark?nearOpacity*(1-distant):0)+farOpacity*distant;
  halo.visible=haloMat.opacity>.005&&(dark||distant>.001)&&dist<6500;
  streak.visible=dark&&wetU.value>.12&&dist<(detail==='high'?1200:650);streakMat.opacity=.36*wetU.value*Math.max(.12,1-dist/(detail==='high'?1200:650));
  root.userData.effectInfo.wetness=wetU.value;root.userData.effectInfo.haloVisible=halo.visible;root.userData.effectInfo.haloPixels=haloPixels.value;root.userData.effectInfo.haloOpacity=haloMat.opacity;root.userData.effectInfo.streakVisible=streak.visible;
  root.userData.effectInfo.lampIntensity=dark?1.32:.065;return;
  }
  const lamps=runwayLighting(rain,fogDensity,dark),boost=lamps.compensation,lit=dark||boost>.015;
  for(const m of lampMats)m.emissiveIntensity=lamps.intensity;
  for(const glow of groundGlows){glow.visible=lit&&dist<range;glow.material.opacity=(dark?1:boost)*(.28+.18*wetU.value+.14*mist)*Math.max(.15,1-dist/range);}
  // All emitters remain at the true modeled runway locations and depth-tested.
  // Only the image footprint of distant existing lights changes, not a mesh or navigation marker.
  const fade01=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)};
  const distant=fade01((dist-350)/350),farRange=1-fade01((dist-5000)/1500);
  const nearOpacity=(dark?.48:0)+boost*(dark?.46:.94);
  const farOpacity=lamps.opacity*Math.exp(-Math.max(.00007,fogDensity)*dist*.30)*farRange;
  haloPixels.value=lamps.pixels*Math.max(distant,boost);haloHeight.value=Math.max(1,pixelHeight||280);haloScale.value=.8+.55*mist;
  haloMat.opacity=Math.min(1,nearOpacity*(1-distant)+farOpacity*distant);
  halo.visible=haloMat.opacity>.005&&(lit||distant>.001)&&dist<6500;
  streak.visible=lit&&wetU.value>.12&&dist<(detail==='high'?1200:650);streakMat.opacity=((dark?.36:0)+.48*boost)*wetU.value*Math.max(.12,1-dist/(detail==='high'?1200:650));
  root.userData.effectInfo.lampIntensity=lamps.intensity;root.userData.effectInfo.wetness=wetU.value;root.userData.effectInfo.haloVisible=halo.visible;root.userData.effectInfo.haloPixels=haloPixels.value;root.userData.effectInfo.haloOpacity=haloMat.opacity;root.userData.effectInfo.streakVisible=streak.visible;
 };
 // Merge procedural primitives per material instead of one draw call per stripe.
 for(const [mat,gs]of mats){const pos=[],normal=[],uv=[],ix=[];let n=0;for(const g of gs){pos.push(...g.attributes.position.array);normal.push(...g.attributes.normal.array);uv.push(...g.attributes.uv.array);for(let i=0;i<g.index.count;i++)ix.push(n+g.index.getX(i));n+=g.attributes.position.count;g.dispose();}const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('normal',new T.Float32BufferAttribute(normal,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(ix);g.computeBoundingSphere();root.add(new T.Mesh(g,mat));}
 return root;
}

// Small close contact shadow: one generated soft alpha texture, no dynamic shadow pass.
export function makeAirfieldContactShadow(){
 const c=document.createElement('canvas');c.width=128;c.height=64;const d=c.getContext('2d');
 const ellipse=(x,y,rx,ry,a)=>{d.save();d.translate(x,y);d.scale(rx,ry);const g=d.createRadialGradient(0,0,0,0,0,1);g.addColorStop(0,'rgba(0,0,0,'+a+')');g.addColorStop(.61,'rgba(0,0,0,'+a*.48+')');g.addColorStop(1,'rgba(0,0,0,0)');d.fillStyle=g;d.fillRect(-1,-1,2,2);d.restore()};
 // Wing, fuselage, empennage and tyre contact shape, feathered rather than a single oval.
 ellipse(64,33,54,10,.57);ellipse(64,31,13,28,.72);ellipse(64,53,22,7,.46);ellipse(54.5,28,5.5,5.3,.91);ellipse(73.5,28,5.5,5.3,.91);ellipse(64,55,3.4,3.9,.75);
 const tex=new T.CanvasTexture(c);const m=new T.Mesh(new T.PlaneGeometry(12,7),new T.MeshBasicMaterial({map:tex,transparent:true,opacity:.66,depthWrite:false}));m.rotation.x=-Math.PI/2;m.renderOrder=1;return m;
}
