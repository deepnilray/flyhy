import {exactStaticFloatAttribute} from './exact-static-float-attribute.js';
import {prepareJetty,fitJetty} from './environment-assets.js';
import {makeRoadFollowers,syncRoadFollowers} from './road-follow.js';
import {safeRoadRibbonFrames,roadRibbonQuad} from './road-ribbon.js';
// Original renderer for actual OSM-derived geometry. Data is separate ODbL-1.0.
import * as T from './vendor/three.module.min.js';
import {compactImmutableGeoBacking,makeGeoBackingStats} from './immutable-geo-backing.js';
import {terrainHeight,terrainColor,inAirfield,mappedSurface} from './world.js';
import {makeTownLighting} from './town-lighting.js';
import {LofotenOSM} from './lofoten-osm-data.js';
import {toWorld} from './lofoten-terrain.js';
const theta=.22313345317671715,C=Math.cos(theta),S=Math.sin(theta);
const local=p=>[C*p[0]*.1-S*p[1]*.1,-S*p[0]*.1-C*p[1]*.1];
const wall=[0xc9c9bb,0xc7aa8c,0xa7674e,0xaeb1a8,0xd2ccb8,0x8e4b3d,0x9ca9ab,0xb29169],roofs=[0x755449,0x8d4038,0x50565a,0x63676b,0x524c47,0x6c797e,0x875648];
const mix=(c,v)=>new T.Color(c).multiplyScalar(v);
const bbox=(pts)=>{let l=Infinity,r=-Infinity,t=Infinity,b=-Infinity;for(const [x,z]of pts){l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,z);b=Math.max(b,z)}return{x:(l+r)/2,z:(t+b)/2,w:r-l,l:b-t}};
// Shared original UV atlas: 4x3 cells, 64 texels per cell. Geometry uses
// continuous face-local/world-metre UVs; shader repeats inside one material cell.
// 0 plaster, 1 coated roof, 2 road, 3 stone, 4 timber facade, 5 glass,
// 6 road paint, 7 pier timber, 8 concrete courtyard/apron, 9 architectural trim.
const G_KIND={plaster:0,roof:1,road:2,stone:3,timber:4,glass:5,paint:6,pier:7,concrete:8,trim:9,turf:10};
const repeats=[4.2,5.0,4.5,2.2,4.0,2.5,3.2,4.0,3.7,2.1,4.5];
// View factor from a point on a vertical wall to a perpendicular, infinitely
// long horizontal overhang of finite width. Derived by integrating the
// cosine-weighted blocked hemisphere. The .72 scale conservatively allows
// finite edge length and local reflected light; only indirect light is reduced.
export function soffitOcclusion(distance,width){
 const d=Math.max(0,distance),w=Math.max(0,width);
 return w>0?.36*(1-d/Math.hypot(d,w)):0;
}
function geoAtlas(){
 const w=256,h=192,n=64,color=new Uint8Array(w*h*4),normal=new Uint8Array(w*h*4),rough=new Uint8Array(w*h*4);
 function hash(i,j,k){let x=Math.imul(i+31+386*k,374761393)^Math.imul(j+91,668265263);x=Math.imul(x^(x>>>13),1274126177);return((x^(x>>>16))>>>0)/4294967295}
 const floor=(v,a=0,b=255)=>Math.round(Math.max(a,Math.min(b,v)));
 function cell(x,y,k){x=(x+n)%n;y=(y+n)%n;const a=x/n,b=y/n,g=hash(x,y,k),q=hash((x>>2),y>>2,k),v=Math.sin(a*Math.PI*2*4)*Math.sin(b*Math.PI*2*3),grain=(g-.5)*.6+(q-.5)*.4;
  let height=0,tint=247,r=.92;
  switch(k){
   case 0:height=.10*grain+.035*v;tint=245+grain*13+v*3;r=.86+grain*.08;break;
   case 1:height=.12*Math.sin(a*Math.PI*2*12)+grain*.055;tint=246+Math.sin(a*Math.PI*2*12)*6+grain*8;r=.57+grain*.16+.07*v;break;
   case 2:height=.12*grain+.03*v;tint=239+grain*20+v*4;r=.89+grain*.12;break;
   case 3:height=.20*grain+.08*v;tint=234+grain*24+v*7;r=.93+grain*.06;break;
   case 4:{let seam=Math.pow(Math.max(0,Math.cos(b*Math.PI*2*12)),18);height=-.16*seam+.045*grain;tint=246-14*seam+grain*12;r=.80+grain*.12;break}
   case 5:height=.001*grain;tint=253+grain*2;r=.10+grain*.016;break;
   case 6:height=.045*grain;tint=249+grain*8;r=.91+grain*.06;break;
   case 7:{let seam=Math.pow(Math.max(0,Math.cos(a*Math.PI*2*9)),22);height=-.15*seam+.06*grain;tint=240-13*seam+grain*16;r=.86+grain*.08;break}
   case 8:height=.045*grain+.018*v;tint=247+grain*13+v*3;r=.80+grain*.12;break;
   case 9:height=.025*grain;tint=249+grain*7;r=.63+grain*.10;break;
   case 10:height=.13*grain;tint=238+grain*20+v*3;r=.92+grain*.08;break;
  }return{height,tint,r};}
 for(let k=0;k<12;k++)for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const idx=(((k>>2)*n+y)*w+(k%4)*n+x)*4,v=cell(x,y,k),dx=cell(x+1,y,k).height-cell(x-1,y,k).height,dy=cell(x,y+1,k).height-cell(x,y-1,k).height,nx=-dx*1.8,ny=-dy*1.8,l=Math.hypot(nx,ny,1);
  color[idx]=color[idx+1]=color[idx+2]=floor(v.tint);color[idx+3]=255;
  normal[idx]=floor((nx/l*.5+.5)*255);normal[idx+1]=floor((ny/l*.5+.5)*255);normal[idx+2]=floor((1/l*.5+.5)*255);normal[idx+3]=255;
  rough[idx]=rough[idx+1]=rough[idx+2]=floor(v.r*255);rough[idx+3]=255;
 }
 const make=(raw,srgb=false)=>{const t=new T.DataTexture(raw,w,h,T.RGBAFormat);t.colorSpace=srgb?T.SRGBColorSpace:T.NoColorSpace;t.generateMipmaps=true;t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;t.wrapS=t.wrapT=T.ClampToEdgeWrapping;t.needsUpdate=true;return t;};
 return{map:make(color,true),normalMap:make(normal),roughnessMap:make(rough)};
}
function makeGeoMaterial(wet){
 const maps=geoAtlas(),mat=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:1,metalness:0,...maps,normalScale:new T.Vector2(.38,.38)});
 const wetU={value:0},nightU={value:0},timeU={value:0},rainU={value:0};
 mat.onBeforeCompile=shader=>{
  shader.uniforms.uGeoWet=wetU;shader.uniforms.uGeoNight=nightU;shader.uniforms.uGeoTime=timeU;shader.uniforms.uGeoRain=rainU;
  shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nattribute float geoKind; attribute vec2 geoRoad; attribute vec4 geoFacade; varying float vGeoKind; varying vec2 vGeoRoad; varying vec4 vGeoFacade; varying vec3 vGeoWorld;').replace('#include <begin_vertex>','#include <begin_vertex>\nvGeoKind=geoKind; vGeoRoad=geoRoad; vGeoFacade=geoFacade; vGeoWorld=(modelMatrix*vec4(position,1.)).xyz;');
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
   uniform float uGeoWet,uGeoNight,uGeoTime,uGeoRain; varying float vGeoKind; varying vec2 vGeoRoad; varying vec4 vGeoFacade; varying vec3 vGeoWorld;
   vec2 geoAtlasUv(vec2 uv){float k=floor(vGeoKind+.5);vec2 tile=vec2(mod(k,4.),floor(k/4.));return (tile+vec2(.024)+fract(uv)*.952)/vec2(4.,3.);}
   vec4 geoSample(sampler2D t,vec2 uv){vec2 f=vec2(.238,.3173333333);return textureGrad(t,geoAtlasUv(uv),dFdx(uv)*f,dFdy(uv)*f);}
   float geoNoise(vec2 p){vec2 f=fract(p),i=floor(p);f=f*f*(3.-2.*f);return mix(mix(fract(sin(dot(i,vec2(127.1,311.7)))*43758.5453),fract(sin(dot(i+vec2(1.,0.),vec2(127.1,311.7)))*43758.5453),f.x),mix(fract(sin(dot(i+vec2(0.,1.),vec2(127.1,311.7)))*43758.5453),fract(sin(dot(i+vec2(1.),vec2(127.1,311.7)))*43758.5453),f.x),f.y);}
   float geoIs(float k){return 1.-step(.49,abs(vGeoKind-k));}
   float geoHash(vec2 id){return fract(sin(dot(id,vec2(127.1,311.7)))*43758.5453);}
   float geoRect(vec2 p,vec2 lo,vec2 hi,vec2 aa){vec2 a=smoothstep(lo-aa,lo+aa,p)*(1.-smoothstep(hi-aa,hi+aa,p));return a.x*a.y;}
  `);
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',T.ShaderChunk.map_fragment.replace('texture2D( map, vMapUv )','geoSample(map, vMapUv)')+`\nfloat paving=geoIs(2.)+geoIs(8.),roofMask=geoIs(1.),wallMask=geoIs(0.)+geoIs(4.);
   float damp=uGeoWet*clamp(paving+.68*roofMask+.45*geoIs(3.)+.34*geoIs(7.),0.,1.);
   diffuseColor.rgb*=mix(1.,.61,damp);
   float roadMask=geoIs(2.)*step(.5,vGeoRoad.y);
   float track=exp(-pow((abs(vGeoRoad.x)-.28)*10.,2.))*roadMask;
   float roadWear=geoNoise(vGeoWorld.xz*.48);
   float edge=smoothstep(.83,1.,abs(vGeoRoad.x)+.075*(roadWear-.5))*roadMask;
   float lowSpot=geoNoise(vGeoWorld.xz*.19+vec2(9.1,2.3));
   float puddle=paving*smoothstep(.58,.84,lowSpot+uGeoWet*.15)*smoothstep(.42,.90,uGeoWet)*(1.-edge);
   diffuseColor.rgb*=mix(1.,.70,puddle);
   // Subtle, world-aligned concrete construction joints; fixed metre coordinates
   // avoid per-triangle diagonal projection seams on the triangulated mapped apron.
   float concrete=geoIs(8.);
   if(concrete>.5){
    vec2 cell=vGeoWorld.xz/vec2(3.8,4.6),localCell=fract(cell),id=floor(cell);
    vec2 jt=min(localCell,1.-localCell),jw=clamp(fwidth(cell)*.65,vec2(.002),vec2(.042));
    float joint=max(1.-smoothstep(.003,.006+jw.x,jt.x),1.-smoothstep(.003,.006+jw.y,jt.y));
    float jointFade=1.-smoothstep(55.,180.,distance(cameraPosition,vGeoWorld));
    float slabVariation=.95+.075*geoHash(id+.33);
    float concretePatch=geoNoise(vGeoWorld.xz*.25+vec2(41.2,9.7)),grit=geoNoise(vGeoWorld.xz*4.3);
    diffuseColor.rgb*=slabVariation*mix(.91,1.035,concretePatch)*mix(.965,1.015,grit);
    diffuseColor.rgb*=1.-joint*jointFade*.23;
   }
   float splash=0.;
   if(uGeoRain>.01&&puddle>.01&&distance(cameraPosition,vGeoWorld)<120.){
    vec2 cell=floor(vGeoWorld.xz*1.4),uv=fract(vGeoWorld.xz*1.4)-.5;
    float age=fract(uGeoTime*1.45+geoHash(cell)),r=length(uv),delta=r-age*.49;
    splash=exp(-delta*delta*1800.)*(1.-age)*puddle*uGeoRain*(1.-smoothstep(50.,120.,distance(cameraPosition,vGeoWorld)));
   }
   diffuseColor.rgb+=vec3(.025,.027,.03)*splash;
   diffuseColor.rgb*=mix(1.,1.10,track*(1.-uGeoWet*.45));
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.12,.124,.091)*(0.7+.5*roadWear),edge*.45);
   float largeVariation=geoNoise(vGeoWorld.xz*.064);
   diffuseColor.rgb*=mix(1.,.90+.16*largeVariation,wallMask+.3*paving);
   float rainStreak=pow(geoNoise(vec2(vMapUv.x*13.,vMapUv.y*.6)),5.)*wallMask;
   diffuseColor.rgb*=1.-(.09+.12*uGeoWet)*rainStreak;
   float paintWear=geoNoise(vGeoWorld.xz*3.);
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.065,.068,.061),geoIs(6.)*smoothstep(.61,.87,paintWear)*.7);
   // Per-facade metre coordinates, not absolute DSM height / world projections.
   // Footing shade is concentrated at the base and soffit shade under roof trim.
   float face=wallMask*step(.1,vGeoFacade.z)*step(.1,vGeoFacade.w);
   float plinthAO=(1.-smoothstep(.04,1.15,vGeoFacade.y))*face;
   float bakedSoffit=wallMask*step(.5,vGeoRoad.y);
   float soffitAO=(1.-smoothstep(.04,.48,vGeoFacade.w-vGeoFacade.y))*face*(1.-bakedSoffit);
   float cornerAO=(1.-smoothstep(.00,.20,min(vGeoFacade.x,vGeoFacade.z-vGeoFacade.x)))*face;
   diffuseColor.rgb*=1.-.30*plinthAO-.21*soffitAO-.10*cornerAO;
   // Tall-building inferred glazed floor rhythm, framed and recessed by
   // bounded facade-local reveals. Smaller homes use explicit sill/frame meshes.
   float tall=step(5.3,vGeoFacade.w)*step(5.,vGeoFacade.z);
   float floorWall=face*step(3.0,vGeoFacade.w)*step(4.,vGeoFacade.z);
   float nx=clamp(floor(vGeoFacade.z/4.),1.,6.),spacing=mix(vGeoFacade.z/nx,2.7,tall);
   vec2 floorUV=vec2(vGeoFacade.x/max(.1,spacing),vGeoFacade.y/2.9),winCell=fract(floorUV),winAA=clamp(fwidth(floorUV),vec2(.005),vec2(.10)),winID=floor(floorUV);
   float validWindow=step(.43,vGeoFacade.x)*step(.43,vGeoFacade.z-vGeoFacade.x)*step(.35,vGeoFacade.y)*step(.25,vGeoFacade.w-vGeoFacade.y)*max(tall,1.-step(2.87,vGeoFacade.y));
   float fw=mix(min(.44,(.75+.085)/max(.1,spacing)),.315,tall),iw=mix(min(.42,.75/max(.1,spacing)),.230,tall);
   float frameMask=floorWall*validWindow*geoRect(winCell,vec2(.5-fw,mix(.378,.20,tall)),vec2(.5+fw,mix(.824,.75,tall)),winAA);
   float recessMask=floorWall*validWindow*geoRect(winCell,vec2(.5-iw-.012,mix(.402,.25,tall)),vec2(.5+iw+.012,mix(.8,.70,tall)),winAA);
   float innerMask=floorWall*validWindow*geoRect(winCell,vec2(.5-iw,mix(.411,.285,tall)),vec2(.5+iw,mix(.790,.665,tall)),winAA);
   float mullion=geoRect(winCell,vec2(.485,mix(.411,.28,tall)),vec2(.515,mix(.79,.67,tall)),winAA);
   float windowMask=innerMask*(1.-mullion);
   float detailWeight=1.-smoothstep(.11,.43,max(fwidth(floorUV.x),fwidth(floorUV.y)));
   frameMask*=detailWeight;recessMask*=detailWeight;windowMask*=detailWeight;
   float rim=max(0.,frameMask-recessMask),reveal=max(0.,recessMask-innerMask);
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.29,.30,.28),rim*.81);
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.034,.041,.046),reveal*.94);
   // Dark room interior with a shallow view-dependent recess; physical
   // dielectric IBL reflection is retained by MeshStandardMaterial (metalness 0).
   vec3 viewDir=normalize(cameraPosition-vGeoWorld);
   vec2 interiorUV=winCell+vec2(viewDir.x+viewDir.z,viewDir.y)*.09;
   float interiorBack=geoRect(interiorUV,vec2(.32,.34),vec2(.62,.59),winAA);
   float interiorFloor=(1.-smoothstep(.34,.43,interiorUV.y));
   vec3 roomColor=mix(vec3(.018,.028,.039),vec3(.057,.071,.076),interiorBack*.43+interiorFloor*.14);
   diffuseColor.rgb=mix(diffuseColor.rgb,roomColor,windowMask*.98);
   float glassMask=clamp(windowMask+geoIs(5.),0.,1.);
   float litRnd=geoHash(winID+vec2(vGeoKind*13.,17.)),onset=geoHash(winID+vec2(83.,31.));
   float litWindow=windowMask*step(.77,litRnd)*step(onset,uGeoNight)*step(.01,uGeoNight);
   vec3 litColor=mix(vec3(.78,.43,.17),vec3(.55,.65,.67),step(.87,litRnd));
 `);
  shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',T.ShaderChunk.roughnessmap_fragment.replace('texture2D( roughnessMap, vRoughnessMapUv )','geoSample(roughnessMap,vRoughnessMapUv)')+'\nfloat wetTarget=.20+.035*geoIs(8.)-.02*roofMask;float wetSurface=uGeoWet*clamp(paving+roofMask+.40*geoIs(3.)+.42*geoIs(7.),0.,1.);roughnessFactor=mix(roughnessFactor,wetTarget,wetSurface);roughnessFactor*=mix(1.,.78,track*(1.-uGeoWet));roughnessFactor=mix(roughnessFactor,.12,puddle);roughnessFactor=max(roughnessFactor,min(.68,max(length(dFdx(vRoughnessMapUv)),length(dFdy(vRoughnessMapUv)))*.22));roughnessFactor=mix(roughnessFactor,.10,glassMask);');
  shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',T.ShaderChunk.normal_fragment_maps.replaceAll('texture2D( normalMap, vNormalMapUv )','geoSample(normalMap,vNormalMapUv)').replace('mapN.xy *= normalScale;','mapN.xy *= normalScale*mix(1.,.06,glassMask)*mix(1.,.58,wetSurface)*mix(1.,.24,puddle);'));
  // Reuse the existing road metadata on non-road wall vertices: negative
  // x is the baked occluded fraction, y=1 tags the real overhang case.
  // No new attribute, texture, lights or draw calls. Preserve direct sunlight.
  shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
   float cornerVisibility=1.+min(0.,vGeoRoad.x)*bakedSoffit;
   reflectedLight.indirectDiffuse*=cornerVisibility;
   reflectedLight.indirectSpecular*=cornerVisibility;`);
  shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance+=litColor*litWindow*(.55+.23*interiorBack);');
 };
 mat.customProgramCacheKey=()=> 'lofoten-geo-atlas-v17-wet-film-vertex-soffit';
 mat.userData.wet=wetU;mat.userData.night=nightU;mat.userData.time=timeU;mat.userData.rain=rainU;return mat;
}
function batch(){let p=[],c=[],uv=[],kinds=[],roads=[],facades=[],idx=[],followers=[],builtCount=0;const col=(v)=>v?.isColor?v:new T.Color(v);
 function add(a,k,kind,axis){p.push(...a);let q=col(k);c.push(q.r,q.g,q.b);const scale=repeats[Math.floor(kind+.5)]||4;if(axis===1||Math.floor(kind+.5)===G_KIND.concrete)uv.push(a[0]/scale,a[2]/scale);else if(axis===0)uv.push(a[2]/scale,a[1]/scale);else uv.push(a[0]/scale,a[1]/scale);kinds.push(kind);roads.push(0,0);facades.push(0,0,0,0);return p.length/3-1;}
 function axis(a,b,d){let u=b.map((v,i)=>v-a[i]),v=d.map((x,i)=>x-a[i]),x=Math.abs(u[1]*v[2]-u[2]*v[1]),y=Math.abs(u[2]*v[0]-u[0]*v[2]),z=Math.abs(u[0]*v[1]-u[1]*v[0]);return y>=x&&y>=z?1:x>z?0:2}
 const tri=(a,b,d,k,kind=0)=>{let e=axis(a,b,d),v=Array.isArray(k)?k:[k,k,k];idx.push(add(a,v[0],kind,e),add(b,v[1],kind,e),add(d,v[2],kind,e));};
 const quad=(a,b,d,e,k,kind=0,road=null,face=null,followOffset=null)=>{let x=axis(a,b,d),v=Array.isArray(k)?k:[k,k,k,k],i=add(a,v[0],kind,x),j=add(b,v[1],kind,x),l=add(d,v[2],kind,x),m=add(e,v[3],kind,x);if(road){for(const [ix,rj] of [[i,0],[j,1],[l,2],[m,3]]){roads[ix*2]=road[rj];roads[ix*2+1]=1;}}if(face){let [w,h,y0=0,y1=h]=face;for(const [ix,u,y]of[[i,0,y0],[j,w,y0],[l,w,y1],[m,0,y1]]){facades[ix*4]=u;facades[ix*4+1]=y;facades[ix*4+2]=w;facades[ix*4+3]=h;}}idx.push(i,j,l,i,l,m);if(followOffset!==null)followers.push(i,followOffset);};
 function mesh(mat){if(!idx.length)return null;let g=new T.BufferGeometry();
 // The three non-atlas material roles have known attribute contracts. This
 // keeps all positions/colors/indices, road-normal updates, and night onset
 // values intact. Unused attributes otherwise upload even to programs that
 // do not declare them. Fail open if a role ever acquires a mapped shader.
 const role=mat.userData.geoAttributeRole,prune=mat.userData.geoAttributePrune===true;
 const mapFree=!mat.map&&!mat.alphaMap&&!mat.normalMap&&!mat.roughnessMap&&!mat.metalnessMap&&!mat.bumpMap&&!mat.aoMap&&!mat.lightMap&&!mat.displacementMap&&!mat.emissiveMap&&!mat.envMap;
 const far=prune&&mapFree&&role==='far'&&mat.isMeshStandardMaterial;
 const ao=prune&&mapFree&&role==='ao'&&mat.isMeshBasicMaterial&&mat.transparent&&!followers.length;
 const night=prune&&mapFree&&role==='night'&&mat.isMeshBasicMaterial&&!followers.length;
 g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('color',new T.Float32BufferAttribute(c,3));
 if(!far&&!ao&&!night)g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 if(!far&&!ao)g.setAttribute('geoKind',exactStaticFloatAttribute(kinds,1));
 if(!far&&!ao&&!night)g.setAttribute('geoRoad',exactStaticFloatAttribute(roads,2));
 if(mat.userData?.wet)g.setAttribute('geoFacade',exactStaticFloatAttribute(facades,4));
 g.setIndex(idx);if(!ao&&!night)g.computeVertexNormals();g.computeBoundingSphere();let m=new T.Mesh(g,mat);m.frustumCulled=true;m.userData.roadFollowers=makeRoadFollowers(g,followers);followers=[];builtCount=idx.length/3;p=[];c=[];uv=[];kinds=[];roads=[];facades=[];idx=[];return m}
 return{tri,quad,mesh,count:()=>builtCount||idx.length/3};}
const point=(p,y)=>[p[0],y,p[1]];
const hash=id=>{let h=0;for(let ch of String(id))h=Math.imul(h^ch.charCodeAt(0),16777619);return h>>>0};
const area=r=>Math.abs(r.reduce((sum,p,i)=>sum+p[0]*r[(i+1)%r.length][1]-p[1]*r[(i+1)%r.length][0],0))*.5;
function inside(p,ring){let c=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){let a=ring[i],b=ring[j];if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])c=!c}return c}
function shapeTriangles(rings){
 const contour=rings[0].map(p=>new T.Vector2(...p)),holes=rings.slice(1).map(r=>r.map(p=>new T.Vector2(...p)));
 try{return T.ShapeUtils.triangulateShape(contour,holes)}catch{return[]}
}
function gable(b,r,h1,h2,k,wallColor,wallKind=0){
 if(r.length!==4)return false;
 const d=r.map((p,i)=>[r[(i+1)%4][0]-p[0],r[(i+1)%4][1]-p[1]]),len=d.map(v=>Math.hypot(...v));
 if(len.some(v=>v<3)||Math.min(...len)<4||Math.max(...len)>35)return false;
 for(let i=0;i<4;i++)if(Math.abs((d[i][0]*d[(i+1)%4][0]+d[i][1]*d[(i+1)%4][1])/(len[i]*len[(i+1)%4]))>.25)return false;
 if(len[0]>len[1])r=[r[1],r[2],r[3],r[0]];
 let a=[(r[0][0]+r[1][0])/2,(r[0][1]+r[1][1])/2],c=[(r[2][0]+r[3][0])/2,(r[2][1]+r[3][1])/2];
 // Inferred shallow overhang, roof only. Mapped wall footprint and obstacle polygon remain unchanged.
 const uLen=Math.hypot(r[1][0]-r[0][0],r[1][1]-r[0][1]),vLen=Math.hypot(r[3][0]-r[0][0],r[3][1]-r[0][1]),u=[(r[1][0]-r[0][0])/uLen,(r[1][1]-r[0][1])/uLen],v=[(r[3][0]-r[0][0])/vLen,(r[3][1]-r[0][1])/vLen];
 const eu=Math.min(.38,uLen*.075),ev=Math.min(.30,vLen*.045),ext=(p,s,t)=>[p[0]+u[0]*s*eu+v[0]*t*ev,p[1]+u[1]*s*eu+v[1]*t*ev];
 const o=[ext(r[0],-1,-1),ext(r[1],1,-1),ext(r[2],1,1),ext(r[3],-1,1)],aa=ext(a,0,-1),cc=ext(c,0,1),low=h1-.055;
 b.quad(point(o[0],low),point(o[3],low),point(cc,h2),point(aa,h2),mix(k,.92),G_KIND.roof);b.quad(point(aa,h2),point(cc,h2),point(o[2],low),point(o[1],low),k,G_KIND.roof);
 b.tri(point(r[0],h1),point(a,h2),point(r[1],h1),wallColor,wallKind);b.tri(point(r[2],h1),point(c,h2),point(r[3],h1),wallColor,wallKind);
 const fascia=mix(k,.46),soffit=mix(wallColor,.52);
 for(const i of [0,1]){const j=i===0?3:2;b.quad(point(o[i],low-.13),point(o[j],low-.13),point(o[j],low),point(o[i],low),fascia,G_KIND.trim);b.quad(point(r[i],h1-.13),point(r[j],h1-.13),point(o[j],low-.13),point(o[i],low-.13),soffit,G_KIND.trim)}
 for(const [p1,p2,pk]of [[o[0],aa,low],[o[1],aa,low],[o[3],cc,low],[o[2],cc,low]])b.quad(point(p1,pk-.10),point(p2,h2-.10),point(p2,h2),point(p1,pk),fascia,G_KIND.trim);
 return true
}
function drape(b,line,width,height,color,kind='',mark=false,maxStep=14,edges=null,roadLand=null){
 let startRendered=false,endRendered=false;
 for(let i=0;i<line.length-1;i++){let a=line[i],q=line[i+1],dx=q[0]-a[0],dz=q[1]-a[1],l=Math.hypot(dx,dz);if(l<.25)continue;
 const n=Math.ceil(l/maxStep),nx=-dz/l,nz=dx/l,p=(t,s)=>{if(!edges)return[a[0]+dx*t+nx*width*s,a[1]+dz*t+nz*width*s];const c=t===0?a:t===1?q:[a[0]+dx*t,a[1]+dz*t],v=t===0?edges[0]:t===1?edges[1]:[edges[0][0]+(edges[1][0]-edges[0][0])*t,edges[0][1]+(edges[1][1]-edges[0][1])*t];return[c[0]+2*s*v[0],c[1]+2*s*v[1]];};
 for(let j=0;j<n;j++){let t=j/n,u=(j+1)/n,pts,hy,clipped=0;
 if(edges&&kind===''){const v=roadRibbonQuad(a,q,width,t,u,edges,height,roadLand,inAirfield);if(v.reason)continue;pts=v.pts;hy=v.hy;clipped=v.clipped;}
 else{pts=[p(t,-.5),p(u,-.5),p(u,.5),p(t,.5)];if(pts.some(p=>inAirfield(...p,-1)))continue;hy=pts.map(p=>height(...p));const lo=Math.min(...hy),hi=Math.max(...hy);if(kind==='pier'||kind==='bridge'){hy=hy.map(y=>Math.max(1.8,y));if(hi>5)hy=hy.map(y=>Math.max(y,hi*.92))}else if(lo<-.15||hi-lo>Math.max(8,l*.75))continue;}
 const yoff=kind==='pier'?1.3:.55;
 b.quad(...pts.map((p,k)=>point(p,hy[k]+yoff)),color,kind==='pier'?G_KIND.pier:G_KIND.road,kind==='pier'?null:[-1,-1,1,1],null,kind===''?yoff:null);
 if(i===0&&j===0)startRendered=true;if(i===line.length-2&&j===n-1)endRendered=true;
 if(mark&&j%2===0&&width>5){let v=(t+u)/2,ss=.023;if(clipped){const c0=p(t,0),c1=p(u,0),min=Math.min(Math.hypot(pts[0][0]-c0[0],pts[0][1]-c0[1]),Math.hypot(pts[3][0]-c0[0],pts[3][1]-c0[1]),Math.hypot(pts[1][0]-c1[0],pts[1][1]-c1[1]),Math.hypot(pts[2][0]-c1[0],pts[2][1]-c1[1]));ss*=Math.min(1,min/(width*.5));}let r=[p(t,-ss),p(v,-ss),p(v,ss),p(t,ss)];b.quad(...r.map(q=>point(q,Math.max(kind==='bridge'?1.8:-.1,height(...q))+yoff+.05)),0xd1c9aa,G_KIND.paint,null,null,kind===''?yoff+.05:null)}
 }
 }
 return{startRendered,endRendered};
}
function roadBevelJoin(b,center,frame,height,land,color){
 if(!frame.bevel||!frame.prev||!frame.next||Math.abs(frame.turn)<1e-7)return false;
 const side=frame.turn>0?-1:1,p=[center[0]+frame.incoming[0]*side,center[1]+frame.incoming[1]*side],q=[center[0]+frame.outgoing[0]*side,center[1]+frame.outgoing[1]*side],pts=frame.turn>0?[center,p,q]:[center,q,p];
 if(pts.some(p=>inAirfield(...p,-1)||!land(...p)))return false;const hy=pts.map(p=>height(...p));if(Math.min(...hy)<-.15||Math.max(...hy)-Math.min(...hy)>8)return false;
 // Split the same outer bevel triangle at the external edge midpoint.
 // Both indexed faces are real and every road-follow corner has a valid
 // normal after LOD changes; no extra indices or new mapped footprint.
 const mid=[(pts[1][0]+pts[2][0])*.5,(pts[1][1]+pts[2][1])*.5],hm=height(...mid);
 if(inAirfield(...mid,-1)||!land(...mid)||hm<-.15||Math.max(...hy,hm)-Math.min(...hy,hm)>8)return false;
 const v=pts.map((p,i)=>point(p,hy[i]+.55));b.quad(v[0],v[1],point(mid,hm+.55),v[2],color,G_KIND.road,[0,side,side,side],null,.55);return true;
}
// Sample surrounding ground, not just within a building's DSM roof footprint. 
// 'land' may be supplied by the exact N50 shoreline owner.
const defaultLand=(x,z)=>{let k=mappedSurface(x,z).kind;return k===1||k===4||(!k&&terrainHeight(x,z)>.1)};
function groundEstimate(rings,bounds,height,land,h){
 const p=rings[0],samples=p.map(q=>height(...q)),inside=[...samples,height(bounds.x,bounds.z)].filter(Number.isFinite);
 if(!inside.length)return null;
 const lo=Math.min(...inside),hi=Math.max(...inside),edge=[],all=[];
 const rr=[...p,[bounds.x,bounds.z]],dry=rr.filter(q=>land(...q)).length;
 for(let r of[9,18,30])for(let i=0;i<12;i++){let a=i*Math.PI/6,xx=bounds.x+Math.cos(a)*(bounds.w*.5+r),zz=bounds.z+Math.sin(a)*(bounds.l*.5+r),v=height(xx,zz);if(Number.isFinite(v)&&land(xx,zz)&&v>-.7){edge.push(v);all.push([xx,zz,v]);}}
 if(!dry&&!edge.length&&hi<.4)return null;
 if(hi-lo>Math.max(23,Math.max(bounds.w,bounds.l)*.55))return null;
 // Lower quantile is robust to roof and DSM tree canopy spikes; use actual
 // dry terrain rather than raising an entire block. A small mapped boathouse
 // at the shoreline keeps its own footprint without filling the sea.
 edge.sort((a,b)=>a-b);inside.sort((a,b)=>a-b);
 let e=edge.length?edge[Math.floor((edge.length-1)*.30)]:inside[Math.floor((inside.length-1)*.30)];
 let center=inside[Math.floor((inside.length-1)*.55)],upper=inside[Math.floor((inside.length-1)*.75)];
 let ground=Math.max(.52,Math.min(e,Math.max(0,center))+.15,upper-Math.max(3,h*.8));
 if(!dry&&edge.length)ground=Math.max(.65,Math.min(ground,2.4));
 return{ground,lo:Math.min(lo,ground),upper,center:height(bounds.x,bounds.z),dry};
}
// Simplify small rings while retaining their true outline; no synthetic rectangle.
// Each dropped vertex must lie within tolerance of the adjacent retained edge.
function simplifyRing(r,tol=1.45){
 if(r.length<=4)return r;
 let a=r.slice(),change=true;
 while(change&&a.length>4){change=false;for(let i=0;i<a.length&&a.length>4;i++){let p=a[(i+a.length-1)%a.length],q=a[i],v=a[(i+1)%a.length],dx=v[0]-p[0],dz=v[1]-p[1],ll=dx*dx+dz*dz,t=ll?Math.max(0,Math.min(1,((q[0]-p[0])*dx+(q[1]-p[1])*dz)/ll)):0;
 if(Math.hypot(q[0]-p[0]-dx*t,q[1]-p[1]-dz*t)<tol){a.splice(i,1);change=true;i--;}}}
 return a;
}
// Continuous mitered flat-roof trim ring (bounded at sharp corners).
// Adjacent edges share exact outer vertices; no overlapping protruding ends.
function offsetTrimRing(r,w,side){
 return r.map((p,i)=>{const a=r[(i+r.length-1)%r.length],b=r[(i+1)%r.length],dx=p[0]-a[0],dz=p[1]-a[1],ex=b[0]-p[0],ez=b[1]-p[1],l1=Math.hypot(dx,dz),l2=Math.hypot(ex,ez);
  if(l1<.05||l2<.05)return p.slice();
  const n=[side*dz/l1,-side*dx/l1],m=[side*ez/l2,-side*ex/l2],sx=n[0]+m[0],sz=n[1]+m[1],d=Math.hypot(sx,sz);if(d<.10)return[p[0]+m[0]*w,p[1]+m[1]*w];
  const ux=sx/d,uz=sz/d,scale=Math.min(w*1.65,w/Math.max(.25,ux*m[0]+uz*m[1]));return[p[0]+ux*scale,p[1]+uz*scale];
 });
}
function coarseHouse(b,rings,base,roof,wc,rc){
 let rr=rings.map(r=>simplifyRing(r)),flat=rr.flat(),faces=shapeTriangles(rr);
 if(!faces.length){rr=rings;flat=rr.flat();faces=shapeTriangles(rr)}
 if(!faces.length)return false;
 for(let f of faces)b.tri(point(flat[f[0]],roof),point(flat[f[2]],roof),point(flat[f[1]],roof),rc);
 for(let r of rr)for(let i=0;i<r.length;i++){let p=r[i],q=r[(i+1)%r.length];b.quad(point(p,base),point(q,base),point(q,roof),point(p,roof),mix(wc,.84+(i%2)*.1))}
 return true;
}
function contactStrip(b,ring,height,land,base){
 let signed=ring.reduce((sum,p,i)=>sum+p[0]*ring[(i+1)%ring.length][1]-p[1]*ring[(i+1)%ring.length][0],0),sgn=signed>0?1:-1,count=0;
 const c=(a)=>new T.Color().setRGB(a,0,0);
 for(let i=0;i<ring.length;i++){
  let a=ring[i],q=ring[(i+1)%ring.length],dx=q[0]-a[0],dz=q[1]-a[1],l=Math.hypot(dx,dz);if(l<.4||l>95)continue;
  let w=Math.min(.94,Math.max(.55,l*.055)),nx=sgn*dz/l*w,nz=-sgn*dx/l*w,n=Math.max(1,Math.ceil(l/7.5));
  for(let j=0;j<n;j++){let t=j/n,u=(j+1)/n,p=[a[0]+dx*t,a[1]+dz*t],r=[a[0]+dx*u,a[1]+dz*u],pts=[p,r,[r[0]+nx,r[1]+nz],[p[0]+nx,p[1]+nz]],hs=pts.map(a=>height(...a));
   if(hs.some(v=>!Number.isFinite(v))||pts.some(p=>!land(...p))||Math.max(...hs)-Math.min(...hs)>4.1||Math.min(...hs)>base+3.5)continue;
   // A thin terrain-conforming, outward-fading decal; material is shared,
   // transparent, depth-tested and excluded from shadow-map casters.
   b.quad(...pts.map((p,j)=>point(p,hs[j]+.095)),[c(.58),c(.58),c(0),c(0)],G_KIND.stone);count++;
  }
 }return count;
}
function makeContactMaterial(){
 const m=new T.MeshBasicMaterial({color:0xffffff,vertexColors:true,transparent:true,depthWrite:false,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-4});
 m.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.a*=vColor.r;diffuseColor.rgb=vec3(0.);');};
 m.customProgramCacheKey=()=> 'lofoten-footing-ao-v13';return m;
}

// Henningsvær football polygon is mapped landuse pitch 264078112. Field
// markings/goals are visual estimates inside actual source outline.
function footballPitch(b,r,height,detail=true){
 if(r.length!==4)return false;
 const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]),lerp=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
 if(dist(r[0],r[1])>dist(r[1],r[2]))r=[r[1],r[2],r[3],r[0]];
 const w=(dist(r[0],r[1])+dist(r[2],r[3]))/2,L=(dist(r[1],r[2])+dist(r[3],r[0]))/2;
 if(w<40||w>90||L<75||L>135)return false;
 const q=(x,z)=>lerp(lerp(r[0],r[1],x/w),lerp(r[3],r[2],x/w),z/L);
 const p=(x,z,y=0)=>{let a=q(x,z);return point(a,height(...a)+.78+y)};
 const nx=Math.ceil(w/3),nz=Math.ceil(L/3);
 for(let i=0;i<nx;i++)for(let j=0;j<nz;j++){let x=w*i/nx,u=w*(i+1)/nx,z=L*j/nz,v=L*(j+1)/nz;b.quad(p(x,z),p(u,z),p(u,v),p(x,v),Math.floor((j+.5)*L/nz/7)%2?0x49734b:0x547e51,G_KIND.turf);}
 const stripe=(a,c,width=.16)=>{let l=dist(a,c);if(l<.001)return;const n=Math.ceil(l/2.5),u=[-(c[1]-a[1])*width/(2*l),(c[0]-a[0])*width/(2*l)],off=(q,s)=>p(q[0]+u[0]*s,q[1]+u[1]*s,.06);for(let i=0;i<n;i++){let x=lerp(a,c,i/n),y=lerp(a,c,(i+1)/n);b.quad(off(x,-1),off(y,-1),off(y,1),off(x,1),0xe2e9df,G_KIND.paint)}};
 const x0=2.3,x1=w-2.3,z0=2.5,z1=L-2.5,cx=w/2,cz=L/2,lines=[[x0,z0],[x1,z0],[x1,z1],[x0,z1],[x0,z0]];
 for(let i=1;i<lines.length;i++)stripe(lines[i-1],lines[i]);stripe([x0,cz],[x1,cz]);
 function circle(x,z,R,a=0,c=Math.PI*2){let n=Math.ceil((c-a)*R/1.5);for(let i=0;i<n;i++){let t=a+(c-a)*i/n,u=a+(c-a)*(i+1)/n;stripe([x+Math.cos(t)*R,z+Math.sin(t)*R],[x+Math.cos(u)*R,z+Math.sin(u)*R])}}
 circle(cx,cz,9.15);circle(cx,cz,.15);
 for(let side of[-1,1]){let z=side<0?z0:z1,sgn=-side;
  for(let [half,dep] of [[20.16,16.5],[9.16,5.5]]){stripe([cx-half,z],[cx-half,z+dep*sgn]);stripe([cx-half,z+dep*sgn],[cx+half,z+dep*sgn]);stripe([cx+half,z+dep*sgn],[cx+half,z])}circle(cx,z+11*sgn,.15);
  let a=Math.asin(5.5/9.15);circle(cx,z+11*sgn,9.15,sgn>0?a:Math.PI+a,sgn>0?Math.PI-a:2*Math.PI-a);
  if(detail){let left=q(cx-3.66,z),right=q(cx+3.66,z),y=Math.max(p(cx-3.66,z)[1],p(cx+3.66,z)[1]);landmarkPost(b,left,y-.12,y+2.44,.11,0xe5e8e0,G_KIND.trim);landmarkPost(b,right,y-.12,y+2.44,.11,0xe5e8e0,G_KIND.trim);landmarkBeam(b,left,right,y+2.44,y+2.44,.11,.11,0xe5e8e0,G_KIND.trim);}
 }
 return true;
}
function landmarkPost(b,p,y0,y1,w,c,k){let h=w/2,r=[[p[0]-h,p[1]-h],[p[0]+h,p[1]-h],[p[0]+h,p[1]+h],[p[0]-h,p[1]+h]];for(let i=0;i<4;i++){let j=(i+1)%4;b.quad(point(r[i],y0),point(r[j],y0),point(r[j],y1),point(r[i],y1),c,k)}b.quad(...r.map(q=>point(q,y1)),c,k)}
function landmarkBeam(b,a,p,y0,y1,w,d,c,k){let l=Math.hypot(p[0]-a[0],p[1]-a[1]);if(l<.001)return;let n=[-(p[1]-a[1])*w/(2*l),(p[0]-a[0])*w/(2*l)],r=[[a[0]-n[0],a[1]-n[1]],[p[0]-n[0],p[1]-n[1]],[p[0]+n[0],p[1]+n[1]],[a[0]+n[0],a[1]+n[1]]],h=[y0,y1,y1,y0];b.quad(...r.map((q,i)=>point(q,h[i])),c,k);for(let i=0;i<4;i++){let j=(i+1)%4;b.quad(point(r[i],h[i]-d),point(r[j],h[j]-d),point(r[j],h[j]),point(r[i],h[i]),c,k)}}
// Source: Vågan kommune 2019 pedestrian feasibility study, Aas Jacobsen
// existing Henningsværbrua drawing: 257m, 37+150+70m spans, 6m deck and 80 per mille
// tangent grades, Rv 600m. Vertical profile is DEM-end-calibrated extrapolation.
function henningsvaerBridge(b,pts,height,detail){
 const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]),clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),steps=[0];for(let i=1;i<pts.length;i++)steps.push(steps.at(-1)+dist(pts[i],pts[i-1]));
 const total=steps.at(-1);if(total<235||total>285)return null;
 const at=x=>{let i=1;while(i<steps.length-1&&steps[i]<x)i++;let t=clamp((x-steps[i-1])/(steps[i]-steps[i-1]),0,1);return [pts[i-1][0]+t*(pts[i][0]-pts[i-1][0]),pts[i-1][1]+t*(pts[i][1]-pts[i-1][1])]};
 let y0=Math.max(2.35,height(...pts[0])+.55),y1=Math.max(2.35,height(...pts.at(-1))+.55),g=.08,R=600,k=g*R,t=clamp((y1-y0+g*total)/(2*g),k,total-k),top=(y0+g*t+y1+g*(total-t))/2;
 const prof=x=>{let d=x-t;return Math.abs(d)<k?top-g*k/2-g*d*d/(2*k):top-g*Math.abs(d)};
 const ns=pts[0][1]<pts.at(-1)[1],pillars=[(ns?37:70)/257*total,(ns?187:220)/257*total],deep=x=>1.65+4.1*Math.max(...pillars.map(p=>Math.exp(-Math.pow((x-p)/32,2))));
 const edge=(x,side,w)=>{let a=at(Math.max(0,x-1)),c=at(Math.min(total,x+1)),l=dist(a,c),p=at(x);return[p[0]-side*w*(c[1]-a[1])/l,p[1]+side*w*(c[0]-a[0])/l]};
 const n=Math.ceil(total/5),grid=Array.from({length:n+1},(_,i)=>i*total/n);
 for(let i=1;i<grid.length;i++){let a=grid[i-1],c=grid[i],ya=prof(a),yc=prof(c),q=[edge(a,-1,3),edge(c,-1,3),edge(c,1,3),edge(a,1,3)],bot=[edge(a,-1,1.55),edge(c,-1,1.55),edge(c,1,1.55),edge(a,1,1.55)],hy=[ya,yc,yc,ya],by=[ya-deep(a),yc-deep(c),yc-deep(c),ya-deep(a)];
 b.quad(...q.map((p,i)=>point(p,hy[i])),0x676c6c,G_KIND.road,[-1,-1,1,1]);
 for(let [j,k] of [[0,1],[2,3]])b.quad(point(q[j],hy[j]),point(q[k],hy[k]),point(bot[k],by[k]),point(bot[j],by[j]),0xa5ada7,G_KIND.concrete);
 b.quad(point(bot[3],by[3]),point(bot[2],by[2]),point(bot[1],by[1]),point(bot[0],by[0]),0x7b8580,G_KIND.concrete);
 if(detail)for(let side of[-1,1]){let ea=edge(a,side,2.93),ec=edge(c,side,2.93);landmarkBeam(b,ea,ec,ya+1.05,yc+1.05,.095,.1,0x9dabae,G_KIND.trim);landmarkPost(b,ea,ya,ya+1.05,.09,0x95a09f,G_KIND.trim)}
 }
 for(let x of pillars)landmarkPost(b,at(x),-2,prof(x)-deep(x)+.05,3.35,0x9ba49f,G_KIND.concrete);
 return {length:total,ends:[prof(0),prof(total)],crest:Math.max(...grid.map(prof)),piers:2,profile:'source-constrained inferred, terrain-end calibrated'};
}
function pierSupports(b,pts,width,height){let count=0;for(let i=1;i<pts.length;i++){let a=pts[i-1],c=pts[i],dx=c[0]-a[0],dz=c[1]-a[1],l=Math.hypot(dx,dz);if(l<3)continue;let n=Math.ceil(l/14),p=(t,s)=>[a[0]+dx*t-dz/l*width*s,a[1]+dz*t+dx/l*width*s];for(let j=0;j<n;j++){let t=j/n,u=(j+1)/n,r=[p(t,-.5),p(u,-.5),p(u,.5),p(t,.5)],h=r.map(q=>height(...q)),hi=Math.max(...h);h=h.map(v=>Math.max(1.8,v,hi>5?hi*.92:0)+1.3);for(let [j,k]of[[0,1],[2,3]])b.quad(point(r[j],h[j]-.29),point(r[k],h[k]-.29),point(r[k],h[k]),point(r[j],h[j]),0x666456,G_KIND.pier);for(let side of[-1,1]){let c=p((t+u)/2,side*.33),bottom=height(...c),top=(h[side<0?0:2]+h[side<0?1:3])/2-.08;if(bottom<top-1){landmarkPost(b,c,Math.min(-.8,bottom-.25),top,.52,0x6c665a,G_KIND.pier);count++}}}}return count;}

// Registry cottage is a material/mesh replacement, never new geographic land
// or a claim of a surveyed facade. Fit its *whole* loaded bounds inside a
// conservative rectangular OSM footprint envelope, preserving plinth and top.
function mappedCabinFit(ring,box,base,roof,id){
 if(ring.length!==4||roof-base<3.5||roof-base>12)return null;
 const d=ring.map((p,i)=>[ring[(i+1)%4][0]-p[0],ring[(i+1)%4][1]-p[1]]),l=d.map(v=>Math.hypot(...v));
 if(Math.min(...l)<5.5||Math.max(...l)>19||Math.max(...l)/Math.min(...l)>1.65)return null;
 for(let i=0;i<4;i++)if(Math.abs((d[i][0]*d[(i+1)%4][0]+d[i][1]*d[(i+1)%4][1])/(l[i]*l[(i+1)%4]))>.035||Math.abs(l[i]-l[(i+2)%4])>.025*Math.max(l[i],l[(i+2)%4]))return null;
 const e=l[0]>=l[1]?0:1,sign=(hash(id)&1)?1:-1,ux=sign*d[e][0]/l[e],uz=sign*d[e][1]/l[e],vx=-uz,vz=ux,
  cx=ring.reduce((n,p)=>n+p[0],0)/4,cz=ring.reduce((n,p)=>n+p[1],0)/4,
  long=Math.min(l[e],l[(e+2)%4]),short=Math.min(l[(e+1)%4],l[(e+3)%4]),size=box.getSize(new T.Vector3()),center=box.getCenter(new T.Vector3());
 // Small 2% envelope inset avoids spurious porch/roof intersections on
 // nearly-rectangular surveyed footprints; no model geometry outside polygon.
 const sx=.96*long/size.x,sz=.96*short/size.z,sy=(roof-base)/size.y;
 if(Math.max(sx,sz,sy)/Math.min(sx,sz,sy)>1.85||Math.min(sx,sz,sy)<.48||Math.max(sx,sz,sy)>1.75)return null;
 for(const i of[-1,1])for(const j of[-1,1]){
  if(!inside([cx+ux*long*.48*i+vx*short*.48*j,cz+uz*long*.48*i+vz*short*.48*j],ring))return null;
 }
 const orient=new T.Matrix4().set(ux,0,vx,cx,0,1,0,base,uz,0,vz,cz,0,0,0,1);
 orient.multiply(new T.Matrix4().makeScale(sx,sy,sz)).multiply(new T.Matrix4().makeTranslation(-center.x,-box.min.y,-center.z));
 return orient;
}
export function makeGeographicScenery({height=terrainHeight,land=defaultLand,registry=null,roadShoreFloor=()=>-Infinity,roadRibbons=true}={}){
 const root=new T.Group();root.name='Lofoten real OpenStreetMap geometry';
 const mat=makeGeoMaterial(),aoMat=makeContactMaterial(),farMat=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.91,metalness:0}),nightMat=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
 const pruneAttributes=new URLSearchParams(globalThis.location?.search||'').get('geoAttributePrune')!=='off';
 for(const [role,material] of [['ao',aoMat],['far',farMat],['night',nightMat]])Object.assign(material.userData,{geoAttributeRole:role,geoAttributePrune:pruneAttributes});
 const nightPhase={value:0};nightMat.onBeforeCompile=shader=>{shader.uniforms.uNightPhase=nightPhase;shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nattribute float geoKind; varying float vGeoOnset;').replace('#include <begin_vertex>','#include <begin_vertex>\nvGeoOnset=geoKind;');shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nuniform float uNightPhase; varying float vGeoOnset;').replace('#include <color_fragment>','#include <color_fragment>\nif(vGeoOnset>uNightPhase)discard;');};nightMat.customProgramCacheKey=()=> 'lofoten-night-onset-v1';
 const sectors=new Map(),obstacles=[],index=new Map(),counts={footprints:LofotenOSM.buildings.length,buildings:0,skipped:0,roadSegments:0,piers:0,airway:0,waterPolygons:LofotenOSM.water.length,shoreMismatch:0,groundEstimate:'dry perimeter quantile',farMesh:true,contactStrips:0,terrainAnchoredPlinths:0,inferredEaves:0,framedWindows:0,mappedConcreteAprons:0,aoDecal:'alpha-faded terrain/apron-grounding strips, actual barycentric apron heights',pbrAtlas:'256x192 shared color/normal/roughness',materialKinds:11,proceduralFloorWindows:true,facadeWindowDetail:'all walls shader-local frames; physical reveal/trim limited to mapped courtyard and central hillside district',roadTracks:true,wetSpecular:true,puddlePattern:true,rainSplashRings:true,windowDepthApproximation:true,concreteWorldJoints:true,wetPavementRoofRoughness:[.12,.235],wetNormalFlattening:true,dryPolishedRoadTracks:true,glassDielectricRoughness:.10,threeVisualTiers:true,lodHysteresis:true,mappedLandmarks:{football:0,bridge:[],rorbuStyle:0,pierSupports:0,dryingRackLocations:0}};
 // Optional preloaded library, safe fallback to the unchanged original
 // procedural building path if asset load/shape/instancing is unavailable.
 const jettySource=prepareJetty(registry),jettyPlacements=[];let cottageBox=null;const cabinPlacements=[],cabinId='red-cottage',cabinCap=6;
 if(registry)try{
  const source=registry.clone(cabinId);source.updateMatrixWorld(true);const b=new T.Box3().setFromObject(source),v=b.getSize(new T.Vector3());
  if(!b.isEmpty()&&v.x>5&&v.x<15&&v.y>4&&v.y<12&&v.z>5&&v.z<15){
   const probe=registry.instances(cabinId,[new T.Matrix4()],{castShadow:false,receiveShadow:true,name:'cottage preflight'});
   let n=0;probe.traverse(o=>{if(o.isInstancedMesh)n++;});if(n===1)cottageBox=b;
  }
 }catch(e){counts.cabinAssetFallback='unavailable; original mapped geometry retained';}
 const cottageHarbours=cottageBox?LofotenOSM.places.filter(p=>p.layer==='place'&&['Reine','Hamnøy','Sakrisøy','Nusfjord','Moskenes','Sørvågen','Å','Ballstad','Stamsund','Svolvær','Henningsvær','Kabelvåg'].includes(p.name)).map(p=>toWorld(p.e,p.n)):[];
 if(cottageBox)counts.cabinAsset={id:cabinId,placed:0,batches:0,visible:0,instanceTriangles:0,perSectorCap:cabinCap,source:registry.provenance(cabinId),footprint:'mapped rectangle, 2% inner clearance; no mapped geometry/collision change'};
 // Reuse the exact paved surface triangulation for AO contact heights.
 // The actual apron is +0.7m above the terrain; a DEM-only decal would otherwise
 // disappear under the mapped courtyard. No changed footprint or deck vertices.
 const apronMeshes=[];
 for(const [id,cls,sub,raw]of LofotenOSM.aeroway){
  if(!['apron','taxiway','helipad'].includes(sub||cls))continue;
  const rings=raw.map(r=>r.map(local));if(!rings.length)continue;const bounds=bbox(rings[0]);if(inAirfield(bounds.x,bounds.z,-2))continue;
  const faces=shapeTriangles(rings),flat=rings.flat(),tris=[];
  for(const f of faces){let p=f.map(i=>flat[i]);if(p.some(q=>height(...q)<0||inAirfield(...q,-2)))continue;tris.push(p.map(q=>point(q,height(...q)+.7)));}
  apronMeshes.push({bounds,tris});
 }
 function contactHeight(x,z){
  let top=height(x,z);
  for(const {bounds,tris}of apronMeshes){if(Math.abs(x-bounds.x)>bounds.w*.5+.25||Math.abs(z-bounds.z)>bounds.l*.5+.25)continue;
   for(const[a,b,c]of tris){const x1=b[0]-a[0],z1=b[2]-a[2],x2=c[0]-a[0],z2=c[2]-a[2],d=x1*z2-z1*x2;if(Math.abs(d)<1e-8)continue;
    const tx=x-a[0],tz=z-a[2],u=(tx*z2-tz*x2)/d,v=(x1*tz-z1*tx)/d;if(u>=-1e-6&&v>=-1e-6&&u+v<=1+1e-6)top=Math.max(top,a[1]+u*(b[1]-a[1])+v*(c[1]-a[1]));}
  }return top;
 }
 const bucket=(x,z)=>{const k=Math.floor(x/1000)+','+Math.floor(z/1000);if(!sectors.has(k))sectors.set(k,{b:batch(),f:batch(),d:batch(),a:batch(),n:batch(),m:null,fm:null,dm:null,am:null,nm:null,cottages:[],cm:null});return sectors.get(k)};
 function record(o){obstacles.push(o);let a=Math.floor((o.x-o.w/2)/128),b=Math.floor((o.x+o.w/2)/128),c=Math.floor((o.z-o.l/2)/128),d=Math.floor((o.z+o.l/2)/128);for(let i=a;i<=b;i++)for(let j=c;j<=d;j++){let k=i+','+j;if(!index.has(k))index.set(k,[]);index.get(k).push(o)}}
 for(const [id,h,minH,r] of LofotenOSM.buildings){
 const rings=r.map(rr=>rr.map(local)).filter(rr=>rr.length>2);if(!rings.length||area(rings[0])<5){counts.skipped++;continue}
 const bounds=bbox(rings[0]);if(inAirfield(bounds.x,bounds.z,-2)){counts.skipped++;continue}
 const g=groundEstimate(rings,bounds,height,land,h);
 if(!g){counts.skipped++;counts.groundRejected=(counts.groundRejected||0)+1;continue}
 const y=g.ground,lo=g.lo,roof=Math.max(y+Math.max(3,Math.min(h,75)),g.upper+.45,g.center+.45),base=y+Math.max(0,Math.min(minH||0,h-2));
 const s=bucket(bounds.x,bounds.z),n=hash(id+':'+Math.round(bounds.x)+':'+Math.round(bounds.z));
 // Regional waterfront style inferred on existing mapped footprints only.
 const harbour=Math.hypot(bounds.x+16821.3,bounds.z-13890.1)<1800||Math.hypot(bounds.x+3500,bounds.z-1900)<850;
 const byWater=harbour&&Array.from({length:12},(_,i)=>{let a=i*Math.PI/6;return !land(bounds.x+Math.cos(a)*(bounds.w*.5+11),bounds.z+Math.sin(a)*(bounds.l*.5+11))}).some(Boolean);
 const rorbu=byWater&&h<=12&&h>=3&&area(rings[0])<310&&minH===0;
 const wc=rorbu?[0x873b31,0x9e4135,0xa74b3b,0xad8044,0xba8c51,0xcbcac0][n%6]:wall[n%wall.length],rc=rorbu?[0x544d46,0x6f4944,0x575c5d][(n>>>8)%3]:roofs[(n>>>8)%roofs.length],wallKind=rorbu||(n%wall.length===2||n%wall.length===5||n%wall.length===7)?G_KIND.timber:G_KIND.plaster;if(rorbu)counts.mappedLandmarks.rorbuStyle++;
 const simple=rings.length===1&&rings[0].length===4&&h<=13&&h>=5&&minH===0;
 // Actual mapped coastal village and marine water, not lake, inferred purely
 // decorative style on a limited subset of already-existing footprints.
 const assetByWater=cottageBox&&simple&&s.cottages.length<cabinCap&&cottageHarbours.some(p=>Math.hypot(bounds.x-p.x,bounds.z-p.z)<1100)&&Array.from({length:12},(_,i)=>{const a=i*Math.PI/6;return mappedSurface(bounds.x+Math.cos(a)*(bounds.w*.5+15),bounds.z+Math.sin(a)*(bounds.l*.5+15)).kind===2}).some(Boolean);
 const cottage=assetByWater?mappedCabinFit(rings[0],cottageBox,base,roof,id):null;
 if(cottage){s.cottages.push(cottage);cabinPlacements.push({id:String(id),matrix:cottage.toArray(),base,roof,polygon:rings[0]});counts.cabinAsset.placed++;}
 const roofBase=simple?roof-Math.min(1.8,h*.22):roof;
 let pitched=!cottage&&simple&&gable(s.b,rings[0],roofBase,roof,rc,wc,wallKind),wallTop=pitched?roofBase:roof;if(pitched)counts.inferredEaves++;
 if(!cottage&&!pitched){let faces=shapeTriangles(rings),flat=rings.flat();if(!faces.length){counts.skipped++;continue}for(let f of faces)s.b.tri(point(flat[f[0]],roof),point(flat[f[2]],roof),point(flat[f[1]],roof),rc,G_KIND.roof)}
 const closeArchitecture=rorbu||Math.hypot(bounds.x+115,bounds.z+255)<170||Math.hypot(bounds.x+4200,bounds.z-1600)<190;
 for(let ri=0;ri<rings.length;ri++){const ring=rings[ri],signed=ring.reduce((sum,p,i)=>sum+p[0]*ring[(i+1)%ring.length][1]-p[1]*ring[(i+1)%ring.length][0],0),side=(signed>0?1:-1)*(ri===0?1:-1),trimRing=closeArchitecture&&!pitched&&ri===0?offsetTrimRing(ring,.11,side):null;
 for(let i=0;i<ring.length;i++){
  let a=ring[i],q=ring[(i+1)%ring.length],dx=q[0]-a[0],dz=q[1]-a[1],len=Math.hypot(dx,dz);if(len<.05)continue;
  let color=mix(wc,.86+.09*(i%2));
  // Per-edge lower plinth endpoints use the measured height field with a
  // conservative buried skirt. Elevated OSM min-height structures stay elevated.
  if(minH<=0){
   const steps=Math.max(1,Math.ceil(len/7));
   for(let j=0;j<steps;j++){let t=j/steps,u=(j+1)/steps,p=[a[0]+dx*t,a[1]+dz*t],r=[a[0]+dx*u,a[1]+dz*u],ha=height(...p),hb=height(...r);
    let ya=Math.min(y-.18,lo-6.5,ha-.85),yb=Math.min(y-.18,lo-6.5,hb-.85);
    s.b.quad(point(p,ya),point(r,yb),point(r,y),point(p,y),[mix(0x777c70,.72),mix(0x777c70,.72),mix(0x777c70,.92),mix(0x777c70,.92)],G_KIND.stone);counts.terrainAnchoredPlinths++;
   }
  }
  if(cottage)continue; // exact terrain-contact plinth above is retained; no double roof/walls/windows
  const wallHeight=Math.max(.2,wallTop-base);
  if(trimRing&&wallKind!==G_KIND.road){
   // Three narrow baked interpolation bands beneath the existing .11m trim.
   // Full wall-local UV coordinates are retained across each split.
   const underside=roof-.15,levels=[base,...[underside-.33,underside-.11,underside].filter(v=>v>base+.001&&v<wallTop-.001),wallTop];
   const ao=y=>-soffitOcclusion(underside-y,.11);
   for(let j=0;j<levels.length-1;j++){
    const y0=levels[j],y1=levels[j+1],o0=ao(y0),o1=ao(y1);
    s.b.quad(point(a,y0),point(q,y0),point(q,y1),point(a,y1),color,wallKind,[o0,o0,o1,o1],[len,wallHeight,y0-base,y1-base]);
   }
   counts.bakedSoffitWalls=(counts.bakedSoffitWalls||0)+1;
   counts.bakedSoffitExtraTriangles=(counts.bakedSoffitExtraTriangles||0)+2*(levels.length-2);
  }else s.b.quad(point(a,base),point(q,base),point(q,wallTop),point(a,wallTop),color,wallKind,null,[len,wallHeight]);
  // Actual geometry of trim and sill projecting by centimetres beyond a
  // dark pane, whose surface remains recessed relative to its frame.
  const tall=wallTop-base>5.3&&len>5;
  if(trimRing&&len>.05){
   const oa=trimRing[i],oq=trimRing[(i+1)%ring.length];
   s.b.quad(point(oa,roof-.15),point(oq,roof-.15),point(oq,roof),point(oa,roof),mix(rc,.72),G_KIND.trim);
   s.b.quad(point(a,roof),point(q,roof),point(oq,roof),point(oa,roof),rc,G_KIND.roof);
   s.b.quad(point(a,roof-.15),point(q,roof-.15),point(oq,roof-.15),point(oa,roof-.15),mix(rc,.52),G_KIND.trim);counts.flatRoofTrimEdges=(counts.flatRoofTrimEdges||0)+1;
  }
  if(closeArchitecture&&len>4&&len<60&&wallTop-base>3&&!tall){
   const count=Math.min(6,Math.floor(len/4)),outX=side*dz/len,outZ=-side*dx/len;
   for(let j=0;j<count;j++){let t=(j+.5)/count,w=Math.min(.75,len*.125)/len,yy=base+1.18,top=Math.min(yy+1.12,wallTop-.25);if(top-yy<.45)continue;
    let v=(t,y,o)=>[a[0]+dx*t+outX*o,y,a[1]+dz*t+outZ*o],rect=(batch,l,r,b,h,o,color,kind)=>batch.quad(v(l,b,o),v(r,b,o),v(r,h,o),v(l,h,o),color,kind);
    const fw=.085/len,fh=.085,frame=rorbu?0xd6cdb8:0x85857d,reveal=0x343d3e;
    rect(s.d,t-w,t+w,yy,top,.023,0x263c49,G_KIND.glass);
    rect(s.d,t-w-fw,t+w+fw,yy-fh,yy,.105,frame,G_KIND.trim);
    rect(s.d,t-w-fw,t+w+fw,top,top+fh,.105,frame,G_KIND.trim);
    rect(s.d,t-w-fw,t-w,yy,top,.105,frame,G_KIND.trim);
    rect(s.d,t+w,t+w+fw,yy,top,.105,frame,G_KIND.trim);
    rect(s.d,t-.018/len,t+.018/len,yy,top,.085,reveal,G_KIND.trim);
    // Recess side reveals between pane and projecting trim (not holes cut into mapped walls).
    s.d.quad(v(t-w,yy,.024),v(t-w,top,.024),v(t-w,top,.104),v(t-w,yy,.104),reveal,G_KIND.trim);
    s.d.quad(v(t+w,top,.024),v(t+w,yy,.024),v(t+w,yy,.104),v(t+w,top,.104),reveal,G_KIND.trim);
    s.d.quad(v(t-w-fw,yy-fh,.105),v(t+w+fw,yy-fh,.105),v(t+w+fw,yy-fh,.205),v(t-w-fw,yy-fh,.205),0x77766e,G_KIND.trim);
    counts.framedWindows++;
    let lightHash=hash(id+':'+Math.round(bounds.x)+':'+i+':'+j);if((lightHash&3)===1){let lights=[0xe2ad69,0xf6d6a3,0xc1d1ce];rect(s.n,t-w+.03/len,t+w-.03/len,yy+.03,top-.03,.033,lights[(lightHash>>>8)%3],((lightHash>>>16)%100)/100);}
   }
  }
 }}
 if(minH<=0)counts.contactStrips+=contactStrip(s.a,rings[0],contactHeight,land,y);coarseHouse(s.f,rings,Math.min(lo-4,base),roof,cottage?0x873b31:wc,cottage?0x51545a:rc);record({...bounds,angle:0,y:roof,polygon:rings});counts.buildings++;
 }
 for(const [id,cls,sub,_tag,raw]of LofotenOSM.landcover)if(String(id)==='264078112'&&cls==='landuse'&&sub==='pitch'){
 const r=raw[0].map(local),b=bbox(r),s=bucket(b.x,b.z);if(footballPitch(s.b,r,height,true)){footballPitch(s.f,r,height,false);counts.mappedLandmarks.football++;}}
 const lampSectors=new Map(),lampGrid=new Set();const jettyBuckets=new Map();counts.jettyAsset={placed:0,visible:0,batches:0,triangles:0,source:jettySource?registry.provenance(jettySource.id):null};
 const widths={motorway:12,trunk:9,primary:8,secondary:7,tertiary:6,minor:5.5,service:3.8,track:2.7,path:1.7,pier:4.8,rail:3.2};
 for(const [id,cls,sub,bridge,raw]of LofotenOSM.roads){if(bridge==='tunnel'||cls==='ferry'||cls==='aeroway'||sub==='runway'||sub==='taxiway'||!widths[cls])continue;let pts=raw.map(local);
 const width=widths[cls],kind=cls==='pier'?'pier':bridge==='bridge'?'bridge':'',color=kind==='pier'?0x8f8a78:cls==='path'||cls==='track'?0x8a8777:0x575a57;
 if(String(id)==='718498772'&&kind==='bridge'){let b=bbox(pts),s=bucket(b.x,b.z),info=henningsvaerBridge(s.b,pts,height,true);if(info){henningsvaerBridge(s.f,pts,height,false);counts.mappedLandmarks.bridge.push(info);counts.roadSegments++;continue;}}
 if(kind==='pier'&&jettySource){const fit=fitJetty(jettySource,pts,height);if(fit){let b=bbox(pts),s=bucket(b.x,b.z);let list=jettyBuckets.get(s);if(!list)jettyBuckets.set(s,list=[]);if(list.length<3){list.push(fit.matrix);jettyPlacements.push({id:String(id),...fit,matrix:fit.matrix.toArray()});counts.jettyAsset.placed++;counts.piers++;counts.roadSegments++;drape(s.f,pts,width,height,color,kind,false,32);continue;}}}
 if(kind==='pier'){let b=bbox(pts);if(Math.hypot(b.x+16821.3,b.z-13890.1)<1900){let s=bucket(b.x,b.z);counts.mappedLandmarks.pierSupports+=pierSupports(s.b,pts,width,height);}}

 const includeFar=cls!=='path'&&cls!=='track',ribbon=roadRibbons&&kind===''?safeRoadRibbonFrames(pts,width,height,land,inAirfield,includeFar).frames:null,nearEnds=[],farEnds=[];
 for(let j=0;j<pts.length-1;j++){let a=pts[j],b=pts[j+1],m=bucket((a[0]+b[0])/2,(a[1]+b[1])/2),edges=ribbon?[ribbon[j].outgoing,ribbon[j+1].incoming]:null;nearEnds.push(drape(m.b,[a,b],width,height,color,kind,['motorway','trunk','primary'].includes(cls),14,edges,land));if(includeFar)farEnds.push(drape(m.f,[a,b],width,height,color,kind,false,32,edges,land))}
 if(ribbon)for(let j=1;j<pts.length-1;j++)if(ribbon[j].bevel){const p=pts[j],m=bucket(p[0],p[1]);if(nearEnds[j-1]?.endRendered&&nearEnds[j]?.startRendered)roadBevelJoin(m.b,p,ribbon[j],height,land,color);if(includeFar&&farEnds[j-1]?.endRendered&&farEnds[j]?.startRendered)roadBevelJoin(m.f,p,ribbon[j],height,land,color)}
 // Inferred fixtures on real urban roads only; do not label them surveyed.
 if(!kind&&['primary','secondary','tertiary','minor'].includes(cls)){
 for(let j=0;j<pts.length-1;j++){let a=pts[j],b=pts[j+1],dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz);if(l<7)continue;
 const steps=Math.max(1,Math.floor(l/52));for(let k=0;k<steps;k++){let t=(k+.5)/steps,rx=a[0]+dx*t,rz=a[1]+dz*t,ix=Math.floor(rx/128),iz=Math.floor(rz/128);
 const nearby=[];for(let ii=ix-1;ii<=ix+1;ii++)for(let jj=iz-1;jj<=iz+1;jj++)nearby.push(...(index.get(ii+','+jj)||[]));if(!nearby.some(o=>Math.hypot(rx-o.x,rz-o.z)<63))continue;
 const x=rx-dz/l*(width*.5+1.),z=rz+dx/l*(width*.5+1.),y=height(x,z),ry=height(rx,rz),grid=Math.round(x/40)+','+Math.round(z/40);
 if(lampGrid.has(grid)||!land(x,z)||!Number.isFinite(y)||Math.abs(y-ry)>2||inAirfield(x,z,-45)||nearby.some(o=>Math.abs(x-o.x)<o.w*.6+1&&Math.abs(z-o.z)<o.l*.6+1))continue;
 lampGrid.add(grid);let key=Math.floor(x/1000)+','+Math.floor(z/1000);if(!lampSectors.has(key))lampSectors.set(key,[]);lampSectors.get(key).push({x,y,z,roadX:rx,roadZ:rz,angle:Math.atan2(dx,dz)});}
 }}
 counts.roadSegments++;if(kind==='pier')counts.piers++;
 }
 // Use actual apron polygons, but don't overlap authoritative runway geometry.
 for(const {bounds,tris}of apronMeshes){let s=bucket(bounds.x,bounds.z);for(const tri of tris){s.b.tri(...tri,0x92928b,G_KIND.concrete);s.f.tri(...tri,0x92928b,G_KIND.concrete)}counts.airway++;counts.mappedConcreteAprons++}
 for(const s of sectors.values()){s.m=s.b.mesh(mat);s.fm=s.f.mesh(farMat);s.dm=s.d.mesh(mat);s.am=s.a.mesh(aoMat);if(s.am)s.am.renderOrder=1;s.nm=s.n.mesh(nightMat);if(s.cottages.length){s.cm=registry.instances(cabinId,s.cottages,{castShadow:false,receiveShadow:true,name:'Mapped waterfront cottage instances'});counts.cabinAsset.batches++;s.cm.userData.triangles=0;s.cm.traverse(o=>{if(o.isInstancedMesh)s.cm.userData.triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3*o.count;});counts.cabinAsset.instanceTriangles+=s.cm.userData.triangles;}for(let m of[s.m,s.fm,s.dm,s.am,s.nm,s.cm])if(m){m.visible=false;root.add(m)}}
 // These atlas shader attributes are immutable: road following changes only
 // position/normal, and the authored models keep ordinary BufferAttributes.
 // Default enabled after exact paired browser/context restoration; off remains a diagnostic switch.
 if(new URLSearchParams(globalThis.location?.search||'').get('geoSparseBacking')!=='off'){
  const backing=makeGeoBackingStats();for(const s of sectors.values())for(const mesh of [s.m,s.dm])if(mesh)for(const name of ['geoFacade','geoRoad','geoKind'])compactImmutableGeoBacking(mesh.geometry.attributes[name],backing);
  root.userData.geoBacking=backing;
 }
 for(const [s,list] of jettyBuckets){s.jm=registry.instances(jettySource.id,list,{castShadow:false,receiveShadow:true,name:'Authored jetty on mapped pier'});s.jm.userData.triangles=0;s.jm.traverse(o=>{if(o.isInstancedMesh)s.jm.userData.triangles+=o.count*(o.geometry.index?.count||o.geometry.attributes.position.count)/3;});s.jm.userData.placements=list.length;counts.jettyAsset.batches++;counts.jettyAsset.triangles+=s.jm.userData.triangles;s.jm.visible=false;root.add(s.jm);}
 root.userData.jettyPlacements=jettyPlacements;
 const lighting=makeTownLighting(lampSectors,height);root.add(lighting);counts.inferredStreetLamps=lighting.userData.stats.inferredLamps;counts.lighting=lighting.userData.stats;
 root.userData.obstacles=obstacles;root.userData.counts=counts;if(cottageBox)root.userData.cabinPlacements=cabinPlacements;root.userData.obstacleTop=(x,z)=>{const p=[x,z];let top=-Infinity;for(const o of index.get(Math.floor(x/128)+','+Math.floor(z/128))||[]){if(Math.abs(x-o.x)>o.w/2||Math.abs(z-o.z)>o.l/2)continue;if(inside(p,o.polygon[0])&&!o.polygon.slice(1).some(r=>inside(p,r)))top=Math.max(top,o.y)}return top};
 root.userData.update=(camera,detail='low',light='day',wetness=0,time=0,rain=0,bounce=null,terrain=null)=>{const roadFollow={},roadStampCache=new Map();mat.userData.time.value=time;mat.userData.rain.value=rain;mat.userData.wet.value=Math.max(0,Math.min(1,Number(wetness)||0));nightPhase.value=light==='night'||light==='polar'?.94:light==='dusk'?.52:0;mat.userData.night.value=nightPhase.value;const pos=camera.position||camera,near=detail==='high'?1500:450,r=detail==='high'?9600:4800,fullDistance=detail==='high'?2300:900;let sectorsVisible=0,tri=0;if(counts.cabinAsset)counts.cabinAsset.visible=0;
 counts.jettyAsset.visible=0;
 for(const s of sectors.values()){
  let b=(s.m||s.fm)?.geometry.boundingSphere;if(!b)continue;
  let distance=Math.max(0,pos.distanceTo(b.center)-b.radius);
  const hys=detail==='high'?180:90;
  if(s.lod===undefined)s.lod=distance<near?0:distance<fullDistance?1:2;
  if(s.lod===0&&distance>near+hys)s.lod=1;
  if(s.lod===1&&distance<near-hys)s.lod=0;
  if(s.lod===1&&distance>fullDistance+hys)s.lod=2;
  if(s.lod===2&&distance<fullDistance-hys)s.lod=1;
  const full=s.lod<2||!s.fm;
  for(let [m,on]of[[s.m,full&&distance<r],[s.fm,!full&&distance<r],[s.dm,s.lod===0&&distance<r],[s.am,s.lod===0&&distance<r],[s.nm,['dusk','night','polar'].includes(light)&&s.lod===0&&distance<r]])if(m){m.visible=on;if(on){if(terrain)syncRoadFollowers(m,terrain,{shoreFloor:roadShoreFloor,stats:roadFollow,stampCache:roadStampCache});sectorsVisible++;tri+=m.geometry.index.count/3}}
  if(s.jm){s.jm.visible=full&&distance<r;if(s.jm.visible){sectorsVisible++;tri+=s.jm.userData.triangles;counts.jettyAsset.visible+=s.jm.userData.placements;}}
  if(s.cm){s.cm.visible=full&&distance<r;if(s.cm.visible){sectorsVisible++;tri+=s.cm.userData.triangles;counts.cabinAsset.visible+=s.cottages.length;}}
 }
 lighting.userData.update(camera,detail,light,wetness,bounce);root.userData.roadFollow=roadFollow;root.userData.visibleSectors=sectorsVisible;root.userData.candidateTriangles=tri};
 return root;
}
