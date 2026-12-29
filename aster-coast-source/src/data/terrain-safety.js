// Collision-critical measured terrain around the current path. Source-native
// port of the validated V47 bounded 240m cells / 5m samples / 30m blend.
const CELL=240,HALO=30,N=60,STEP=(CELL+HALO*2)/N;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const patchKey=(x,z)=>Math.floor(x/CELL)+','+Math.floor(z/CELL);
export function triangleHeight(h,n,ox,oz,step,x,z){
 const u=clamp((x-ox)/step,0,n),v=clamp((z-oz)/step,0,n),i=Math.min(n-1,Math.floor(u)),j=Math.min(n-1,Math.floor(v)),s=u-i,t=v-j,a=j*(n+1)+i,b=a+n+1;
 return s+t<=1?h[a]*(1-s-t)+h[a+1]*s+h[b]*t:h[b+1]*(s+t-1)+h[a+1]*(1-t)+h[b]*(1-s);
}
export function* buildSafetyPatch(T,terrain,key,sample,color,aux){
 const [cx,cz]=key.split(',').map(Number),ox=cx*CELL-HALO,oz=cz*CELL-HALO,w=N+1,count=w*w;
 const heights=new Float32Array(count),positions=new Float32Array(count*3),normals=new Float32Array(count*3),colors=new Float32Array(count*3),uv=new Float32Array(count*2),attrs=new Float32Array(count*3);
 for(let j=0;j<=N;j++){
  for(let i=0;i<=N;i++){const x=ox+i*STEP,z=oz+j*STEP,edge=Math.min(i,j,N-i,N-j)*STEP,t=clamp(edge/HALO,0,1),blend=t*t*(3-2*t),truth=sample(x,z),base=terrain.renderedBaseHeight(x,z);
   heights[j*w+i]=Number.isFinite(base)?base+(truth-base)*blend:truth;
  }
  yield;
 }
 const stride=4,cn=N/stride,cw=cn+1,cc=new Float32Array(cw*cw*3),ca=new Float32Array(cc.length);
 for(let j=0;j<=cn;j++){
  for(let i=0;i<=cn;i++){
   const x=i*stride,z=j*stride,index=z*w+x,west=Math.max(0,x-1),east=Math.min(N,x+1),north=Math.max(0,z-1),south=Math.min(N,z+1);
   const slope=Math.hypot((heights[z*w+east]-heights[z*w+west])/Math.max(STEP,(east-west)*STEP),(heights[south*w+x]-heights[north*w+x])/Math.max(STEP,(south-north)*STEP));
   const px=ox+x*STEP,pz=oz+z*STEP,y=heights[index],out=(j*cw+i)*3;
   cc.set(color(px,pz,y,Math.min(1,slope)),out);ca.set(aux(px,pz,y,slope),out);
  }yield;
 }
 function interp(array,i,j,dst,dstIndex){
  const u=i/stride,v=j/stride,x=Math.min(cn-1,Math.floor(u)),z=Math.min(cn-1,Math.floor(v)),s=u-x,t=v-z,a=(z*cw+x)*3,b=a+cw*3;
  for(let c=0;c<3;c++)dst[dstIndex*3+c]=(array[a+c]*(1-s)+array[a+3+c]*s)*(1-t)+(array[b+c]*(1-s)+array[b+3+c]*s)*t;
 }
 for(let j=0;j<=N;j++){
  for(let i=0;i<=N;i++){
   const k=j*w+i,x=ox+i*STEP,z=oz+j*STEP,y=heights[k];
   const west=Math.max(0,i-1),east=Math.min(N,i+1),north=Math.max(0,j-1),south=Math.min(N,j+1),dx=(heights[j*w+east]-heights[j*w+west])/Math.max(STEP,(east-west)*STEP),dz=(heights[south*w+i]-heights[north*w+i])/Math.max(STEP,(south-north)*STEP),length=Math.hypot(dx,1,dz);
   positions.set([x,y+.012,z],k*3);normals.set([-dx/length,1/length,-dz/length],k*3);interp(cc,i,j,colors,k);interp(ca,i,j,attrs,k);uv.set([x/48,z/48],k*2);
  }yield;
 }
 const indices=new Uint16Array(N*N*6);let offset=0;
 for(let j=0;j<N;j++)for(let i=0;i<N;i++){const p=j*w+i,q=p+w;indices.set([p,q,p+1,p+1,q,q+1],offset);offset+=6}
 const g=new T.BufferGeometry;
 for(const [name,data,size] of [['position',positions,3],['normal',normals,3],['color',colors,3],['uv',uv,2],['terrainAuxData',attrs,3]])g.setAttribute(name,new T.BufferAttribute(data,size));
 g.setIndex(new T.BufferAttribute(indices,1));g.computeBoundingSphere();
 const mesh=new T.Mesh(g,terrain.mat);mesh.name='Collision-critical measured terrain '+key;mesh.frustumCulled=true;mesh.receiveShadow=true;terrain.scene.add(mesh);
 return {key,mesh,ox,oz,step:STEP,n:N,h:heights,stamp:0,
  at(x,z){return x<ox||z<oz||x>ox+N*STEP||z>oz+N*STEP?-Infinity:triangleHeight(heights,N,ox,oz,STEP,x,z)+.012}
 };
}
export function createTerrainSafety(T,terrain,sample,color,aux){
 const patches=new Map(),stamps=new Map();let work=null,queue=[],frame=0,revision=0,last=null,lastTime=-Infinity;
 const stats={built:0,evicted:0,probes:0,maxGap:0,visibleGap:0,ms:0,active:0,revision:0};
 function patchHeight(x,z){
  let best=-Infinity,cx=Math.floor(x/CELL),cz=Math.floor(z/CELL);
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){const p=patches.get((cx+i)+','+(cz+j));if(p)best=Math.max(best,p.at(x,z))}
  return best;
 }
 function stampPatch(p){for(let i=Math.floor(p.ox/1450);i<=Math.floor((p.ox+p.n*p.step)/1450);i++)for(let j=Math.floor(p.oz/1450);j<=Math.floor((p.oz+p.n*p.step)/1450);j++){const key=i+','+j;stamps.set(key,(stamps.get(key)||0)+1)}}
 function commit(p){p.stamp=frame;patches.set(p.key,p);stats.built++;revision++;stampPatch(p);return p}
 function finish(gen){let r=gen.next();while(!r.done)r=gen.next();return r.value}
 function getOrBuild(key){const prior=patches.get(key);if(prior){prior.stamp=frame;return prior}if(work?.key===key){const gen=work.gen;work=null;return commit(finish(gen))}return commit(finish(buildSafetyPatch(T,terrain,key,sample,color,aux)))}
 function pump(budget=2.6){
  const start=performance.now();
  do{if(!work){const task=queue.shift();if(!task)break;if(patches.has(task.key))continue;work={...task,gen:buildSafetyPatch(T,terrain,task.key,sample,color,aux)}}
   const result=work.gen.next();if(result.done){commit(result.value);work=null}
  }while(performance.now()-start<budget)
 }
 function evict(key,p){terrain.scene.remove(p.mesh);p.mesh.geometry.dispose();patches.delete(key);stats.evicted++;revision++;stampPatch(p)}
 function update(state,dt=.016,force=false){
  if(!state||![state.x,state.y,state.z].every(Number.isFinite))return;
  const now=performance.now();pump();
  if(!force&&last&&now-lastTime<95&&Math.hypot(state.x-last.x,state.z-last.z)<20&&Math.abs(state.y-last.y)<15&&Math.abs(Math.sin(((state.heading||0)-last.heading)/2))<.05)return;
  last={x:state.x,y:state.y,z:state.z,heading:state.heading||0};lastTime=now;frame++;
  const sx=Math.sin(last.heading),sz=-Math.cos(last.heading),speed=Math.max(0,Number(state.groundSpeed||state.speed)||0);
  const vx=Number.isFinite(state.vx)&&Math.abs(state.vx)+Math.abs(state.vz)>2?state.vx:speed*sx,vz=Number.isFinite(state.vz)&&Math.abs(state.vx)+Math.abs(state.vz)>2?state.vz:speed*sz;
  const vy=Number(state.vy??state.vertical)||0,horizon=Math.min(2600,Math.max(190,Math.hypot(vx,vz)*6)),count=Math.ceil(horizon/30),norm=Math.hypot(vx,vz)||1,fx=norm>1?vx/norm:sx,fz=norm>1?vz/norm:sz,candidates=new Map();
  let probes=0,maxGap=0,visibleGap=0;
  for(let i=0;i<=count;i++)for(let lane of [-22,0,22]){
   const distance=i*horizon/count,x=state.x+fx*distance-fz*lane,z=state.z+fz*distance+fx*lane,futureAltitude=state.y+vy*Math.min(distance/Math.max(1,norm),6),truth=sample(x,z),base=terrain.renderedBaseHeight(x,z);probes++;
   if(truth<.06||truth<futureAltitude-260)continue;
   const gap=Number.isFinite(base)?truth-base:Infinity;
   maxGap=Math.max(maxGap,Number.isFinite(gap)?gap:999);if(gap<=3.5)continue;
   const key=patchKey(x,z),prior=patches.get(key);if(prior){prior.stamp=frame;continue}
   const score=(distance<80?1e6:0)+Math.min(160,gap)*5-distance*.25;
   if(!candidates.has(key)||score>candidates.get(key).score)candidates.set(key,{key,score,x,z,ground:truth,d:distance});
  }
  const ordered=[...candidates.values()].sort((a,b)=>b.score-a.score),urgent=ordered.filter(p=>p.d<Math.max(100,norm*.32));
  if(force)for(const p of ordered.slice(0,2))getOrBuild(p.key);else if(urgent.length)getOrBuild(urgent[0].key);
  queue=ordered.filter(p=>!patches.has(p.key)&&p.key!==work?.key);if(work&&!candidates.has(work.key)&&work.d>150)work=null;pump();
  for(const p of ordered.slice(0,2)){const visible=Math.max(terrain.renderedBaseHeight(p.x,p.z),patchHeight(p.x,p.z));if(Number.isFinite(visible))visibleGap=Math.max(visibleGap,p.ground-visible)}
  for(const [key,p] of patches)if(Math.hypot(state.x-(p.ox+CELL/2+HALO),state.z-(p.oz+CELL/2+HALO))>3000||patches.size>12&&frame-p.stamp>2)evict(key,p);
  while(patches.size>12){const [key,p]=[...patches].sort((a,b)=>a[1].stamp-b[1].stamp)[0];evict(key,p)}
  Object.assign(stats,{probes,maxGap,visibleGap,ms:Math.round((performance.now()-now)*100)/100,active:patches.size,revision});
 }
 return {patches,update,sample:patchHeight,stats,stamp:(x,z)=>stamps.get(Math.floor(x/1450)+','+Math.floor(z/1450))||0}
}
