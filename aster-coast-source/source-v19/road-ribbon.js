export function roadRibbonFrames(points,width,previous=null,next=null){
 const half=width*.5,unit=(a,b)=>{const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);return len>=.25?{x:dx/len,z:dz/len,len}:null;};
 const normal=d=>d?[-d.z*half,d.x*half]:[0,0],frames=points.map((p,i)=>{
  const prev=i?unit(points[i-1],p):(previous?unit(previous,p):null),nextDir=i+1<points.length?unit(p,points[i+1]):(next?unit(p,next):null);
  if(!prev||!nextDir){const n=normal(prev||nextDir);return {incoming:n,outgoing:n,prev,next:nextDir,bevel:false};}
  const dot=prev.x*nextDir.x+prev.z*nextDir.z,turn=prev.x*nextDir.z-prev.z*nextDir.x,x=-prev.z-nextDir.z,z=prev.x+nextDir.x,len=Math.hypot(x,z);
  if(dot<-.5||len<1e-8)return {incoming:normal(prev),outgoing:normal(nextDir),prev,next:nextDir,bevel:true,turn};
  const mx=x/len,mz=z/len,den=mx*(-nextDir.z)+mz*nextDir.x,a=Math.abs(mx*prev.x+mz*prev.z),b=Math.abs(mx*nextDir.x+mz*nextDir.z);
  let scale=Math.min(half/Math.max(.18,den),half*2);if(a>1e-8)scale=Math.min(scale,prev.len*.40/a);if(b>1e-8)scale=Math.min(scale,nextDir.len*.40/b);
  const cross=[mx*scale,mz*scale];return {incoming:cross,outgoing:cross,prev,next:nextDir,bevel:false,turn};
 });
 const bevel=i=>{const f=frames[i];if(!f.prev||!f.next||f.bevel)return false;f.incoming=normal(f.prev);f.outgoing=normal(f.next);f.bevel=true;return true;};
 const cross=(A,B,C)=>(B[0]-A[0])*(C[1]-A[1])-(B[1]-A[1])*(C[0]-A[0]);
 function valid(i){const p=points[i],q=points[i+1],u=frames[i].outgoing,v=frames[i+1].incoming;if(!unit(p,q))return true;const a=[p[0]-u[0],p[1]-u[1]],b=[q[0]-v[0],q[1]-v[1]],c=[q[0]+v[0],q[1]+v[1]],d=[p[0]+u[0],p[1]+u[1]];return cross(a,b,c)>1e-8&&cross(a,c,d)>1e-8;}
 // A sharp or very short segment can invalidate neighbouring miters. Fall
 // back locally to bevels, propagating only until all triangles are valid.
 const queue=[];for(let i=0;i<points.length-1;i++)if(!valid(i))queue.push(i);
 for(let j=0;j<queue.length;j++){const i=queue[j];if(valid(i))continue;let x=bevel(i),y=bevel(i+1);if(x&&i>0)queue.push(i-1);if(y&&i+1<points.length-1)queue.push(i+1);}
 return frames;
}

const roadCross=(A,B,C)=>(B[0]-A[0])*(C[1]-A[1])-(B[1]-A[1])*(C[0]-A[0]);
const roadNormal=(d,half)=>d?[-d.z*half,d.x*half]:[0,0];
function clipRoadEdge(center,edge,height,land){const dx=edge[0]-center[0],dz=edge[1]-center[1],len=Math.hypot(dx,dz),steps=Math.max(1,Math.ceil(len/.4)),at=t=>[center[0]+dx*t,center[1]+dz*t],safe=p=>land(...p)&&height(...p)>=-.15;let lo=0,hi=1;for(let j=1;j<=steps;j++){const t=j/steps;if(!safe(at(t))){hi=t;break;}lo=t;}if(lo===1)return edge;for(let j=0;j<10;j++){const m=(lo+hi)*.5;if(safe(at(m)))lo=m;else hi=m;}return lo*len>=.15?at(lo):null;}
function roadQuadReason(pts,hy,l,inAirfield){if(pts.some(p=>inAirfield(...p,-1)))return 'airfield';if(Math.min(...hy)<-.15)return 'water';if(Math.max(...hy)-Math.min(...hy)>Math.max(8,l*.75))return 'steep';return '';}
export function roadRibbonQuad(a,b,width,t,u,edges,height,land,inAirfield){const dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz),nx=-dz/l,nz=dx/l,center=v=>v===0?a:v===1?b:[a[0]+dx*v,a[1]+dz*v],base=(v,s)=>[a[0]+dx*v+nx*width*s,a[1]+dz*v+nz*width*s];const baseline=[base(t,-.5),base(u,-.5),base(u,.5),base(t,.5)];if(baseline.some(p=>inAirfield(...p,-1)))return{pts:baseline,hy:[],reason:'airfield',clipped:0};
 const p=(v,s)=>{if(!edges)return base(v,s);const c=center(v),q=v===0?edges[0]:v===1?edges[1]:[edges[0][0]+(edges[1][0]-edges[0][0])*v,edges[0][1]+(edges[1][1]-edges[0][1])*v];return[c[0]+2*s*q[0],c[1]+2*s*q[1]];};let pts=[p(t,-.5),p(u,-.5),p(u,.5),p(t,.5)],hy=pts.map(p=>height(...p)),reason=roadQuadReason(pts,hy,l,inAirfield),clipped=0;
 if(edges&&reason==='water'&&land){const centers=[0,.25,.5,.75,1].map(v=>center(t+(u-t)*v));if(centers.every(p=>land(...p)&&height(...p)>=-.15)){const nc=pts.map((p,i)=>hy[i]<-.15?clipRoadEdge(i===0||i===3?centers[0]:centers[4],p,height,land):p);if(nc.every(Boolean)&&roadCross(nc[0],nc[1],nc[2])>1e-7&&roadCross(nc[0],nc[2],nc[3])>1e-7){clipped=hy.filter(v=>v<-.15).length;pts=nc;hy=pts.map(p=>height(...p));reason=roadQuadReason(pts,hy,l,inAirfield);}}}
 return{pts,hy,reason,clipped};}
export function safeRoadRibbonFrames(points,width,height,land,inAirfield,includeFar=true){const frames=roadRibbonFrames(points,width),half=width*.5,bevel=i=>{const f=frames[i];if(!f.prev||!f.next||f.bevel)return false;f.incoming=roadNormal(f.prev,half);f.outgoing=roadNormal(f.next,half);f.bevel=true;return true;};let changes=0;
 // The geometric miter is constrained a second time by the actual terrain
 // and original runway guards. Only a newly invalid formerly valid quad can
 // trigger local bevel fallback. All failure checks are bounded to old roads.
 for(let pass=0;pass<5;pass++){let any=false;for(let i=0;i<points.length-1;i++){const a=points[i],b=points[i+1],l=Math.hypot(b[0]-a[0],b[1]-a[1]);if(l<.25)continue;const e=[frames[i].outgoing,frames[i+1].incoming];let bad=false;for(const step of includeFar?[14,32]:[14]){const n=Math.ceil(l/step);for(let j=0;j<n;j++){const t=j/n,u=(j+1)/n,c=roadRibbonQuad(a,b,width,t,u,e,height,land,inAirfield);if(c.reason&&!roadRibbonQuad(a,b,width,t,u,null,height,null,inAirfield).reason){bad=true;break;}}if(bad)break;}if(bad){const x=bevel(i),y=bevel(i+1);if(x||y){changes+=Number(x)+Number(y);any=true;}}}if(!any)break;}
 return{frames,terrainBevels:changes};}
