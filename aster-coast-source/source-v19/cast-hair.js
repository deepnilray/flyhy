// Original optional close-character hair on the approved head bone.
// Strand geometry is physically separate from the original cap. All roots
// sample the exact existing 24-sided triangulated cap, no silhouette replacement.
import * as T from './vendor/three.module.min.js';
import {installCastLocalLight} from './cast-grounding.js';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
function rng(seed){let v=seed|0;return()=>{v=Math.imul(1664525,v)+1013904223|0;return(v>>>0)/4294967296}}
function capSampler(cfg){
 const style=cfg.style,w=style==='instructor'?.080:.085,rows=[
 [.095,w*.91,.061,0,-.030],[.126,w*1.02,.085,0,-.018],[.16,w*1.02,.09,0,-.006],[.196,w*.96,.090,0,-.001],[.223,w*.80,.079,0,-.005],[.243,w*.51,.058,0,-.006],[.253,w*.18,.025,0,-.011]
 ],N=24,ring=[];
 for(let j=0;j<rows.length;j++){let [y,rx,rz,cx,cz]=rows[j];let pts=[];for(let i=0;i<N;i++){let a=i/N*2*Math.PI,front=Math.max(0,Math.sin(a)),sourceY=y+(j===0?.075:j===1?.045:j===2?.018:0)*front,irregular=.0016*Math.sin(i*1.83+j*2.3),rear=j>=1&&j<=5?.018*Math.max(0,-Math.sin(a)):0;pts.push(new T.Vector3(Math.cos(a)*(rx+irregular),sourceY,cz+Math.sin(a)*(rz+irregular+rear)))}ring.push(pts)}
 return (s,a)=>{let u=clamp(s,0,5.999),j=Math.floor(u),f=u-j,v=((a%(Math.PI*2)+Math.PI*2)%(Math.PI*2))/(Math.PI*2)*N,i=Math.floor(v),g=v-i,k=(i+1)%N;
  let A=ring[j][i],B=ring[j][k],C=ring[j+1][i],D=ring[j+1][k];
  return f+g<=1?A.clone().multiplyScalar(1-f-g).addScaledVector(C,f).addScaledVector(B,g):B.clone().multiplyScalar(1-f).addScaledVector(C,1-g).addScaledVector(D,f+g-1);
 };
}
function strandMaterial(){
 let m=new T.MeshStandardMaterial({vertexColors:true,roughness:.67,metalness:0,side:T.DoubleSide});
 m.onBeforeCompile=shader=>{
  shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nattribute vec3 strandTan;varying vec3 vStrandTan;').replace('#include <begin_vertex>','#include <begin_vertex>\nvStrandTan=normalize(mat3(modelViewMatrix)*strandTan);');
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vStrandTan;').replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
   #if NUM_DIR_LIGHTS > 0
   vec3 ht=normalize(directionalLights[0].direction+normalize(vViewPosition));
   float d=clamp(dot(normalize(vStrandTan),ht),-1.,1.);
   float a=pow(sqrt(max(0.,1.-d*d)),45.);
   float e=clamp(dot(normalize(vStrandTan+normal*.18),ht),-1.,1.);
   float b=pow(sqrt(max(0.,1.-e*e)),14.);
   reflectedLight.directSpecular+=directionalLights[0].color*(vec3(.025)*a+diffuseColor.rgb*.11*b);
   #endif
  `);
 };m.customProgramCacheKey=()=> 'flyhy-cast-strand-lobes-v1';return installCastLocalLight(m);
}
let cardTex=null;function hairAtlas(){
 if(cardTex)return cardTex;let w=64,h=128,data=new Uint8Array(w*h*4),rand=rng(2571),lines=Array.from({length:16},()=>[rand(),.4+.5*rand(),rand()*.12-.06]);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){let u=(x+.5)/w,v=(y+.5)/h,b=0;for(let [root,power,curve]of lines){let d=(u-root-curve*Math.sin(v*Math.PI))/.017;b=Math.max(b,Math.exp(-d*d)*power)}let tip=(1-Math.pow(v,3.2)),edge=Math.sin(Math.PI*u)**.55,i=(y*w+x)*4;data.set([255,255,255,Math.round(255*clamp(b*tip*edge,0,1))],i)}
 cardTex=new T.DataTexture(data,w,h,T.RGBAFormat);cardTex.minFilter=T.LinearMipmapLinearFilter;cardTex.magFilter=T.LinearFilter;cardTex.generateMipmaps=true;cardTex.needsUpdate=true;return cardTex;
}
function strandPath(sample,rand,cfg,j,count,card=false){
 // Deterministic directional sweep follows the cap surface, anchored below
 // the topmost existing shell and no farther than 2.3mm beyond it.
 const a=rand()*Math.PI*2,s=.48+5.15*rand(),length=(card?.42:.24)+(card?.48:.42)*rand(),dir=cfg.style==='instructor'||cfg.style==='vest'?-1:cfg.style==='coverall'?.45:.78;
 const drift=(.09+.20*rand())*dir,steps=card?5:5,pts=[];
 for(let i=0;i<=steps;i++){let t=i/steps,u=clamp(s-length*t,0,5.98),ang=a+drift*t,p=sample(u,ang),n=p.clone().sub(new T.Vector3(0,.17,-.010)).normalize();
   let lift=(card?.00040:.00022)+Math.sin(Math.PI*t)*(card?.0010:.00105)+t*(.00030+.00065*rand());if(i===0)lift=-.0005;
   p.addScaledVector(n,lift);pts.push({p,n});
 }
 return pts;
}
function strands(cfg,count){
 const sample=capSampler(cfg),rand=rng(cfg.hair+397),p=[],normal=[],color=[],tangent=[],ix=[],sides=3,baseColor=new T.Color(cfg.hair);
 for(let j=0;j<count;j++){
  let pts=strandPath(sample,rand,cfg,j,count,false),rad=.00024+rand()*.00034,col=baseColor.clone().multiplyScalar(.75+.58*rand()),start=p.length/3;
  for(let i=0;i<pts.length;i++){
   let {p:point,n}=pts[i],tt=pts[Math.min(i+1,pts.length-1)].p.clone().sub(pts[Math.max(i-1,0)].p).normalize(),u=tt.clone().cross(n).normalize();if(u.lengthSq()<.01)u.set(1,0,0);let v=tt.clone().cross(u).normalize(),r=rad*(1-.83*i/(pts.length-1));
   for(let k=0;k<sides;k++){let a=k/sides*Math.PI*2,nn=u.clone().multiplyScalar(Math.cos(a)).addScaledVector(v,Math.sin(a));point.clone().addScaledVector(nn,r).toArray(p,p.length);nn.toArray(normal,normal.length);tt.toArray(tangent,tangent.length);let c=col.clone().multiplyScalar(1+.13*i/(pts.length-1));color.push(c.r,c.g,c.b)}
  }
  for(let i=0;i<pts.length-1;i++)for(let k=0;k<sides;k++){let a=start+i*sides+k,b=start+i*sides+(k+1)%sides;ix.push(a,b,a+sides,b,b+sides,a+sides)}
 }
 let g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('normal',new T.Float32BufferAttribute(normal,3));g.setAttribute('color',new T.Float32BufferAttribute(color,3));g.setAttribute('strandTan',new T.Float32BufferAttribute(tangent,3));g.setIndex(ix);g.computeBoundingSphere();
 return new T.Mesh(g,strandMaterial());
}
function cards(cfg,count){
 const sample=capSampler(cfg),rand=rng(cfg.hair+791),p=[],uv=[],co=[],ix=[],baseColor=new T.Color(cfg.hair);
 for(let j=0;j<count;j++){let pts=strandPath(sample,rand,cfg,j,count,true),start=p.length/3,width=.002+.0026*rand(),c=baseColor.clone().multiplyScalar(.83+.42*rand());for(let i=0;i<pts.length;i++){let {p:pt,n}=pts[i],t=pts[Math.min(i+1,pts.length-1)].p.clone().sub(pts[Math.max(i-1,0)].p).normalize(),cross=t.clone().cross(n).normalize(),a=width*(1-.72*i/(pts.length-1));for(let s of[-1,1]){pt.clone().addScaledVector(cross,s*a).toArray(p,p.length);uv.push((s+1)/2,i/(pts.length-1));co.push(c.r,c.g,c.b)}}for(let i=0;i<pts.length-1;i++){let a=start+i*2;ix.push(a,a+2,a+1,a+1,a+2,a+3)}}
 let g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setAttribute('color',new T.Float32BufferAttribute(co,3));g.setIndex(ix);g.computeVertexNormals();g.computeBoundingSphere();
 return new T.Mesh(g,installCastLocalLight(new T.MeshStandardMaterial({vertexColors:true,map:hairAtlas(),alphaTest:.34,roughness:.69,side:T.DoubleSide,alphaToCoverage:true})));
}
export function installHairDetail(a,cfg){
 const root=new T.Group();root.name='Optional cap-following hair detail';root.position.copy(a.head.position).negate();a.eyes.add(root);
 let strandMesh=null,cardMesh=null,tier='shell',n=cfg.style==='coverall'?1050:cfg.style==='instructor'?1450:1320;
 function set(detail,dist){
  const next=detail==='ultra'&&dist<4.4?'strands':detail!=='low'&&dist<6.3?'cards':'shell';if(tier===next)return;tier=next;
  if(next==='strands'&&!strandMesh){strandMesh=strands(cfg,n);strandMesh.name='Individually tapered hair strand tubes '+n;root.add(strandMesh)}
  if(next==='cards'&&!cardMesh){cardMesh=cards(cfg,136);cardMesh.name='Layered alpha hair ribbon cards';root.add(cardMesh)}
  if(strandMesh)strandMesh.visible=next==='strands';if(cardMesh)cardMesh.visible=next==='cards';root.visible=next!=='shell';
 }
 return{set,info:()=>({tier,strands:tier==='strands'?n:0,cards:tier==='cards'?136:0,triangles:tier==='strands'?strandMesh.geometry.index.count/3:tier==='cards'?cardMesh.geometry.index.count/3:0})};
}
