// Optional decorative flag in the mapped briefing apron, not a claim of a
// surveyed physical flagpole. Solver: true Verlet cloth particles, structural,
// shear and bend constraints, pinned pole edge, coherent simulated wind.
import * as T from './vendor/three.module.min.js';
export function makeApronCloth(apron,{x=-108,z=-276}={}){
 const root=new T.Group(),height=apron?.at?.(x,z),n=19,m=13,W=1.95,H=1.28,poleHeight=3.65;
 root.name='Optional briefing flag and cloth simulation';root.visible=false;
 if(!Number.isFinite(height))return{root,update(){},info:()=>({active:false,reason:'mapped apron unavailable'})};
 root.position.set(x,height,z);
 const mast=new T.Mesh(new T.CylinderGeometry(.026,.034,poleHeight,12),new T.MeshStandardMaterial({color:0xc9cdd1,metalness:.85,roughness:.27}));mast.position.y=poleHeight/2;root.add(mast);
 const pos=new Float32Array(n*m*3),prev=new Float32Array(pos.length),uv=new Float32Array(n*m*2),idx=[],edges=[];
 const id=(i,j)=>j*n+i,link=(a,b,L)=>edges.push([a,b,L]);
 for(let j=0;j<m;j++)for(let i=0;i<n;i++){
  let k=id(i,j),a=k*3;pos[a]=i*W/(n-1)+.045;pos[a+1]=poleHeight-H*j/(m-1)-.13;pos[a+2]=Math.sin(i*.55)*.035;uv[k*2]=i/(n-1);uv[k*2+1]=1-j/(m-1);
  if(i<n-1)link(k,k+1,W/(n-1));if(j<m-1)link(k,k+n,H/(m-1));
  if(i<n-1&&j<m-1){let d=Math.hypot(W/(n-1),H/(m-1));link(k,k+n+1,d);link(k+1,k+n,d);idx.push(k,k+n,k+1,k+1,k+n,k+n+1)}
  if(i<n-2)link(k,k+2,2*W/(n-1));if(j<m-2)link(k,k+2*n,2*H/(m-1));
 }
 prev.set(pos);
 const meshGeo=new T.BufferGeometry();meshGeo.setAttribute('position',new T.BufferAttribute(pos,3).setUsage(T.DynamicDrawUsage));meshGeo.setAttribute('uv',new T.BufferAttribute(uv,2));meshGeo.setIndex(idx);meshGeo.computeVertexNormals();
 const tw=88,th=64,texels=new Uint8Array(tw*th*4);for(let j=0;j<th;j++)for(let i=0;i<tw;i++){let a=(j*tw+i)*4,xx=i/tw,yy=j/th,col=Math.abs(xx-.365)<.052||Math.abs(yy-.5)<.074?[247,246,241]:[185,20,43];if(Math.abs(xx-.365)<.027||Math.abs(yy-.5)<.037)col=[14,45,95];texels.set([...col,255],a);}
 const tex=new T.DataTexture(texels,tw,th,T.RGBAFormat);tex.colorSpace=T.SRGBColorSpace;tex.minFilter=T.LinearFilter;tex.magFilter=T.LinearFilter;tex.needsUpdate=true;
 const mesh=new T.Mesh(meshGeo,new T.MeshStandardMaterial({map:tex,roughness:.83,side:T.DoubleSide,metalness:0}));mesh.frustumCulled=false;root.add(mesh);
 let active=false,steps=0,clock=0,dtAcc=0;const rest=pos.slice(),step=1/90;
 function simulate(){
  clock+=step;dtAcc=Math.max(0,dtAcc-step);
  for(let j=0;j<m;j++)for(let i=1;i<n;i++){const k=id(i,j)*3,x=pos[k],y=pos[k+1],z=pos[k+2],t=i/(n-1);pos[k]+=((x-prev[k])*.985)+(2.8+1.8*Math.sin(clock*1.1))*step*step;pos[k+1]+=((y-prev[k+1])*.985)-3.4*step*step;pos[k+2]+=((z-prev[k+2])*.975)+(4.9*Math.sin(clock*4.5-i*.46+j*.21)+2.1*Math.sin(clock*2.3+i*.19))*step*step*t;prev[k]=x;prev[k+1]=y;prev[k+2]=z;}
  for(let it=0;it<4;it++){
   for(const[a,b,L]of edges){const p=a*3,q=b*3,dx=pos[q]-pos[p],dy=pos[q+1]-pos[p+1],dz=pos[q+2]-pos[p+2],len=Math.hypot(dx,dy,dz)||1,k=(len-L)/len,ap=a%n===0?0:1,bp=b%n===0?0:1,den=ap+bp;if(!den)continue;for(let c=0;c<3;c++){const d=[dx,dy,dz][c]*k;pos[p+c]+=d*ap/den;pos[q+c]-=d*bp/den;}}
   for(let j=0;j<m;j++){let k=id(0,j)*3;pos[k]=rest[k];pos[k+1]=rest[k+1];pos[k+2]=rest[k+2];}
  }
  steps++;
 }
 function update(camera,dt,enabled){
  active=!!enabled&&camera.position.distanceTo(root.position)<140;root.visible=active;if(!active)return;
  dtAcc+=Math.min(.07,Math.max(0,dt||.016));for(let i=0;i<7&&dtAcc>=step;i++)simulate();
  meshGeo.attributes.position.needsUpdate=true;meshGeo.computeVertexNormals();
 }
 return{root,update,info:()=>({active,vertices:n*m,constraints:edges.length,steps,scope:'actual pinned Verlet cloth; optional decorative apron fixture'})};
}
