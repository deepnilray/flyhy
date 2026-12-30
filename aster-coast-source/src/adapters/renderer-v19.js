import {warmDepartureTerrain} from '../core/launch-readiness.js';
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
 const [{installTerrainErrorRows},{WebGLView,prepareOsmSource,releaseOsmSource},{loadFlyhyAssets},{prepareTerrainPhotoMaterials}]=await Promise.all([
  import('../../source-v19/terrain-stream.js'),import('../../source-v19/visual.js'),import('../../source-v19/flyhy-assets.js'),import('../../source-v19/terrain-photo-materials.js')
 ]);
 installTerrainErrorRows(await readRows(baseURL));
 // Actual original, licensed and independently digest-checked assets.
 const signals=readLocalQualitySignals(),auto=settings.quality==='auto',preflightPolicy=deviceQualityPolicy(signals);
 const startingTier=auto?preflightPolicy.initial:settings.quality;
 const [assets,coastData]=await Promise.all([loadFlyhyAssets(state.aircraft),prepareCoastalRenderContract({quality:startingTier,position:state}),prepareTerrainPhotoMaterials()]);
 // Initialize camera, terrain and effects without submitting the not-yet-authoritative hidden frame.
 // The first presentation below occurs only after installing the measured coast/photo shaders.
 // All OSM readers build derived scenery, guards and mapped apron synchronously.
 await prepareOsmSource();
 let view;
 try{view=new WebGLView(canvas,state,{...DEFAULTS,...settings,initialDetail:startingTier},assets,{deferFirstPresentation:true});}finally{releaseOsmSource();}
 const quality=auto?createAdaptiveQuality(deviceQualityPolicy({...signals,software:view.software})):null;
 let lastDrawTime=null;
 const coast=installCoastalRenderContract(view,coastData,terrain);
 // QA branch ONLY: fixed renderer pose for photo-tier isolation. Never merge this hook.
 const photoQA=new URLSearchParams(location.search).get('qaCoarseTerrain')==='1';
 if(photoQA){
  let qaPose={...state};
  globalThis.__qaCoarseTerrain={
   fixedPose({east,north,altitude=700,heading=0,pitch=-.10}){
    const c=Math.cos(.22313345317671715),s=Math.sin(.22313345317671715),e=east-486288.521882,n=north-7569949.741299;
    const x=c*e-s*n,z=-s*e-c*n;
    qaPose={...state,x,z,y:terrain.rawHeight(x,z)+altitude,heading,pitch,roll:0,cam:'chase',zoom:1,phase:'airborne',groundScene:null,photoMode:false};
    return {x,z,y:qaPose.y,east,north,heading,pitch};
   },
   coarseIndexTrial(limit=8){
    // QA-only deterministic update sequence on active detail-covered base
    // entries. Temporarily unmask then restore the same original coverage,
    // submitting each update to the real renderer; no intermediate frame
    // is provided as gameplay evidence. Final scene remains unchanged.
    const t=view.terrain,c=view.camera,rows=[...t.baseTiles.entries()].filter(([k,e])=>e.masked&&e.sector&&t.map.get(k)?.mesh).sort((a,b)=>Math.hypot((a[1].cx+.5)*1450-c.position.x,(a[1].cz+.5)*1450-c.position.z)-Math.hypot((b[1].cx+.5)*1450-c.position.x,(b[1].cz+.5)*1450-c.position.z)||a[0].localeCompare(b[0])).slice(0,limit);
    const gl=view.renderer.getContext();for(const[k]of rows){t.maskBase(k,false);t.flushCoverage();view.renderer.render(view.scene,c);gl.finish();t.maskBase(k,true);t.flushCoverage();view.renderer.render(view.scene,c);gl.finish();}
    return {keys:rows.map(([k])=>k),submissions:rows.length*2};
   },
   setRenderTier(tier){view.applySettings({...view.settings,quality:tier});},
   setPhotoTier(tier){coast.updatePhoto(qaPose,tier);},
   coarseInfo(){const names=['position','normal','uv','color','terrainAuxData'],bufs=new Set();let attrs=0;for(const s of view.terrain.baseSectors){for(const m of [s.mesh,...s.entries.map(e=>e.mesh)])for(const n of names){bufs.add(m.geometry.attributes[n].array.buffer);attrs++;}}return {attributes:attrs,backingBytes:[...bufs].reduce((n,b)=>n+b.byteLength,0),landTiles:view.terrain.coverageStats.landTiles,sectors:view.terrain.baseSectors.length,indexRanges:view.terrain.coarseIndexRanges,indexStats:view.terrain.coarseIndexRanges?{...view.terrain.coarseIndexStats}:null,coverage:view.terrain.coverageInfo(view.camera)};},
   timedDraw(){const before=performance.now();view.frame(qaPose,0,true);view.renderer.getContext().finish();return performance.now()-before;},
   draw(){const before=performance.now();view.frame(qaPose,0,true);return {ms:performance.now()-before,frame:canvas.toDataURL('image/png')};},
   warm(count=8){for(let i=0;i<count;i++){view.frame(qaPose,.016,true,false);view.warmTerrainIdle(.05);}return {pending:view.terrain.pending.length,job:!!view.terrain.job,morphs:view.terrain.morphs.size};},
   info(){return {photo:coast.info(),renderTier:view.detail,view:view.info().cameraView,camera:{matrix:view.camera.matrixWorld.toArray(),projection:view.camera.projectionMatrix.toArray()},memory:{textures:view.renderer.info.memory.textures,geometries:view.renderer.info.memory.geometries,heap:performance.memory?.usedJSHeapSize??null},render:{calls:view.renderer.info.render.calls,triangles:view.renderer.info.render.triangles},terrain:{built:view.terrain.built,morphed:view.terrain.morphed,tiles:view.terrain.map.size,pending:view.terrain.pending.length,morphs:view.terrain.morphs.size}};}
  };
 }
 view.frame(state,0,true);
 if(!view.renderer.getContext().getParameter(view.renderer.getContext().VERSION).includes('WebGL 2.0'))throw Error('WebGL2 required; do not silently substitute a simpler renderer');
 const lost=e=>{e.preventDefault();onLost(Error('WebGL context was lost. Retry the engine startup.'));};
 canvas.addEventListener('webglcontextlost',lost,{once:true}); 
 const resize=()=>view.resize();window.addEventListener('resize',resize);
 return Object.freeze({
  name:'V19 editable Three.js renderer + V48 authoritative terrain binding',
  prepareAircraft:name=>view.ensureAircraft(name),
  draw:(pose,dt,force=false,metrics)=>{const before=performance.now();if(!photoQA)coast.updatePhoto?.(pose,view.detail);view.frame({...pose,instrumentReadout:metrics,...(view.settings.weather==='maritime'?{maritimeWeather:terrain.maritimeWeather(pose)}:{})},dt,force);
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
