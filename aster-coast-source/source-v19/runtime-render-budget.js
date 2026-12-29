// Bounded runtime optimizations independent of scene effects or simulation state.
export const snorm16=x=>Math.round(Math.max(-1,Math.min(1,x))*32767);
export const unorm8=x=>Math.round(Math.max(0,Math.min(1,x))*255);
export function packTerrainAttributes(T,normals,colors){
 const n=Int16Array.from(normals,snorm16),c=Uint8Array.from(colors,unorm8);
 return{normal:new T.BufferAttribute(n,3,true),color:new T.BufferAttribute(c,3,true)};
}
// Independent, sampled geometric error in display pixels. The distance is
// conservative to a tile's height AABB, not its center, so a nearby cliff is
// not simplified just because its center lies farther away.
export function terrainPixelScale(fov,zoom,height){return Math.max(120,height||720)*Math.max(.5,zoom||1)/(2*Math.tan(Math.max(10,Math.min(150,fov||54))*Math.PI/360));}
export function terrainAABBDistance(x,y,z,cx,cz,minY,maxY,chunk=1450){
 const dx=Math.max(cx*chunk-x,0,x-(cx+1)*chunk),dz=Math.max(cz*chunk-z,0,z-(cz+1)*chunk),dy=Math.max(minY-y,0,y-maxY);
 return Math.max(40,Math.hypot(dx,dy,dz));
}
export const terrainTriangleCount=n=>2*n*n+8*n;
export function chooseTerrainLOD({errors,pixelsPerMeter,target,base=8,max=64,previous=0,hysteresis=true}){
 const levels=[8,16,32,64,128].filter(n=>n>=base&&n<=max);if(!levels.length)return base;
 const error=n=>(errors[n]??0)*pixelsPerMeter;
 let chosen=levels.find(n=>error(n)<=target)??levels.at(-1);
 if(hysteresis&&previous>=base&&previous<=max&&levels.includes(previous)){
  if(chosen>previous&&error(previous)<target*1.18)chosen=previous;
  else if(chosen<previous&&error(chosen)>target*.72)chosen=previous;
 }
 return chosen;
}
// Reprioritize generation by padded horizontal visibility and a short turn
// prediction; permanent coarse terrain remains resident even outside this queue.
export function createTerrainStreamScheduler(T,chunk=1450){
 const direction=new T.Vector3(),oldDir=new T.Vector3(),cameraDir=new T.Vector3();let elapsed=1,ema=16.7,sorted=0,steps=0,previousQuality='',budgetMs=2,heading=NaN;
 const stats={sorts:0,steps:0,budgetMs:2,frameIntervalMs:16.7,workMs:0,paddedFovDeg:0};
 function step(terrain,camera,quality,dt=0){
  const ms=dt>0?Math.min(100,dt*1000):16.7;if(dt>0){ema+=.10*(ms-ema);elapsed+=dt;}
  camera.getWorldDirection(cameraDir);const h=Math.hypot(cameraDir.x,cameraDir.z);
  direction.set(h>.02?cameraDir.x/h:oldDir.x,0,h>.02?cameraDir.z/h:oldDir.z);
  const angle=Math.atan2(direction.x,direction.z),turn=Number.isFinite(heading)?Math.atan2(Math.sin(angle-heading),Math.cos(angle-heading)):0;
  const actualHFov=2*Math.atan(Math.tan((camera.fov||54)*Math.PI/360)*(camera.aspect||1)/Math.max(.8,camera.zoom||1));
  const padding=Math.min(Math.PI*.9,actualHFov*.5+Math.PI*.30);const visible=Math.cos(actualHFov*.5+.1),padded=Math.cos(padding),shift=Math.max(-.5,Math.min(.5,turn*1.5)),fx=Math.sin(angle+shift),fz=Math.cos(angle+shift);
  if(elapsed>.22||quality!==previousQuality||Math.abs(turn)>.19||!(dt>0)){
   const viewElapsed=elapsed;elapsed=0;previousQuality=quality;heading=angle;oldDir.copy(direction);const cx=terrain.cx,cz=terrain.cz,x=camera.position.x,z=camera.position.z;
   terrain.selectViewLOD?.(camera,quality,{elapsed:Math.max(0,Math.min(1,viewElapsed)),pixelHeight:camera.userData?.terrainViewportHeight??globalThis.innerHeight??720,visible,padded,fx,fz,dx:direction.x,dz:direction.z});
   const rank=([key,o])=>{
    const dx=o.cx-cx,dz=o.cz-cz,d=Math.hypot(dx,dz);if(Math.max(Math.abs(dx),Math.abs(dz))<=1)return d-100;
    if(quality==='low'&&(terrain.map?.get(key)?.n||0)>32&&o.n<=32)return d-55;
    const vx=(o.cx+.5)*chunk-x,vz=(o.cz+.5)*chunk-z,l=Math.hypot(vx,vz),front=l>0?(vx*direction.x+vz*direction.z)/l:1,lead=l>0?(vx*fx+vz*fz)/l:1;
    // A full near ring takes precedence; beyond it, current and anticipated
    // visible tiles win. Behind-camera refinement never outruns visible work.
    const inView=front>=visible,prewarm=front>=padded||lead>=padded;
    const benefit=terrain.projectedPriority?.(o)||0;
    return d+(inView?-5.25:prewarm?-2.35:3.4)-.4*lead-Math.min(3.0,benefit)+(terrain.visibilityPenalty?.(o.cx,o.cz,camera,l)||0);
   };
   if(terrain.prioritize)terrain.prioritize(rank);else terrain.pending.sort((a,b)=>rank(a)-rank(b));sorted++;
  }
  budgetMs=ema>40?.65:ema>30?1.05:ema>20?1.55:quality==='high'?2.5:2.0;
  if(terrain.ultra&&ema<26)budgetMs=3.4;
  const start=performance.now();terrain.advanceMorphs?.(dt);terrain.step(budgetMs,false,ema>30?1:ema>20?2:terrain.ultra?4:3);const spent=performance.now()-start;
  steps++;Object.assign(stats,{sorts:sorted,steps,budgetMs,frameIntervalMs:Math.round(ema*10)/10,workMs:Math.round(spent*100)/100,paddedFovDeg:Math.round(padding*360/Math.PI)});
 }
 return{step,stats};
}
// Precompile a very small set of non-current aircraft material variants, one distinct leaf
// mesh per idle callback. Never compile whole world or start new shader work during flight.
export function prepareIdleShaders(renderer,camera,scene,roots,{isIdle=()=>true,maxMeshes=12,software=false}={}){
 const status={supported:false,scheduled:0,completed:0,skipped:0,failed:0,cancelled:false};
 if(software||!renderer?.compileAsync||!renderer.getContext().getExtension('KHR_parallel_shader_compile'))return{status,cancel(){}};
 status.supported=true;const seen=new Set(),queue=[];
 for(const root of roots||[])root?.traverse?.(o=>{
  if(!o.isMesh||o.children.length||!o.material||Array.isArray(o.material))return;
  const geom=o.geometry,variant=[o.material.uuid,!!o.isInstancedMesh,!!o.isSkinnedMesh,!!geom?.attributes?.tangent,!!geom?.attributes?.color,!!geom?.morphAttributes?.position?.length].join('|');
  if(seen.has(variant))return;seen.add(variant);queue.push(o);
 });
 queue.splice(Math.max(0,maxMeshes));
 let handle=null,busy=false;
 const ric=globalThis.requestIdleCallback,cic=globalThis.cancelIdleCallback;
 function cancel(){status.cancelled=true;if(handle!==null){ric&&cic?cic(handle):clearTimeout(handle);handle=null;}}
 function schedule(){if(status.cancelled||busy||!queue.length)return;if(!isIdle()||globalThis.document?.hidden){status.skipped+=queue.length;queue.length=0;return;}
  handle=ric?ric(run,{timeout:1200}):setTimeout(()=>run({timeRemaining:()=>10}),160);
 }
 async function run(deadline){handle=null;if(status.cancelled||!isIdle()||globalThis.document?.hidden){status.skipped+=queue.length;queue.length=0;return;}
  if(deadline.timeRemaining()<5){schedule();return;}let o=queue.shift();if(!o)return;busy=true;status.scheduled++;
  try{await renderer.compileAsync(o,camera,scene);if(!status.cancelled)status.completed++;}catch(_){status.failed++;}
  finally{busy=false;schedule();}
 }
 renderer.domElement?.addEventListener?.('webglcontextlost',cancel,{once:true});schedule();return{status,cancel};
}
