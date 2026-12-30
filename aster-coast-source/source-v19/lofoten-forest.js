import {makeAuthoredForest} from './environment-assets.js';
import {createForestTransformStore} from './forest-transform-store.js';
import {FOLIAGE_ATLAS_SIZE,FOLIAGE_ATLAS_B64} from './forest-foliage-atlas.js';
import {AERIAL_PERSPECTIVE} from './atmosphere.js';
// Original low-poly Nordic forest stand-in, placed only inside Kartverket N50 mapped forest.
// Existing OSM road data used as clearance only; not a surveyed tree inventory.
import * as T from './vendor/three.module.min.js';
import {mappedSurface,terrainHeight,inAirfield,AIRPORT_ORIGIN} from './world.js';
import {LofotenOSM} from './lofoten-osm-data.js';
import {installForestWind} from './forest-wind.js';
import * as DEMS from './lofoten-data.js';
import {toWorld} from './lofoten-terrain.js';
const C=Math.cos(AIRPORT_ORIGIN.angle),S=Math.sin(AIRPORT_ORIGIN.angle);
const key=(x,z)=>x+','+z;
function rand(i,j,k=0){let n=Math.imul(i,1597334677)^Math.imul(j,3812015801)^Math.imul(k+17,0x27d4eb2d);n=Math.imul(n^(n>>>16),0x45d9f3b);return ((n^(n>>>16))>>>0)/4294967296;}
const local=p=>[.1*(C*p[0]-S*p[1]),-.1*(S*p[0]+C*p[1])];
const widths={motorway:13,trunk:11,primary:10,secondary:9,tertiary:8,minor:7,service:5.8,track:4.7,path:3.7,pier:6.8,rail:5,aeroway:24};
function makeRoadClearance(){
 const index=new Map(),cell=128;
 for(const [,cls,sub,bridge,raw] of LofotenOSM.roads){if(bridge==='tunnel'||!widths[cls])continue;let pts=raw.map(local);
  for(let i=1;i<pts.length;i++){let [x,z]=pts[i-1],[ex,ez]=pts[i],dx=ex-x,dz=ez-z,l2=dx*dx+dz*dz;if(l2<.01)continue;let width=widths[cls]/2+4;
   // Subdivide long segments for sparse indexing of curving roads and paths.
   let o={x,z,dx,dz,l2,width};const a=Math.floor((Math.min(x,ex)-width)/cell),b=Math.floor((Math.max(x,ex)+width)/cell),c=Math.floor((Math.min(z,ez)-width)/cell),d=Math.floor((Math.max(z,ez)+width)/cell);
   for(let u=a;u<=b;u++)for(let v=c;v<=d;v++){let k=key(u,v),arr=index.get(k);if(arr)arr.push(o);else index.set(k,[o]);}
  }
 }
 return (x,z)=>{for(const a of index.get(key(Math.floor(x/cell),Math.floor(z/cell)))||[]){let t=Math.max(0,Math.min(1,((x-a.x)*a.dx+(z-a.z)*a.dz)/a.l2));if((x-a.x-a.dx*t)**2+(z-a.z-a.dz*t)**2<a.width*a.width)return false;}return true;};
}
// Shared cutout foliage and true tapered branch geometry: no solid candy-shaped crowns.
const leafPixels=Uint8Array.from(atob(FOLIAGE_ATLAS_B64),c=>c.charCodeAt(0));
const leafAtlas=new T.DataTexture(leafPixels,FOLIAGE_ATLAS_SIZE,FOLIAGE_ATLAS_SIZE,T.RGBAFormat);
leafAtlas.colorSpace=T.SRGBColorSpace;leafAtlas.generateMipmaps=true;leafAtlas.minFilter=T.LinearMipmapLinearFilter;leafAtlas.magFilter=T.LinearFilter;leafAtlas.needsUpdate=true;
const WHITE=[.992,.008],PATCHES=[[.0235,.5235,.4765,.9765],[.5235,.5235,.9765,.9765],[.0235,.0235,.4765,.4765]];
function geo(species,detail){
 const pos=[],col=[],uv=[],idx=[];
 const vert=(v,c,u=WHITE)=>{pos.push(...v);col.push(...c);uv.push(...u);return pos.length/3-1};
 const birch=species==='birch',bark=birch?[.32,.30,.255]:[.12,.085,.052],twig=birch?[.19,.15,.096]:[.08,.055,.032];
 const tube=(a,b,r0,r1,n,c,barkMap=false)=>{
  const A=new T.Vector3(...a),B=new T.Vector3(...b),dir=B.clone().sub(A).normalize(),along=new T.Vector3(Math.abs(dir.y)>.85?1:0,Math.abs(dir.y)>.85?0:1,0).cross(dir).normalize(),across=dir.clone().cross(along);
  const start=pos.length/3;
  for(const [vector,r,v] of [[A,r0,.026],[B,r1,.474]])for(let i=0;i<n;i++){let phase=2*Math.PI*i/n,V=vector.clone().addScaledVector(along,Math.cos(phase)*r).addScaledVector(across,Math.sin(phase)*r);vert(V.toArray(),c,barkMap?[.53+.44*i/(n-1),v]:WHITE);}
  for(let i=0;i<n;i++){let j=(i+1)%n;idx.push(start+i,start+j,start+n+i,start+j,start+n+j,start+n+i);}
 };
 const cards=(cx,cy,cz,width,height,angle,tilt,patch,tone,count=2)=>{
  const [u0,v0,u1,v1]=PATCHES[patch],c=[tone,tone,tone*.98];
  for(let i=0;i<count;i++){
   const a=angle+i*Math.PI/count,w=width*.5,h=height*.5,dx=Math.cos(a)*w,dz=Math.sin(a)*w,sx=-Math.sin(a)*tilt,dz2=Math.cos(a)*tilt,k=pos.length/3;
   vert([cx-dx-sx,cy-h,cz-dz-dz2],c,[u0,v0]);vert([cx+dx-sx,cy-h,cz+dz-dz2],c,[u1,v0]);vert([cx+dx+sx,cy+h,cz+dz+dz2],c,[u1,v1]);vert([cx-dx+sx,cy+h,cz-dz+dz2],c,[u0,v1]);idx.push(k,k+1,k+2,k,k+2,k+3);
  }
 };
 function deciduous(x,z,h,r,p){
  const lean=.13*r,top=[x+lean,h*.97,z-.06*r];tube([x,-.065,z],top,.052*r,.009*r,detail?5:4,[.90,.87,.78],true);
  const count=detail?7:5;
  for(let i=0;i<count;i++){
   const t=i/(count-1),a=p+i*2.399963+Math.sin(i*4.27+p)*.22,level=.30+t*.59,spread=r*(.80*Math.sin((.10+t*.84)*Math.PI)+.17)*(1+.08*Math.sin(i*3.7)),start=[x+lean*level,h*level,z-.06*r*level],end=[start[0]+Math.cos(a)*spread,h*Math.min(1.01,level+.17),start[2]+Math.sin(a)*spread];
   tube(start,end,.024*r*(1-.5*t),.004*r,3,twig);
   cards(end[0],end[1],end[2],r*(1.26-.32*t),h*(.40-.08*t),a+.53,.08*r,i%2,.88+.12*Math.sin(i*2.4+p),detail?3:2);
   cards(start[0]+.60*(end[0]-start[0]),start[1]+.68*(end[1]-start[1])+.045*h,start[2]+.60*(end[2]-start[2]),r*(.68-.10*t),h*.28,a+1.13,.07*r,(i+1)%2,.97,1);
  }
  cards(top[0],h*.92,top[2],r*.81,h*.28,p+1,.04*r,1,1,2);
 }
 function conifer(x,z,h,r,p){
  tube([x,-.07,z],[x+.02*r,h,z],.045*r,.004*r,detail?5:4,bark);
  const levels=detail?7:5,arms=detail?5:4;
  for(let j=0;j<levels;j++){
   const t=j/(levels-1),y=h*(.22+t*.68),spread=r*(1-t*.84);for(let i=0;i<arms;i++){
    const a=p+i*2*Math.PI/arms+j*.71,ex=x+Math.cos(a)*spread,ez=z+Math.sin(a)*spread,ey=y-h*.03*(1-t);
    if(detail)tube([x,y,z],[ex,ey,ez],.012*r,.002*r,3,twig);
    cards((x+ex)*.5,ey+h*.035,(z+ez)*.5,spread*1.45,Math.max(h*.11,h*.24*(1-t)),a,spread*.12,2,.82+.15*Math.sin(j*3+i),1);
   }
  }
  cards(x,h*.94,z,r*.32,h*.17,p,0,2,1,2);
 }
 if(birch){deciduous(-.32,-.07,.88,.58,.19);deciduous(.36,.23,.73,.51,.63);if(detail)deciduous(.08,-.38,.99,.41,.93);}
 else{conifer(0,0,1,.60,.1);if(detail)conifer(.56,.23,.75,.32,.6);}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('color',new T.Float32BufferAttribute(col,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();g.computeBoundingSphere();return g;
}
export function forestCandidates({obstacleTop=null,clearRoad=makeRoadClearance(),step=40}={}){
 const buckets=new Map(),totals={sampled:0,mapped:0,trees:0,birch:0,spruce:0,rejectedSlope:0,rejectedRoad:0,rejectedObstacle:0,rejectedEdge:0};const sz=1050;
 // Gather sparse 1km candidate blocks from the actual mapped forest raster,
 // not the original eastern world bounding box. Expanded DEM_REGION is optional.
 // The candidate grid and deterministic seed are independent of raster boundaries.
 const blockCells=25,blockSize=step*blockCells,blocks=new Map();
 for(const d of [DEMS.DEM_WIDE,DEMS.DEM_NEAR,DEMS.DEM_REGION])if(d?.n50){
  for(let j=0;j<d.height;j++)for(let i=0;i<d.width;i++)if(d.n50[j*d.width+i]===4){
   const q=toWorld(d.east+i*d.step,d.north-j*d.step),pad=d.step*.78+step;
   for(let bz=Math.floor((q.z-pad)/blockSize);bz<=Math.floor((q.z+pad)/blockSize);bz++)for(let bx=Math.floor((q.x-pad)/blockSize);bx<=Math.floor((q.x+pad)/blockSize);bx++)blocks.set(key(bx,bz),[bx,bz]);
  }
 }
 totals.mappedBlocks=blocks.size;
 for(const [bx,bz] of blocks.values())for(let iz=bz*blockCells;iz<(bz+1)*blockCells;iz++)for(let ix=bx*blockCells;ix<(bx+1)*blockCells;ix++){
  let x=(ix+.12+.76*rand(ix,iz,1))*step,z=(iz+.12+.76*rand(ix,iz,2))*step;totals.sampled++;
  if(mappedSurface(x,z).kind!==4)continue;totals.mapped++;
  const y=terrainHeight(x,z);if(y<2.8||y>460||inAirfield(x,z,-35))continue;
  const gx=(terrainHeight(x+10,z)-terrainHeight(x-10,z))/20,gz=(terrainHeight(x,z+10)-terrainHeight(x,z-10))/20;
  if(Math.hypot(gx,gz)>.72){totals.rejectedSlope++;continue;}
  if(!clearRoad(x,z)){totals.rejectedRoad++;continue;}
  let a=rand(ix,iz,3),species=a<.83||y>190?'birch':'spruce',h=species==='birch'?4.0+rand(ix,iz,4)*6.5:8.5+rand(ix,iz,4)*5.8,w=species==='birch'?4.1+rand(ix,iz,5)*3.3:3.5+rand(ix,iz,5)*2.6;
  // Keep crowns within mapped forest; road and building clearances checked at center and offsets.
  let points=[[x,z],[x+w,z],[x-w,z],[x,z+w],[x,z-w]];
  if(points.some(p=>mappedSurface(...p).kind!==4)){totals.rejectedEdge++;continue;}
  if(points.some(p=>!clearRoad(...p))){totals.rejectedRoad++;continue;}
  if(obstacleTop&&points.some(p=>Number.isFinite(obstacleTop(...p)))){totals.rejectedObstacle++;continue;}
  const k=key(Math.floor(x/sz),Math.floor(z/sz));let b=buckets.get(k);if(!b)buckets.set(k,b={birch:[],spruce:[]});
  b[species].push({x,y,z,h,w,a:rand(ix,iz,6)*Math.PI*2,shade:.83+rand(ix,iz,7)*.30,order:rand(ix,iz,8)});totals.trees++;totals[species]++;
 }
 return{buckets,totals};
}
// Bake an orthographic 96px image from the original low-mesh triangle geometry.
// Two tight crossed cutout cards retain the silhouette without a live render pass.
function bakeSilhouette(g){
 const N=96,p=g.attributes.position.array,c=g.attributes.color.array,uv=g.attributes.uv.array,ix=g.index.array;
 let left=Infinity,right=-Infinity,bottom=Infinity,top=-Infinity;
 for(let k=0;k<p.length;k+=3){left=Math.min(left,p[k]);right=Math.max(right,p[k]);bottom=Math.min(bottom,p[k+1]);top=Math.max(top,p[k+1]);}
 // Symmetric card width; small texture padding avoids sampling over the atlas edge.
 const r=Math.max(-left,right)+.035,minY=bottom-.02,maxY=top+.02,rgba=new Uint8Array(N*N*4),depth=new Float32Array(N*N);depth.fill(-Infinity);
 const tx=x=>(x/r*.5+.5)*(N-1),ty=y=>(y-minY)/(maxY-minY)*(N-1);
 const srgb=x=>Math.round(255*Math.max(0,Math.min(1,x<=.0031308?12.92*x:1.055*x**(1/2.4)-.055)));
 for(let k=0;k<ix.length;k+=3){
  let ia=ix[k]*3,ib=ix[k+1]*3,ic=ix[k+2]*3,ax=tx(p[ia]),ay=ty(p[ia+1]),bx=tx(p[ib]),by=ty(p[ib+1]),cx=tx(p[ic]),cy=ty(p[ic+1]),den=(by-cy)*(ax-cx)+(cx-bx)*(ay-cy);if(Math.abs(den)<1e-6)continue;
  let x0=Math.max(0,Math.floor(Math.min(ax,bx,cx))),x1=Math.min(N-1,Math.ceil(Math.max(ax,bx,cx))),y0=Math.max(0,Math.floor(Math.min(ay,by,cy))),y1=Math.min(N-1,Math.ceil(Math.max(ay,by,cy)));
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){let a=((by-cy)*(x-cx)+(cx-bx)*(y-cy))/den,b=((cy-ay)*(x-cx)+(ax-cx)*(y-cy))/den,d=1-a-b;if(a<0||b<0||d<0)continue;let z=a*p[ia+2]+b*p[ib+2]+d*p[ic+2],i=y*N+x;if(z<depth[i])continue;const ua=ix[k]*2,ub=ix[k+1]*2,uc=ix[k+2]*2,N2=FOLIAGE_ATLAS_SIZE,tu=Math.max(0,Math.min(N2-1,Math.floor((a*uv[ua]+b*uv[ub]+d*uv[uc])*N2))),tv=Math.max(0,Math.min(N2-1,Math.floor((a*uv[ua+1]+b*uv[ub+1]+d*uv[uc+1])*N2))),tex=(tv*N2+tu)*4;if(leafPixels[tex+3]<115)continue;depth[i]=z;for(let j=0;j<3;j++){let q=leafPixels[tex+j]/255,linear=q<=.04045?q/12.92:((q+.055)/1.055)**2.4;rgba[i*4+j]=srgb(linear*(a*c[ia+j]+b*c[ib+j]+d*c[ic+j])*(.88+.13*Math.max(0,z/r)));}rgba[i*4+3]=255;}
 }
 // Fill edge RGB behind transparent pixels (no black fringe when minified).
 for(let y=1;y<N-1;y++)for(let x=1;x<N-1;x++){let i=(y*N+x)*4;if(rgba[i+3])continue;for(let j of [i-4,i+4,i-N*4,i+N*4])if(rgba[j+3]){rgba[i]=rgba[j];rgba[i+1]=rgba[j+1];rgba[i+2]=rgba[j+2];break;}}
 const texture=new T.DataTexture(rgba,N,N,T.RGBAFormat);texture.colorSpace=T.SRGBColorSpace;texture.generateMipmaps=true;texture.minFilter=T.LinearMipmapLinearFilter;texture.magFilter=T.LinearFilter;texture.needsUpdate=true;
 let verts=[],cardUV=[],inds=[];for(let a of [0,Math.PI/2]){let dx=Math.cos(a)*r,dz=Math.sin(a)*r,start=verts.length/3;verts.push(-dx,minY,-dz,dx,minY,dz,dx,maxY,dz,-dx,maxY,-dz);cardUV.push(0,0,1,0,1,1,0,1);inds.push(start,start+1,start+2,start,start+2,start+3);}
 const card=new T.BufferGeometry();card.setAttribute('position',new T.Float32BufferAttribute(verts,3));card.setAttribute('uv',new T.Float32BufferAttribute(cardUV,2));card.setIndex(inds);card.computeVertexNormals();card.computeBoundingSphere();return{card,texture,opaque:depth.reduce((n,z)=>n+Number.isFinite(z),0)};
}
export function makeLofotenForest({obstacleTop=null,surfaceHeight=null,atmo=null,registry=null}={}){
 const start=performance.now(),group=new T.Group(),{buckets,totals}=forestCandidates({obstacleTop});group.name='Kartverket N50 · Nordic woodland';const authored=makeAuthoredForest(registry,group,surfaceHeight);
 const g={birch:[geo('birch',false),geo('birch',true)],spruce:[geo('spruce',false),geo('spruce',true)]};
 const baked={birch:bakeSilhouette(g.birch[0]),spruce:bakeSilhouette(g.spruce[0])};
 const ranges={value:new T.Vector4(410,490,0,1)},limit={value:2500},tipTime={value:0},tipEnable={value:0};
 // Complementary screen-door thresholds make paired adjacent LODs overlap without alpha blending.
 // All three tiers use actual camera-to-tree distance instead of cluster centre.
 function fade(mat,tier){
  mat.customProgramCacheKey=()=> 'lofoten-forest-v15-handoff-'+tier;
  mat.onBeforeCompile=sh=>{
   sh.uniforms.uForestRanges=ranges;
   if(atmo){sh.uniforms.uRainbowAmount=atmo.u.uRainbowAmount??{value:0};sh.uniforms.uForestSun=atmo.u.uSun;sh.uniforms.uForestHorizon=atmo.u.uHorizon;sh.uniforms.uForestZenith=atmo.u.uZenith;sh.uniforms.uForestScatter=atmo.u.uScatter;sh.uniforms.uForestHaze=atmo.u.uHazeDensity;}sh.uniforms.uForestLimit=limit;sh.uniforms.uNordicTipTime=tipTime;sh.uniforms.uNordicTipEnable=tipEnable;
   sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nuniform vec4 uForestRanges; uniform float uForestLimit; uniform float uNordicTipTime,uNordicTipEnable; varying vec2 vForestWindow; varying vec3 vForestWorld;').replace('#include <begin_vertex>',`#include <begin_vertex>
    vec3 treeOrigin=(modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz;
    float treeD=distance(treeOrigin,cameraPosition),ab=smoothstep(uForestRanges.x,uForestRanges.y,treeD),bc=smoothstep(uForestRanges.z,uForestRanges.w,treeD);
    float endFade=1.-smoothstep(uForestLimit-350.,uForestLimit,treeD);
    ${tier===0?`if(uNordicTipEnable>0.){
      float phase=dot(treeOrigin.xz,vec2(.037,.019)),height=max(position.y,0.);
      float trunk=height*.008*sin(uNordicTipTime*.47+phase);
      float bough=smoothstep(.20,.78,height)*.012*sin(uNordicTipTime*1.9+phase*1.7+position.x*1.7);
      float tips=smoothstep(.65,1.,height)*.009*sin(uNordicTipTime*5.1+phase*2.3+position.z*4.);
      transformed.x+=(trunk+bough+tips)*(1.-smoothstep(330.,490.,treeD));
    }`:''}
    vForestWindow=${tier===0||tier===1?'vec2(0.,1.-ab)':'vec2(1.-ab,1.)'};
    vForestWindow.y=min(vForestWindow.y,endFade); vForestWorld=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;`);
   sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nvarying vec2 vForestWindow; varying vec3 vForestWorld;').replace('#include <alphatest_fragment>',`#include <alphatest_fragment>
    float pattern=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
    if(pattern<vForestWindow.x||pattern>=vForestWindow.y)discard;`);
   if(atmo){sh.fragmentShader=sh.fragmentShader.replace('#include <common>',`#include <common>
    uniform vec3 uForestSun,uForestHorizon,uForestZenith;uniform float uForestScatter,uForestHaze;
    ${AERIAL_PERSPECTIVE}`).replace('#include <tonemapping_fragment>',`gl_FragColor.rgb=asterHaze(gl_FragColor.rgb,vForestWorld,uForestHorizon,uForestZenith,uForestSun,uForestHaze,uForestScatter);
    #include <tonemapping_fragment>`);}

  };if(atmo)mat.fog=false;return mat;
 }
 const nearMat=fade(new T.MeshStandardMaterial({vertexColors:true,map:leafAtlas,alphaTest:.45,side:T.DoubleSide,roughness:.92,metalness:0,envMapIntensity:.12}),0);
 const midMat=fade(new T.MeshLambertMaterial({vertexColors:true,map:leafAtlas,alphaTest:.45,side:T.DoubleSide}),1);
 const farMats={};for(let type of ['birch','spruce'])farMats[type]=fade(new T.MeshLambertMaterial({map:baked[type].texture,alphaTest:.50,alphaToCoverage:true,side:T.DoubleSide}),2);
 const wind=installForestWind(nearMat),windLow=installForestWind(midMat),p=new T.Vector3(),frustum=new T.Frustum(),pm=new T.Matrix4(),clusters=[],active=[],plans=[],pool=[];
 const transformStore=createForestTransformStore(T,{lazy:new URLSearchParams(globalThis.location?.search||'').get('forestTransforms')!=='off'});
 let index=0,maxCount=1;
 for(const bucket of buckets.values())for(const species of ['birch','spruce']){
  let trees=bucket[species];if(!trees.length)continue;trees.sort((a,b)=>a.order-b.order);const heights=transformStore.heightsFor(trees),box=new T.Box3();
  for(const t of trees){p.set(t.x,t.y-.10,t.z);box.expandByPoint(p);}
  box.expandByScalar(45);const sphere=box.getBoundingSphere(new T.Sphere());maxCount=Math.max(maxCount,trees.length);
  const c={id:index++,species,trees,heights,matrices:null,colors:null,sphere,version:0,refreshed:-9999,quality:'',revision:-1,terrainStamp:'',tileKeys:[...new Set(trees.map(t=>Math.floor(t.x/1450)+','+Math.floor(t.z/1450)))],distance:0,tiers:[null,null,null],plans:[]};
  clusters.push(c);if(!transformStore.lazy)transformStore.ensure(c);
 }
 buckets.clear();
 totals.clusters=clusters.length;totals.poolCapacity=maxCount;totals.geometryTriangles={near:g.birch[1].index.count/3,mid:g.birch[0].index.count/3,impostor:4};totals.impostorOpaquePixels={birch:baked.birch.opaque,spruce:baked.spruce.opaque};totals.buildMs=Math.round(performance.now()-start);totals.lodPolicy='geometry 0–450m; crossed cards 450–2500m; mapped terrain canopy relief only beyond';group.userData.totals=totals;
 // Align every visible cluster to the actual current triangulated terrain,
 // not the source DEM interpolation. Recompute its conservative sphere as LOD
 // morphs or a newly refined terrain tile moves the visible surface.
 const alignBox=new T.Box3(),alignP=new T.Vector3();
 function terrainStamp(c,terrain){
  if(!terrain?.map||!terrain?.baseTiles)return '';
  let stamp='';for(const k of c.tileKeys){const entry=terrain.map.has(k)?terrain.map.get(k):terrain.baseTiles.get(k),g=entry?.mesh?.geometry;stamp+=k+':'+(g?.id??-1)+':'+(g?.attributes.position.version??0)+';';}return stamp;
 }
 function align(c,quality,frame,revision){if(!surfaceHeight)return;
  alignBox.makeEmpty();let maxError=0;
  for(let i=0;i<c.trees.length;i++){const t=c.trees[i],h=surfaceHeight(t.x,t.z),y=(Number.isFinite(h)?h:t.y)-.10;maxError=Math.max(maxError,Math.abs(c.heights[i]-y));c.heights[i]=y;if(c.matrices)c.matrices[i*16+13]=y;alignBox.expandByPoint(alignP.set(t.x,y,t.z));}
  alignBox.expandByScalar(45);c.sphere=alignBox.getBoundingSphere(c.sphere);
  c.version++;c.refreshed=frame;c.quality=quality;c.revision=revision;return maxError;
 }
 // Soft forest contact/AO patches are one batched conforming mesh; each fan
 // follows the exact rendered terrain samples at centre and perimeter.
 const MAX_ROOTS=260,MAX_SUN_SHADOWS=12,ROOT_SEG=8,rootPositions=new Float32Array((MAX_ROOTS+MAX_SUN_SHADOWS)*ROOT_SEG*9),rootRadius=new Float32Array((MAX_ROOTS+MAX_SUN_SHADOWS)*ROOT_SEG*3),rootKind=new Float32Array((MAX_ROOTS+MAX_SUN_SHADOWS)*ROOT_SEG*3);
 const rootGeo=new T.BufferGeometry();rootGeo.setAttribute('position',new T.BufferAttribute(rootPositions,3).setUsage(T.DynamicDrawUsage));rootGeo.setAttribute('rootRadius',new T.BufferAttribute(rootRadius,1).setUsage(T.DynamicDrawUsage));rootGeo.setAttribute('rootKind',new T.BufferAttribute(rootKind,1).setUsage(T.DynamicDrawUsage));rootGeo.setDrawRange(0,0);
 const rootMat=new T.ShaderMaterial({uniforms:{uDark:{value:new T.Vector3(.036,.054,.032)},uSunShadow:{value:0}},vertexShader:`attribute float rootRadius,rootKind;varying float vR,vKind;void main(){vR=rootRadius;vKind=rootKind;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,fragmentShader:`uniform vec3 uDark;uniform float uSunShadow;varying float vR,vKind;void main(){float a=mix(.21,uSunShadow,vKind)*pow(max(0.,1.-vR),1.30);if(a<.003)discard;gl_FragColor=vec4(0.,0.,0.,a);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`,transparent:true,depthWrite:false,side:T.DoubleSide});
 const rootContact=new T.Mesh(rootGeo,rootMat);rootContact.frustumCulled=false;rootContact.renderOrder=1;rootContact.visible=false;rootContact.name='Conforming terrain-root contact occlusion';group.add(rootContact);
 let lastRootKey='',rootCount=0,rootMs=0;
 function contacts(camera,active,quality,frame){
  rootMat.uniforms.uDark.value.set(.036,.054,.032).multiplyScalar(Math.max(.12,Math.min(1,atmo?.hemi?.intensity??1)));
  const high=quality==='high',medium=quality==='medium',range=high?480:medium?350:245,cap=high?MAX_ROOTS:medium?170:115,selected=[],parts=[];
  for(const c of active){if(c.distance>range||!c.plans.length)continue;const ids=[...new Set(c.plans.filter(p=>p.tier!==2).flatMap(p=>p.indices.concat(p.authoredIndices||[])))];if(!ids.length)continue;let used=0;
   for(const i of ids){const t=c.trees[i],distance=Math.hypot(t.x-camera.position.x,c.heights[i]-camera.position.y,t.z-camera.position.z);if(distance>range)continue;selected.push({t,c,i,distance});used++;}
   if(used)parts.push(c.id+':'+c.version+':'+used);
  }
  selected.sort((a,b)=>a.distance-b.distance);selected.length=Math.min(cap,selected.length);
  const sun=atmo?.u?.uSun?.value,beam=atmo?.sun?.intensity??0,cast=surfaceHeight&&sun&&sun.y>.13&&beam>.04&&atmo?.weather==='clear';
  rootMat.uniforms.uSunShadow.value=cast?Math.min(.38,.38*beam/(beam+.65))*Math.min(1,(sun.y-.13)/.23):0;
  const sunKey=cast?[sun.x,sun.y,sun.z].map(v=>Math.round(v*32)).join(','):'off';
  const id=parts.join('|')+'@'+Math.floor(camera.position.x/24)+','+Math.floor(camera.position.z/24)+'#'+sunKey;if(id===lastRootKey){rootContact.visible=rootCount>0;return;}lastRootKey=id;
  const start=performance.now();let n=0;function vertex(x,y,z,r,knd=0){const k=n*3;rootPositions[k]=x;rootPositions[k+1]=y;rootPositions[k+2]=z;rootRadius[n]=r;rootKind[n++]=knd;}
  for(const {t,c,i} of selected){
   const rx=t.w*.56,rz=t.w*.48,h=surfaceHeight?surfaceHeight(t.x,t.z):c.heights[i]+.10;if(!Number.isFinite(h))continue;
   for(let j=0;j<ROOT_SEG;j++){const a=j*Math.PI*2/ROOT_SEG,b=(j+1)*Math.PI*2/ROOT_SEG,ax=t.x+Math.cos(a)*rx,az=t.z+Math.sin(a)*rz,bx=t.x+Math.cos(b)*rx,bz=t.z+Math.sin(b)*rz;
    const ay=surfaceHeight?surfaceHeight(ax,az):h,by=surfaceHeight?surfaceHeight(bx,bz):h;
    if(!Number.isFinite(ay)||!Number.isFinite(by)||Math.max(Math.abs(ay-h),Math.abs(by-h))>rx*1.3)continue;
    vertex(t.x,h+.055,t.z,0);vertex(ax,ay+.055,az,1);vertex(bx,by+.055,bz,1);
   }
  }
  rootCount=Math.round(n/(ROOT_SEG*3));
  // Small, terrain-conforming penumbrae for the nearest sunlit tree canopies.
  // Existing draw, no shadow-map pass. Skip water and steep displaced surfaces.
  if(cast){const horiz=Math.hypot(sun.x,sun.z),ux=-sun.x/Math.max(.001,horiz),uz=-sun.z/Math.max(.001,horiz);let shadows=0;
   for(const {t,distance} of selected){if(shadows>=MAX_SUN_SHADOWS||distance>120)break;
    const shift=Math.min(18,t.h*.56*horiz/sun.y),cx=t.x+ux*shift,cz=t.z+uz*shift,h=surfaceHeight(cx,cz),base=surfaceHeight(t.x,t.z);
    const dry=(x,z)=>[1,4].includes(mappedSurface(x,z).kind);
    if(!Number.isFinite(h)||!Number.isFinite(base)||!dry(cx,cz)||Math.abs(h-base)>5)continue;
    const major=Math.min(10,Math.max(t.w*.60,t.h*.23*horiz/sun.y+t.w*.35)),minor=t.w*.58;let ring=[];for(let j=0;j<ROOT_SEG;j++){const a=j*Math.PI*2/ROOT_SEG,x=cx+ux*Math.cos(a)*major-uz*Math.sin(a)*minor,z=cz+uz*Math.cos(a)*major+ux*Math.sin(a)*minor,y=surfaceHeight(x,z);if(!Number.isFinite(y)||!dry(x,z)||Math.abs(y-h)>3){ring=[];break;}ring.push([x,y+.058,z]);}
    if(ring.length!==ROOT_SEG)continue;
    for(let j=0;j<ROOT_SEG;j++){vertex(cx,h+.058,cz,0,1);vertex(...ring[j],1,1);vertex(...ring[(j+1)%ROOT_SEG],1,1);}shadows++;
   }
  }
  rootGeo.setDrawRange(0,n);rootGeo.attributes.position.needsUpdate=rootGeo.attributes.rootRadius.needsUpdate=rootGeo.attributes.rootKind.needsUpdate=true;rootContact.visible=n>0;rootMs=performance.now()-start;
 }
 function allocate(){
  const mesh=new T.InstancedMesh(g.birch[0],midMat,maxCount);mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.instanceColor=new T.InstancedBufferAttribute(new Float32Array(maxCount*3),3);mesh.instanceColor.setUsage(T.DynamicDrawUsage);
  mesh.boundingSphere=new T.Sphere();mesh.visible=false;mesh.frustumCulled=true;group.add(mesh);
  const holder={mesh,cluster:null,tier:-1,version:-1,keep:false};pool.push(holder);return holder;
 }
 function release(holder){if(holder.cluster)holder.cluster.tiers[holder.tier]=null;holder.cluster=null;holder.tier=-1;holder.version=-1;holder.selection='';holder.mesh.visible=false;}
 function materialAndGeometry(c,tier){return tier===0?[nearMat,g[c.species][1]]:tier===1?[midMat,g[c.species][0]]:[farMats[c.species],baked[c.species].card];}
 let frame=0;
 group.userData.stats={visible:0,detailed:0,middle:0,impostors:0,clusters:0,triangles:0,pool:0,transforms:transformStore.info()};
 group.userData.update=(camera,quality,t=0,terrainState={})=>{
  const high=quality==='high',medium=quality==='medium',nearDetail=high,maxRange=2500,ab0=410,ab1=490,bc0=0,bc1=1;
  ranges.value.set(ab0,ab1,bc0,bc1);limit.value=maxRange;tipTime.value=Number.isFinite(t)?t%6000:0;tipEnable.value=high?1:medium?.65:0;wind.update(t,nearDetail?'high':quality);windLow.update(t,medium?'high':'low');camera.updateMatrixWorld();frustum.setFromProjectionMatrix(pm.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  frame++;active.length=plans.length=0;let visible=0,detailed=0,middle=0,impostors=0,draws=0,triangles=0,refresh=high?5:medium?4:3,grounded=0,maxAlignment=0;const revision=terrainState.revision??0,morphing=!!terrainState.morphing,alignmentStart=performance.now();
  let maxDraws=high?36:medium?28:18,maxTriangles=high?80000:medium?42000:18000;
  for(const c of clusters){c.plans.length=0;const d=camera.position.distanceTo(c.sphere.center);c.distance=Math.max(0,d-c.sphere.radius);c.far=d+c.sphere.radius;if(c.distance<maxRange&&frustum.intersectsSphere(c.sphere))active.push(c);}
  active.sort((a,b)=>a.distance-b.distance);const reserved=authored.reserve(camera,quality,active);maxDraws-=reserved.draws;maxTriangles-=reserved.triangles;
  // Priority guarantees closest detailed trees survive a crowded camera field first.
  // For a tier-transition shell both adjacent geometry versions are kept and dither-complemented.
  for(const tier of [nearDetail?0:1,2])for(const c of active){
   if(draws>=maxDraws||triangles>=maxTriangles)break;
   const a=c.distance,b=c.far,hys=c.tiers[tier]?70:0;
   if(tier!==2&&a>ab1+hys)continue;
   if(tier===2&&(b<ab0-hys||a>maxRange))continue;
   const geom=tier===0?g[c.species][1]:tier===1?g[c.species][0]:baked[c.species].card,per=geom.index.count/3;
   // A shared deterministic subset through both transition meshes prevents shimmer.
   const density=high?.72:medium?.54:.38,available=Math.floor((maxTriangles-triangles)/per),indices=[];
   const cap=Math.min(c.trees.length,Math.max(1,Math.round(c.trees.length*density)));for(let i=0;i<cap&&indices.length<available;i++){const t=c.trees[i],d=Math.hypot(t.x-camera.position.x,c.heights[i]-camera.position.y,t.z-camera.position.z);if(tier===2?d>=ab0&&d<maxRange:d<ab1)indices.push(i);}
   const count=indices.length;if(!count)continue;const plan={c,tier,count,indices};plans.push(plan);c.plans.push(plan);draws++;visible+=count;triangles+=count*per;if(tier===0)detailed+=count;else if(tier===1)middle+=count;else impostors+=count;
  }
  for(const h of pool)h.keep=false;
  for(const {c,tier} of plans){const h=c.tiers[tier];if(h)h.keep=true;}
  for(const h of pool)if(!h.keep)release(h);
  // Exact changed-tile stamp: every active cluster is aligned before drawing
  // if any current terrain geometry identity or position-buffer version changed.
  // Camera-only movement reuses cached roots. This catches LOD replacement,
  // stitched borders and every geomorph update without periodic floating trees.
  const terrain=terrainState.terrain;
  for(const c of active)if(c.plans.length){
   const stamp=terrainStamp(c,terrain),stale=stamp?stamp!==c.terrainStamp:((c.revision!==revision&&frame-c.refreshed>(c.distance<750?5:20))||(morphing&&c.distance<900&&frame-c.refreshed>7)||frame-c.refreshed>110);
   if(!c.version||c.quality!==quality||stale&&((stamp&&terrain)||refresh>0)){
    maxAlignment=Math.max(maxAlignment,align(c,quality,frame,revision)||0);c.terrainStamp=stamp;if(!surfaceHeight){c.quality=quality;c.refreshed=frame;}grounded++;if(!stamp)refresh--;
   }
  }
  const authoredStats=authored.replace(plans,camera,reserved.triangles);
  for(const {c,tier,count} of plans){
   let holder=c.tiers[tier];if(!holder){holder=pool.find(h=>h.cluster===null)||allocate();c.tiers[tier]=holder;holder.cluster=c;holder.tier=tier;holder.version=-1;const [mat,geo]=materialAndGeometry(c,tier);holder.mesh.material=mat;holder.mesh.geometry=geo;holder.mesh.name=c.species+' / '+['near detailed','near low-poly','impostor'][tier];}
   const plan=c.plans.find(x=>x.tier===tier),mesh=holder.mesh,ids=plan.indices.filter(i=>{const t=c.trees[i],d=Math.hypot(t.x-camera.position.x,c.heights[i]-camera.position.y,t.z-camera.position.z);return tier===2?d>=ab0&&d<maxRange:d<ab1;});plan.indices=ids;plan.count=ids.length;const selection=ids.join(',');
   if(holder.version!==c.version||holder.selection!==selection){transformStore.ensure(c);for(let j=0;j<ids.length;j++){const i=ids[j];mesh.instanceMatrix.array.set(c.matrices.subarray(i*16,i*16+16),j*16);mesh.instanceColor.array.set(c.colors.subarray(i*3,i*3+3),j*3);}mesh.instanceMatrix.needsUpdate=mesh.instanceColor.needsUpdate=true;mesh.boundingSphere.copy(c.sphere);holder.version=c.version;holder.selection=selection;}
   mesh.visible=ids.length>0;mesh.count=ids.length;
  }
  // Report actual submitted visible trees (post-alignment distance filtering).
  visible=detailed=middle=impostors=draws=triangles=0;let maxSubmittedDistance=0;
  for(const p of plans){if(!p.count)continue;draws++;visible+=p.count;triangles+=p.count*materialAndGeometry(p.c,p.tier)[1].index.count/3;if(p.tier===2)impostors+=p.count;else detailed+=p.count;for(const i of p.indices){const t=p.c.trees[i];maxSubmittedDistance=Math.max(maxSubmittedDistance,Math.hypot(t.x-camera.position.x,p.c.heights[i]-camera.position.y,t.z-camera.position.z));}}
  transformStore.trim();contacts(camera,active,quality,frame);group.userData.stats={transforms:transformStore.info(),visible:visible+authoredStats.trees,detailed:detailed+authoredStats.trees,middle,impostors,clusters:draws+authoredStats.draws,triangles:triangles+authoredStats.triangles,authored:authoredStats,maxSubmittedDistance,lodHandoff:[410,490,2150,2500],total:totals.trees,pool:pool.length,culledClusters:clusters.length-active.length,rootContacts:rootCount,rootTriangles:rootGeo.drawRange.count/3,contactDraws:rootContact.visible?1:0,rootBuildMs:Math.round(rootMs*100)/100,groundedClusters:grounded,maxAlignment:Math.round(maxAlignment*1000)/1000,alignmentMs:Math.round((performance.now()-alignmentStart)*100)/100};
 };
 group.userData.dispose=()=>{transformStore.dispose();authored.dispose();rootGeo.dispose();rootMat.dispose();for(const h of pool)h.mesh.dispose();for(const gs of Object.values(g))for(const geom of gs)geom.dispose();for(const x of Object.values(baked)){x.card.dispose();x.texture.dispose();}nearMat.dispose();midMat.dispose();for(const mat of Object.values(farMats))mat.dispose();};
 return group;
}
