// V35: mobile terrain compatibility and route navigation.
import {kb as TextureLoader, O as SRGBColorSpace, e as DoubleSide, $a as MeshStandardMaterial} from './chunk-XXI635QI.js';
import {p as leknes} from './chunk-Z7LI7W3I.js';

const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
import {physicalMetres as physical,sourceUnits} from "./world-units.js";
const headingDegrees=angle=>((Math.round(angle*180/Math.PI+12.47)%360)+360)%360;
const formatBearing=angle=>String(headingDegrees(angle)).padStart(3,'0')+'°';

const isPhone=()=>navigator.maxTouchPoints>0&&Math.min(innerWidth,innerHeight)<740;
function configureTerrainMaterial(mat,max,{guard=false}={}){
  if(mat.userData.terrainCompatibility?.active)return;
  // The original terrain program can use 18 active fragment samplers; WebGL2
  // guarantees only 16. Choose a bounded program before the first player frame.
  const ready={value:0};
  const atlas=new TextureLoader().load(new URL('../natural-assets/natural-albedo-rough.webp',import.meta.url).href, t=>{
    t.colorSpace=SRGBColorSpace;t.anisotropy=2;t.needsUpdate=true;ready.value=1;
  },undefined,()=>{ready.value=0});
  // Existing DEM vertex colours, standard lit PBR, one CC0 material atlas.
  // No terrain geometry, coastlines, collision, or runway position is replaced.
  const runway=[leknes.x,leknes.z,Math.cos(leknes.heading),Math.sin(leknes.heading)];
  delete mat.defines?.NATURAL_REAL;delete mat.defines?.WINTER_REAL;
  mat.visible=true;mat.transparent=false;mat.depthWrite=true;mat.colorWrite=true;mat.side=DoubleSide;
  mat.userData.updateLandUse=()=>{};
  mat.userData.setAnisotropy=n=>{atlas.anisotropy=clamp(n,1,4);atlas.needsUpdate=true};
  mat.userData.terrainCompatibility={active:true,maxTextureUnits:max,source:'DEM vertex colours + one CC0 atlas; PBR standard material',budget:8};
  const compatibleHook=shader=>{
    shader.uniforms.uSafeTerrainAtlas={value:atlas};
    shader.uniforms.uSafeTerrainReady=ready;
    shader.vertexShader=shader.vertexShader.replace('#include <common>', '#include <common>\nvarying highp vec3 vSafeWorld;').replace('#include <begin_vertex>','#include <begin_vertex>\nvSafeWorld=(modelMatrix*vec4(position,1.0)).xyz;');
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
varying highp vec3 vSafeWorld;
uniform sampler2D uSafeTerrainAtlas;
uniform float uSafeTerrainReady;
vec4 safeAtlas(vec2 p,float tile){
  vec2 uv=vec2((tile+.012+fract(p.x)*.976)/3.,.012+fract(p.y)*.976);
  return texture2D(uSafeTerrainAtlas,uv);
}
`).replace('#include <color_fragment>',`#include <color_fragment>
if(abs(vSafeWorld.x)<14.98&&abs(vSafeWorld.z)<474.45)discard;
vec2 dl=vSafeWorld.xz-vec2(${runway[0]},${runway[1]});
vec2 along=vec2(${runway[2]},${runway[3]});
if(abs(dot(dl,along))<${leknes.runwayWidth/2-.02}&&abs(dot(dl,vec2(-along.y,along.x)))<${leknes.runwayLength/2-.05})discard;
float safeDistance=length(cameraPosition-vSafeWorld);
vec3 safeNormal=normalize(inverseTransformDirection(normalize(vNormal),viewMatrix));
float steep=1.0-smoothstep(.50,.84,abs(safeNormal.y));
float closeWeight=(1.0-smoothstep(130.0,1900.0,safeDistance))*uSafeTerrainReady;
vec4 grass=safeAtlas(vSafeWorld.xz/12.0,0.0);
vec4 rock=safeAtlas(vSafeWorld.xy/8.0+vSafeWorld.zy/11.0,2.0);
vec3 scan=mix(grass.rgb,rock.rgb,steep);
float texTone=dot(scan,vec3(.2126,.7152,.0722));
diffuseColor.rgb*=mix(1.0,clamp(.76+texTone*.65,.78,1.16),closeWeight*.8);
`);
  };
  if(guard){
    // During view construction, the existing microrelief layer attempts to wrap
    // the terrain shader again. Keep only this bounded shader until construction ends.
    Object.defineProperty(mat,'onBeforeCompile',{get:()=>compatibleHook,set:()=>{},configurable:true,enumerable:true});
  }else mat.onBeforeCompile=compatibleHook;
  mat.customProgramCacheKey=()=> 'terrain-v35-mobile-bounded-pbr';
  mat.needsUpdate=true;
}
export function installMobileTerrainCompatibility(view){
  if(!view?.renderer||!view.terrain?.mat)return false;
  const max=view.renderer.capabilities.maxTextures;
  if(!isPhone()&&max>=20)return false;
  configureTerrainMaterial(view.terrain.mat,max);
  view.terrain.mat.userData.terrainCompatibility.maxTextureUnits=max;
  // Mobile skyline cards must never hide real measured terrain.
  if(view.skyline){const update=view.skyline.update.bind(view.skyline);view.skyline.update=(camera,options={})=>update(camera,{...options,mode:'off'});view.skyline.prepareMain=()=>{};}
  return true;
}

// Scope the adapter to the exact terrain material during the legacy bundle's
// constructor, so even its very first warm-up shader obeys the mobile GPU cap.
// All ordinary material assignments are preserved and the prototype is restored.
export function constructCompatibleView(View,...args){
  if(!isPhone()){const v=new View(...args);installMobileTerrainCompatibility(v);return v;}
  const proto=MeshStandardMaterial.prototype,previous=Object.getOwnPropertyDescriptor(proto,'onBeforeCompile'),inherited=proto.onBeforeCompile;
  const captured=[];
  Object.defineProperty(proto,'onBeforeCompile',{
    configurable:true,get(){return inherited;},
    set(value){
      if(this.userData?.terrainMaterials&&!this.userData?.terrainCompatibility){
        configureTerrainMaterial(this,16,{guard:true});captured.push(this);
      }else Object.defineProperty(this,'onBeforeCompile',{value,writable:true,configurable:true,enumerable:true});
    }
  });
  let v;
  try{v=new View(...args)}
  finally{
    if(previous)Object.defineProperty(proto,'onBeforeCompile',previous);else delete proto.onBeforeCompile;
    for(const mat of captured){const hook=mat.onBeforeCompile;Object.defineProperty(mat,'onBeforeCompile',{value:hook,writable:true,configurable:true,enumerable:true});mat.customProgramCacheKey=()=> 'terrain-v35-mobile-bounded-pbr';mat.needsUpdate=true;}
  }
  installMobileTerrainCompatibility(v);
  if(v&&!v.software&&v.detail==='low')v.setRenderScale?.(.76);
  return v;
}

export function navigationCue(state,target){
  if(!target||!Number.isFinite(target.x)||!Number.isFinite(target.z))return '';
  const bearing=Math.atan2(target.x-state.x,state.z-target.z);
  const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
  // The PR now provides air-relative heading and actual ground track. In
  // flight compensate the measured drift so the displayed heading flies the
  // plotted route, rather than steering straight into a crosswind.
  const drift=state.phase==='airborne'&&state.speed>20&&Number.isFinite(state.track)?clamp(wrap(state.track-state.heading),-.55,.55):0;
  const desired=wrap(bearing-drift);
  const delta=wrap(desired-state.heading);
  const turn=Math.round(Math.abs(delta)*180/Math.PI);
  const command=turn<5?'STRAIGHT':delta>0?'RIGHT '+turn+'°':'LEFT '+turn+'°';
  return command+' · HDG '+formatBearing(desired);
}

export function createRouteChart(ctx,{sampleHeight,sampleSurface}){
  let cached=null;
  const size=180,margin=18,k=size-2*margin-20;
  function extentFor(state,dest,near,mission){
    if(near)return {cx:state.x,cz:state.z,span:sourceUnits(6000)};
    // Fit the complete rotated strip and aircraft. The destination is the
    // runway centre, so fitting only two points can crop the far threshold.
    const strip=dest.type==='checkpoint'?null:mission.to;
    const length=strip?.runwayLength||0, width=strip?.runwayWidth||0;
    const cos=Math.abs(Math.cos(strip?.heading||0)),sin=Math.abs(Math.sin(strip?.heading||0));
    const dx=(length*sin+width*cos)/2,dz=(length*cos+width*sin)/2;
    const left=Math.min(state.x,dest.x-dx),right=Math.max(state.x,dest.x+dx);
    const top=Math.min(state.z,dest.z-dz),bottom=Math.max(state.z,dest.z+dz);
    return {cx:(left+right)/2,cz:(top+bottom)/2,dx,dz,
      span:Math.max(sourceUnits(720),length*1.6,(right-left)*size/k,(bottom-top)*size/k)};
  }
  function bake(frame){
    const p=document.createElement('canvas');p.width=p.height=80;const c=p.getContext('2d');const img=c.createImageData(80,80);
    for(let iy=0;iy<80;iy++)for(let ix=0;ix<80;ix++){const x=frame.cx+(ix/79-.5)*frame.span,z=frame.cz+(iy/79-.5)*frame.span,h=sampleHeight(x,z),surface=sampleSurface(x,z),land=[1,4].includes(surface.kind)||(!surface.kind&&h>0),q=clamp(h/1200,0,1),j=(iy*80+ix)*4;
      img.data[j]=land?42+q*105:18;img.data[j+1]=land?72+q*83:48;img.data[j+2]=land?58+q*70:66;img.data[j+3]=255;}
    c.putImageData(img,0,0);return p;
  }
  function draw(state,mission,{near=false,target=mission.to}={}){
    if(!target)return;
    const frame=extentFor(state,target,near,mission);
    if(!cached||cached.mission!==mission.id||cached.near!==near||Math.hypot(cached.cx-frame.cx,cached.cz-frame.cz)>Math.max(40,frame.span*.045)||Math.abs(cached.span-frame.span)>frame.span*.10){
      cached={...frame,mission:mission.id,near,img:bake(frame)};
    }
    if(!near){
      // Refit immediately if a moving ownship or destination escapes the
      // protected inset, rather than substituting a misleading edge marker.
      const inside=(x,z,dx=0,dz=0)=>(Math.abs(x-cached.cx)+dx)*size/cached.span<=90-margin&&(Math.abs(z-cached.cz)+dz)*size/cached.span<=90-margin;
      if(!inside(state.x,state.z)||!inside(target.x,target.z,frame.dx,frame.dz))cached={...frame,mission:mission.id,near,img:bake(frame)};
    }
    const {cx,cz,span}=cached;
    const point=(x,z)=>[90+(x-cx)*size/span,90+(z-cz)*size/span];
    const own=point(state.x,state.z), destination=point(target.x,target.z);
    const outside=destination.some(v=>v<margin||v>size-margin);
    const anchor=(p)=>[clamp(p[0],margin,size-margin),clamp(p[1],margin,size-margin)];
    const A=anchor(own);
    let B=destination;
    if(outside){
      const dx=destination[0]-A[0],dy=destination[1]-A[1];
      const scale=Math.min(dx>0?(size-margin-A[0])/dx:dx<0?(margin-A[0])/dx:Infinity,dy>0?(size-margin-A[1])/dy:dy<0?(margin-A[1])/dy:Infinity,1);
      B=[A[0]+dx*scale,A[1]+dy*scale];
    }
    ctx.clearRect(0,0,size,size);ctx.drawImage(cached.img,0,0,size,size);
    if(mission.fields){
      ctx.save();
      for(const field of mission.fields){
        const [x,z]=point(field.x,field.z)
        ctx.save();ctx.translate(x,z);ctx.rotate(field.heading)
        ctx.fillStyle='#e1f2f5'
        const length=Math.max(5,field.runwayLength*size/span)
        ctx.fillRect(-1,-length/2,2,length);ctx.restore()
      }
      mission.points.forEach((place,i)=>{
        if(i===target.index)return
        const [x,z]=point(place.x,place.z)
        if(x<3||x>177||z<3||z>177)return
        ctx.fillStyle=state.discovered.includes(i)?'#8cc6ad':'#f7d28a'
        ctx.beginPath();ctx.arc(x,z,2.4,0,Math.PI*2);ctx.fill()
      })
      ctx.restore()
    }
    ctx.save();ctx.strokeStyle='#a8e1f2';ctx.lineWidth=2.5;ctx.setLineDash([5,4]);ctx.beginPath();ctx.moveTo(...A);ctx.lineTo(...B);ctx.stroke();ctx.setLineDash([]);
    // A precise runway marker appears as an outlined strip as you approach.
    const runway=mission.to;
    let stripBox;
    if(!outside&&target.type!=='checkpoint'&&span<19000&&runway?.runwayLength>0){
      const len=runway.runwayLength*size/span;
      // Keep the runway visible as a centreline at low magnification.
      const width=Math.max(3,(runway.runwayWidth||0)*size/span);
      const sin=Math.abs(Math.sin(runway.heading??0)),cos=Math.abs(Math.cos(runway.heading??0));
      stripBox=[...B,(len*sin+width*cos)/2,(len*cos+width*sin)/2];
      ctx.save();ctx.translate(...B);ctx.rotate(runway.heading??0);ctx.strokeStyle='#f3e3ad';ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(0,-len/2);ctx.lineTo(0,len/2);ctx.stroke();ctx.restore();
    }
    ctx.fillStyle='#f8d27f';ctx.strokeStyle='#182a31';ctx.lineWidth=2.4;
    if(outside){ctx.save();ctx.translate(...B);ctx.rotate(Math.atan2(B[0]-A[0],-(B[1]-A[1])));ctx.beginPath();ctx.moveTo(0,-9);ctx.lineTo(6,5);ctx.lineTo(-6,5);ctx.closePath();ctx.fill();ctx.stroke();ctx.restore();}
    else{ctx.beginPath();ctx.arc(B[0],B[1],6,0,Math.PI*2);ctx.fill();ctx.stroke();ctx.beginPath();ctx.moveTo(B[0]-8,B[1]);ctx.lineTo(B[0]+8,B[1]);ctx.moveTo(B[0],B[1]-8);ctx.lineTo(B[0],B[1]+8);ctx.strokeStyle='#f8d27f';ctx.lineWidth=1;ctx.stroke();}
    const targetName=target.name||target.icao||runway?.name||runway?.icao||'Destination';
    const label=target.type==='checkpoint'?targetName:(target.icao||runway?.icao||targetName);
    // Name the actual selected location, not a generic CHECK marker. Keep the
    // text inside the chart and clear of the ownship and bottom scale.
    ctx.font='bold 16px Arial';ctx.textAlign='center';ctx.textBaseline='middle';
    const labelWidth=Math.min(156,ctx.measureText(label).width),half=labelWidth/2+4;
    const beacon=target.optionalWaypoint;
    const marker=beacon&&!beacon.required?point(beacon.x,beacon.z):null;
    // Airport labels need room beside the whole rotated strip. Keep a stable
    // side until the edge, aircraft, or north indicator blocks that placement.
    const xx=clamp(B[0],half,size-half);
    const vertical=[[xx,B[1]-21],[xx,B[1]+21]];
    const horizontal=[];
    if(stripBox){
      const delta=half+Math.max(12,stripBox[2])+4;
      const yy=clamp(B[1],17,153);
      for(const offset of [0,-24,24,-48,48]){
        for(const side of [1,-1])horizontal.push([B[0]+side*delta,yy+offset]);
      }
      const gap=stripBox[3]+14;
      vertical.push([xx,B[1]-gap],[xx,B[1]+gap]);
    }
    const fixed=[[...A,12,12],[...B,10,10],[12,12,10,9]];
    if(stripBox)fixed.push(stripBox);
    const slots=horizontal.concat(vertical).filter(([x,y])=>
      x>=half && x<=size-half && y>=17 && y<=153 &&
      fixed.every(([cx,cy,w,h])=>Math.abs(x-cx)>half+w||Math.abs(y-cy)>10+h));
    const [labelX,labelY]=slots.find(([x,y])=>!marker||
      Math.abs(x-marker[0])>half+5||Math.abs(y-marker[1])>15) ??
      slots[0] ?? [xx,clamp(B[1]+(B[1]<90?24:-24),17,153)];
    ctx.lineWidth=4;ctx.strokeStyle='#101e28';ctx.strokeText(label,labelX,labelY,156);ctx.fillStyle='#ffe2a0';ctx.fillText(label,labelX,labelY,156);
    // Only the main objective drives zoom, course, distance and edge arrows.
    // An unvisited optional beacon has a distinct icon at its true location.
    let optionalName='';
    if(marker){
      const [x,y]=marker;
      const keepClear=[[labelX,labelY,half,10],[12,12,10,9]];
      if(stripBox)keepClear.push(stripBox);
      const free=(cx,cy,w,h)=>keepClear.every(([bx,by,bw,bh])=>
        Math.abs(cx-bx)>w+bw||Math.abs(cy-by)>h+bh);
      if(x>=6&&x<=size-6&&y>=6&&y<=156&&free(x,y,5,5)&&
         Math.hypot(x-A[0],y-A[1])>17&&Math.hypot(x-B[0],y-B[1])>13){
        optionalName=beacon.name;
        ctx.save();
        ctx.font='bold 13px Arial';
        const text='OPT · '+optionalName;
        const w=Math.min(156,ctx.measureText(text).width)/2+4;
        const tx=clamp(x,w,size-w);
        keepClear.push([...A,12,12],[...B,10,10]);
        const ty=[-17,17,-24,24,-36,36].map(dy=>y+dy).find(v=>v>=12&&v<=153&&free(tx,v,w,9));
        ctx.strokeStyle='#10232d';ctx.fillStyle='#77ffe0';ctx.lineWidth=2;
        ctx.beginPath();ctx.moveTo(x,y-4);ctx.lineTo(x+4,y);ctx.lineTo(x,y+4);ctx.lineTo(x-4,y);ctx.closePath();
        ctx.stroke();ctx.fill();
        if(ty!==undefined){ctx.lineWidth=4;ctx.strokeText(text,tx,ty,156);ctx.fillText(text,tx,ty,156)}
        ctx.restore();
      }
    }
    ctx.save();ctx.translate(...A);ctx.rotate(state.heading);ctx.beginPath();ctx.moveTo(0,-11);ctx.lineTo(7,8);ctx.lineTo(0,4);ctx.lineTo(-7,8);ctx.closePath();ctx.fillStyle='#fff';ctx.strokeStyle='#112633';ctx.lineWidth=2;ctx.fill();ctx.stroke();ctx.restore();
    // When the aircraft is already over the target, retain a visible exact
    // amber ring around it instead of obscuring the destination under ownship.
    if(!outside&&Math.hypot(B[0]-A[0],B[1]-A[1])<18){
      ctx.beginPath();ctx.arc(B[0],B[1],10,0,Math.PI*2);
      ctx.strokeStyle='#182a31';ctx.lineWidth=3;ctx.stroke();
      ctx.strokeStyle='#f8d27f';ctx.lineWidth=1.8;ctx.stroke();
    }
    ctx.font='bold 14px Arial';ctx.fillStyle='#fff';ctx.textAlign='left';ctx.fillText('N',7,12);
    const spanMeters=physical(span);
    const scaleMeters=[100,200,500,1000,2000,5000,10000,20000].filter(v=>v<=spanMeters*.27).at(-1)||100;
    const scaleWidth=scaleMeters*size/spanMeters;
    const scaleText=scaleMeters<1000?scaleMeters+'m':(scaleMeters/1000)+'km';
    ctx.strokeStyle='#10232d';ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(7,173);ctx.lineTo(7+scaleWidth,173);ctx.stroke();
    ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(7,170);ctx.lineTo(7,173);ctx.lineTo(7+scaleWidth,173);ctx.lineTo(7+scaleWidth,170);ctx.stroke();
    ctx.textBaseline='middle';ctx.strokeStyle='#10232d';ctx.lineWidth=3;ctx.strokeText(scaleText,12+scaleWidth,172);ctx.fillStyle='#fff';ctx.fillText(scaleText,12+scaleWidth,172);ctx.restore();
    const rangeKm=Math.round(spanMeters/100)/10;
    return {rangeKm,spanMeters,distanceMeters:physical(Math.hypot(target.x-state.x,target.z-state.z)),targetName,scaleMeters,optionalName,outside,ownship:A,destination:B,projectedDestination:destination,mode:near?'near':'route'};
  }
  return {draw};
}
