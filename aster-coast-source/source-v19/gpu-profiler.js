// Opt-in developer diagnostic. Poll delayed timer query results; never force GPU sync.
export function installGPUProfiler(renderer,{scene,enabled=false,getLabel}={}){
 const gl=renderer.getContext(),ext=enabled?gl.getExtension('EXT_disjoint_timer_query_webgl2'):null;
 const pending=[],samples=new Float32Array(60);let n=0,index=0,frames=0,busy=false,failed=false,cpu=0,label=null;
 const base=renderer.render;
 function clear(){while(pending.length)gl.deleteQuery(pending.shift());n=index=0}
 function poll(){
  if(!ext||!pending.length)return;
  if(gl.getParameter(ext.GPU_DISJOINT_EXT)){clear();return;}
  while(pending.length&&gl.getQueryParameter(pending[0],gl.QUERY_RESULT_AVAILABLE)){
   const q=pending.shift(),ns=gl.getQueryParameter(q,gl.QUERY_RESULT);gl.deleteQuery(q);
   if(Number.isFinite(ns)&&ns>=0&&ns<1e10){samples[index]=ns/1e6;index=(index+1)%samples.length;n=Math.min(n+1,samples.length);}
  }
 }
 if(enabled)renderer.render=function(s,c){
  if(busy||failed||(scene&&scene!==s)||renderer.getRenderTarget())return base.call(renderer,s,c);
  busy=true;let q=null,began=false;
  try{
   if(ext&&!gl.isContextLost()){
    const current=getLabel?.()??'unlabeled';if(current!==label){clear();frames=0;label=current;}
    poll();if(++frames%15===0&&pending.length<4&&!gl.getQuery(ext.TIME_ELAPSED_EXT,gl.CURRENT_QUERY)){
     q=gl.createQuery();if(q){gl.beginQuery(ext.TIME_ELAPSED_EXT,q);began=true;}
    }
   }
  }catch(_){failed=true;if(q&&!began)gl.deleteQuery(q);q=null;}
  const start=performance.now();try{return base.call(renderer,s,c)}finally{
   cpu=performance.now()-start;busy=false;
   if(began&&q){try{gl.endQuery(ext.TIME_ELAPSED_EXT);pending.push(q);}catch(_){failed=true;gl.deleteQuery(q);}}
  }
 };
 renderer.domElement.addEventListener('webglcontextlost',()=>{pending.length=0;n=index=0;failed=true});
 return {info(){
  const vals=Array.from(samples.subarray(0,n)).sort((a,b)=>a-b),p=q=>n?Math.round(vals[Math.ceil(q*n)-1]*100)/100:null;
  const i=renderer.info;
  return {enabled,supported:!!ext,label,failed,samples:n,gpuMedianMs:p(.5),gpuP95Ms:p(.95),cpuSubmitMs:Math.round(cpu*100)/100,
   memory:{geometries:i.memory.geometries,textures:i.memory.textures,programs:i.programs?.length??null},pending:pending.length};
 }};
}
