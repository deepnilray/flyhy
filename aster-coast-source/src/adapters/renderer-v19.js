import {toWorld} from '../data/world-frame.js';
import {warmDepartureTerrain} from '../core/launch-readiness.js';
import {prepareRendererInputs} from '../core/renderer-inputs.js';
import {deviceQualityPolicy,createAdaptiveQuality,readLocalQualitySignals} from '../core/adaptive-render-quality.js';
import {bindRenderTerrain} from '../data/render-terrain-binding.js';
import {prepareCoastalRenderContract,installCoastalRenderContract} from '../data/coastal-render-contract.js';
const DEFAULTS=Object.freeze({quality:'low',postQuality:'low',light:'day',weather:'clear',skyGuides:'off',season:'auto',toneCurve:'aces',aoMode:'off',giMode:'off',renderPath:'forward',ssrMode:'off',antiAlias:'taa',shadowMode:'pcf',waterModel:'classic',skylineMode:'cards',skylineCurvature:'on',atmosphere:'auto',mistQuality:'auto'});
async function readRows(baseURL){
 const r=await fetch(new URL('data/full-terrain-errors.json',baseURL));if(!r.ok)throw Error('Required terrain survey data unavailable');
 const bytes=await r.arrayBuffer(),sha=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(n=>n.toString(16).padStart(2,'0')).join('');
 if(sha!=='886585a9678802a78f8e4ef38db1072d4bd3bdce0637071dba917cc309ca7503')throw Error('Terrain survey table integrity failed');
 return JSON.parse(new TextDecoder().decode(bytes));
}
export async function createRenderer({canvas,state,terrain,baseURL=document.baseURI,onLost=()=>{},settings={}}){
 if(!terrain.terrainInfo().verified)throw Error('Finalize terrain before visual allocation');
 bindRenderTerrain({rawHeight:terrain.rawHeight,mappedSurface:terrain.mappedSurface,detailResolution:terrain.detailResolution});
 // All inputs are independent after the authoritative DEM is bound.
 const signals=readLocalQualitySignals(),auto=settings.quality==='auto',preflightPolicy=deviceQualityPolicy(signals);
 const startingTier=auto?preflightPolicy.initial:settings.quality;
 const [rows,visual,assetInput,coastInput,materialInput]=await prepareRendererInputs({
  rows:async()=>{const [{installTerrainErrorRows},rows]=await Promise.all([import('../../source-v19/terrain-stream.js'),readRows(baseURL)]);return {install:()=>installTerrainErrorRows(rows)}},
  visual:async()=>{const m=await import('../../source-v19/visual.js');await m.prepareOsmSource();return {module:m,discard:m.releaseOsmSource}},
  assets:async()=>{const {loadFlyhyAssets}=await import('../../source-v19/flyhy-assets.js');const value=await loadFlyhyAssets(state.aircraft);return {value,discard:()=>value.registry.discardUnpublished()}},
  coast:async()=>{const value=await prepareCoastalRenderContract({quality:startingTier,position:state});return {value,discard:()=>value.bitmap?.close()}},
  materials:async()=>{const m=await import('../../source-v19/terrain-photo-materials.js');await m.prepareTerrainPhotoMaterials();return {discard:m.discardUnpublishedTerrainPhotos}}
 });
 const {WebGLView,releaseOsmSource}=visual.module,assets=assetInput.value,coastData=coastInput.value;
 let view;
 try{rows.install();view=new WebGLView(canvas,state,{...DEFAULTS,...settings,initialDetail:startingTier},assets,{deferFirstPresentation:true});}
 catch(e){await Promise.allSettled([coastInput,assetInput,materialInput].map(x=>Promise.resolve().then(x.discard)));throw e}
 finally{releaseOsmSource();}
 const quality=auto?createAdaptiveQuality(deviceQualityPolicy({...signals,software:view.software})):null;
 let lastDrawTime=null;
 const coast=installCoastalRenderContract(view,coastData,terrain);
 // QA-only actual renderer fixture; never merge this hook to production.
 const geoQA=new URLSearchParams(location.search).get('qaGeoMemory')==='1';let geoActive=false;
 if(geoQA){
  let qaPose={...state};
  const gl=()=>view.renderer.getContext(),info=()=>({camera:{matrix:view.camera.matrixWorld.toArray(),projection:view.camera.projectionMatrix.toArray()},pose:[qaPose.x,qaPose.y,qaPose.z,qaPose.heading,qaPose.pitch],detail:view.detail,light:view.settings.light,scenery:{visible:view.coastalScenery.userData.visibleSectors,triangles:view.coastalScenery.userData.candidateTriangles,backing:view.coastalScenery.userData.geoBacking?{...view.coastalScenery.userData.geoBacking}:null},render:{calls:view.renderer.info.render.calls,triangles:view.renderer.info.render.triangles},memory:{...view.renderer.info.memory},terrain:{built:view.terrain.built,morphed:view.terrain.morphed,tiles:view.terrain.map.size,pending:view.terrain.pending.length,job:!!view.terrain.job,morphs:view.terrain.morphs.size},size:[canvas.width,canvas.height]});
  globalThis.__qaGeoMemory={
   fixedPose({east,north,altitude=120,heading=0,pitch=-.12,light='day'}){
    geoActive=true;const {x,z}=toWorld(east,north);view.applySettings({...view.settings,light});
    qaPose={...state,x,z,y:terrain.rawHeight(x,z)+altitude,heading,pitch,roll:0,cam:'chase',zoom:1,phase:'airborne',groundScene:null,photoMode:false};
    return {x,z,y:qaPose.y,east,north,heading,pitch,light};
   },
   warm(n=8){for(let i=0;i<n;i++){view.frame(qaPose,.016,true,false);view.warmTerrainIdle(.05);}return info();},
   timedDraw(){const before=performance.now();view.frame(qaPose,0,true);gl().finish();return {ms:performance.now()-before,backing:view.coastalScenery.userData.geoBacking?{...view.coastalScenery.userData.geoBacking}:null};},
   capture(){view.frame(qaPose,0,true);gl().finish();return {...info(),png:canvas.toDataURL('image/png')};},
   info,
   async terrainDigest(){
    // QA-only exact final-state geometry witness. Active detail tiles and
    // permanent sector draw indices, including values hidden by masking.
    // No geographic packed attributes are accessed or materialized.
    const t=view.terrain,parts=[],layout=[],add=(key,geometry)=>{
     if(!geometry)return;const attrs=['position','normal','uv','color','terrainAuxData'];
     const row={key,draw:[geometry.drawRange.start,geometry.drawRange.count],attrs:[]};
     for(const name of attrs){const a=geometry.attributes[name];if(!a)continue;row.attrs.push([name,a.array.constructor.name,a.itemSize,a.normalized,a.array.byteLength]);parts.push(new Uint8Array(a.array.buffer,a.array.byteOffset,a.array.byteLength));}
     if(geometry.index){const a=geometry.index;row.attrs.push(['index',a.array.constructor.name,1,a.normalized,a.array.byteLength]);parts.push(new Uint8Array(a.array.buffer,a.array.byteOffset,a.array.byteLength));}layout.push(row);
    };
    for(const [key,e] of [...t.map.entries()].sort((a,b)=>a[0].localeCompare(b[0])))if(e.mesh)add('detail:'+key,e.mesh.geometry);
    for(let i=0;i<t.baseSectors.length;i++)add('base:'+i,t.baseSectors[i].mesh.geometry);
    const bytes=await new Blob(parts).arrayBuffer(),sha=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(x=>x.toString(16).padStart(2,'0')).join('');
    return {sha,bytes:bytes.byteLength,layout,atmoTime:view.atmo.u.uTime.value};
   },
   async ctxCycle(){
    const ext=gl().getExtension('WEBGL_lose_context');if(!ext)return {supported:false};
    const wait=name=>new Promise((resolve,reject)=>{const handler=()=>{clearTimeout(timer);resolve();};const timer=setTimeout(()=>{canvas.removeEventListener(name,handler);reject(Error(name+' timeout'));},20000);canvas.addEventListener(name,handler,{once:true});});
    const before=info(),lost=wait('webglcontextlost');ext.loseContext();await lost;await new Promise(resolve=>setTimeout(resolve,1000));const restored=wait('webglcontextrestored');ext.restoreContext();await restored;
    return {supported:true,before,restored:true,lost:gl().isContextLost()};
   }
  };
 }

 view.frame(state,0,true);
 if(!view.renderer.getContext().getParameter(view.renderer.getContext().VERSION).includes('WebGL 2.0'))throw Error('WebGL2 required; do not silently substitute a simpler renderer');
 const lost=e=>{e.preventDefault();if(geoQA)return;onLost(Error('WebGL context was lost. Retry the engine startup.'));};
 canvas.addEventListener('webglcontextlost',lost,{once:true}); 
 const resize=()=>view.resize();window.addEventListener('resize',resize);
 return Object.freeze({
  name:'V19 editable Three.js renderer + V48 authoritative terrain binding',
  prepareAircraft:name=>view.ensureAircraft(name),
  draw:(pose,dt,force=false,metrics)=>{const before=performance.now();if(geoActive)return;coast.updatePhoto?.(pose,view.detail);view.frame({...pose,instrumentReadout:metrics,...(view.settings.weather==='maritime'?{maritimeWeather:terrain.maritimeWeather(pose)}:{})},dt,force);
   if(quality){if(dt<=0||document.hidden){quality.reset();lastDrawTime=null;}else{if(lastDrawTime!==null){const next=quality.observe(before-lastDrawTime,performance.now()-before);if(next)view.setQuality(next);}lastDrawTime=before;}}},
  warmDeparture:options=>warmDepartureTerrain({terrain:view.terrain,step:()=>view.warmTerrainIdle(.016),...options}),
  groundAnimated:!view.software,
  groundAvailable:()=>view.campaignApron.available,
  groundValid:(x,z)=>view.campaignApron.valid(x,z),
  surfaceHeight:(x,z)=>coast.surfaceHeight(x,z),
  coastCode:(x,z)=>coast.sampleCode(x,z),
  prepareSafety:(state,dt,force=false)=>view.terrain.prepareSafety(state,dt,force),
  obstacleTop:(x,z)=>view.coastalRoofHeight?.(x,z)??-Infinity,
  setEnvironment:environment=>view.applySettings({...view.settings,...environment}),
  resize,info:()=>({...view.info(),coastalRender:coast.info(),qualityPolicy:quality?.info()??{tier:view.detail,reason:'explicit quality'}}),
  dispose(){window.removeEventListener('resize',resize);canvas.removeEventListener('webglcontextlost',lost);coast.dispose();view.cloudQuarter.dispose();view.renderer.dispose()}
 });
}
