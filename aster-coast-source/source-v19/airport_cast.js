// Original Aster Coast civilian cast. Original procedural clothes/hair/animation.
// Anatomy adapted from MakeHuman CC0 base geometry; see CAST_PROVENANCE.md.
import * as T from './vendor/three.module.min.js';
import {makeHeadGeometry,makeHandGeometry} from './head_geometry.js';
import {CMU_CONVERSATION} from './cmu_conversation_18_08.js';
import {LofotenOSM} from './lofoten-osm-data.js';
import {inAirfield} from './world.js';
import {installHairDetail} from './cast-hair.js';
import {createFootGrounding,installCastLocalLight,setCastLight} from './cast-grounding.js';
const MAT=new T.MeshStandardMaterial({vertexColors:true,roughness:.91,metalness:0});
MAT.onBeforeCompile=shader=>{
 shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nattribute float fabric; varying float vFabric; varying vec3 vNpcPos;').replace('#include <begin_vertex>','#include <begin_vertex>\nvFabric=fabric;vNpcPos=position;');
 shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying float vFabric; varying vec3 vNpcPos;').replace('#include <color_fragment>',`#include <color_fragment>
 float grain=fract(sin(dot(floor(vNpcPos*1160.0),vec3(27.13,93.33,61.41)))*43758.5453);
 float coarse=sin(vNpcPos.y*78.+sin(vNpcPos.x*49.+vNpcPos.z*73.))*sin(vNpcPos.x*58.+vNpcPos.z*81.);
 float weave=sin(vNpcPos.y*950.)*sin((vNpcPos.x+vNpcPos.z)*920.);
 float fade=1.-smoothstep(.0014,.004,length(fwidth(vNpcPos)));
 float restLen=length(dFdx(vNpcPos))+length(dFdy(vNpcPos));
 float posedLen=length(dFdx(vViewPosition))+length(dFdy(vViewPosition));
 float creaseCompression=1.-smoothstep(.62,.94,posedLen/max(restLen,.0001));
 float foldBand=sin(vNpcPos.y*117.+vNpcPos.x*29.+vNpcPos.z*19.);
 diffuseColor.rgb*=1.+vFabric*(.045*coarse+fade*(.12*(grain-.5)+.025*weave)+.045*creaseCompression*foldBand);`).replace('#include <normal_fragment_begin>',`#include <normal_fragment_begin>
 vec3 clothPlane=normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition)));
 if(dot(clothPlane,normal)<0.)clothPlane=-clothPlane;
 normal=normalize(mix(normal,clothPlane,.42*vFabric));`).replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
 float grazing=pow(1.-max(0.,dot(normal,normalize(vViewPosition))),3.);
 reflectedLight.indirectDiffuse+=diffuseColor.rgb*grazing*(.018+.034*vFabric);`);
};
installCastLocalLight(MAT);
const C={
 pilot:{height:1.79,skin:0xb98566,hair:0x332b26,top:0xd4c4a5,pants:0x303747,shoe:0x302a24,accent:0xd5c19c,build:1.035,style:'flight',name:'Elias Vale',face:'pilot'},
 instructor:{height:1.73,skin:0x9e6b4d,hair:0x271f1c,top:0x65705b,pants:0x80745e,shoe:0x29282a,accent:0x445551,build:.88,style:'instructor',name:'Mara Chen',face:'instructor'},
 mechanic:{height:1.76,skin:0x8e6449,hair:0x4a4138,top:0x35444d,pants:0x35444d,shoe:0x292b29,accent:0xe0b064,build:1.08,style:'coverall',name:'Rafi Mensah',face:'mechanic'},
 crew:{height:1.68,skin:0xcba185,hair:0x493529,top:0xd1c6b7,pants:0x35383b,shoe:0x272a2c,accent:0xb96c2d,build:.89,style:'vest',name:'June Farrow',face:'crew'},
 traveler:{height:1.77,skin:0xd0a07b,hair:0x564233,top:0x713c36,pants:0x44515a,shoe:0x5c5147,accent:0x736a56,build:1.01,style:'travel',name:'Sam Ivers',face:'traveler'}
};
export const CAST=Object.freeze(Object.fromEntries(Object.entries(C).map(([k,x])=>[k,Object.freeze({...x})])));
const shade=(hex,f)=>new T.Color(hex).multiplyScalar(f).getHex();
const castSkinColors=new Set(Object.values(C).map(x=>x.skin));
const vec=(x,y,z)=>new T.Vector3(x,y,z);
const mix=(a,b,t)=>a+(b-a)*t;
// An elliptical cylinder looks inflated. Tailored garments have flatter woven
// panels, subtle sharply defined side seams and separate fold levels.
const signedPow=(x,p)=>Math.sign(x)*Math.pow(Math.abs(x),p);
function clothExponent(profile,y){
 if(profile==='torso')return mix(.75,1,T.MathUtils.clamp((y-.448)/.056,0,1));
 if(profile==='trouser')return .76;
 if(profile==='sleeve')return .85;
 return 1;
}
function batch(){let gs=[];
 function add(g,color,p=[0,0,0],r=[0,0,0],s=[1,1,1],cloth=0,variation=0){
  g.applyMatrix4(new T.Matrix4().compose(new T.Vector3(...p),new T.Quaternion().setFromEuler(new T.Euler(...r)),new T.Vector3(...s)));
  let v=g.attributes.position,col=new T.Color(color),a=new Float32Array(v.count*3),f=new Float32Array(v.count).fill(cloth);
  for(let i=0;i<v.count;i++){let x=v.getX(i),y=v.getY(i),z=v.getZ(i),n=1.+variation*(.42*Math.sin(63*x+15*y+27*z)+.34*Math.cos(45*z-38*y)+.22*Math.sin(115*y+19*x));a.set([col.r*n,col.g*n,col.b*n],i*3);}g.setAttribute('color',new T.BufferAttribute(a,3));g.setAttribute('fabric',new T.BufferAttribute(f,1));g.setAttribute('skinScatter',new T.BufferAttribute(new Float32Array(v.count).fill(!cloth&&castSkinColors.has(color)?1:0),1));gs.push(g);
 }
 function addRaw(g,p=[0,0,0],r=[0,0,0],s=[1,1,1],target=null){
   if(!g?.attributes?.position)throw Error('head/hand needs BufferGeometry');if(!g.index){const count=g.attributes.position.count;g.setIndex(Array.from({length:count},(_,i)=>i));}
   const mat=new T.Matrix4().compose(new T.Vector3(...p),new T.Quaternion().setFromEuler(new T.Euler(...r)),new T.Vector3(...s));g.applyMatrix4(mat);if(!g.attributes.normal)g.computeVertexNormals();
   if(target){target.applyMatrix4(mat);if(!target.attributes.normal)target.computeVertexNormals();const n=g.attributes.position.count;if(target.attributes.position.count!==n)throw Error('hand morph topology mismatch');const dp=new Float32Array(n*3),dn=new Float32Array(n*3);for(let i=0;i<dp.length;i++){dp[i]=target.attributes.position.array[i]-g.attributes.position.array[i];dn[i]=target.attributes.normal.array[i]-g.attributes.normal.array[i];}g.userData.poseDelta=[dp,dn];target.dispose();}
   if(!g.attributes.color)g.setAttribute('color',new T.BufferAttribute(new Float32Array(g.attributes.position.count*3).fill(.5),3));g.setAttribute('fabric',new T.BufferAttribute(new Float32Array(g.attributes.position.count),1));if(!g.attributes.skinScatter)g.setAttribute('skinScatter',new T.BufferAttribute(new Float32Array(g.attributes.position.count),1));gs.push(g);
 }
 function box(w,h,d,color,p,r=[0,0,0],cloth=0){add(new T.BoxGeometry(w,h,d),color,p,r,[1,1,1],cloth,.04)}
 function sph(w,h,d,color,p,r=[0,0,0],seg=12){add(new T.SphereGeometry(1,seg,8),color,p,r,[w,h,d])}
 function cyl(a,b,h,color,p,r=[0,0,0],depth=1){add(new T.CylinderGeometry(a,b,h,10,1),color,p,r,[1,1,depth])}
 function panel(points,color,cloth=1,centre=null){let g=new T.BufferGeometry(),pos=points.flat(),ix=[];let A=vec(...points[0]),B=vec(...points[1]),C=vec(...points[2]),N=B.sub(A).cross(C.sub(A));let area=points.reduce((sum,p,i)=>{let q=points[(i+1)%points.length];return sum+p[0]*q[1]-q[0]*p[1];},0);let flip=Math.abs(area)>1e-9?area<0:N.y<0;if(centre){let count=points.length;pos.push(...centre);for(let k=0;k<count;k++)ix.push(count,flip?(k+1)%count:k,flip?k:(k+1)%count)}else for(let k=1;k<points.length-1;k++)ix.push(0,flip?k+1:k,flip?k:k+1);g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(ix);g.computeVertexNormals();add(g,color,[0,0,0],[0,0,0],[1,1,1],cloth,.06);}
 function cord(points,r,color,cloth=0){let path=new T.CatmullRomCurve3(points.map(p=>vec(...p)));add(new T.TubeGeometry(path,Math.max(3,points.length*2),r,5,false),color,[0,0,0],[0,0,0],[1,1,1],cloth);}
 function contours(rows,color,segments=16,fold=0,{cloth=1,variation=.11,profile=''}={}){
  let pos=[],ix=[];for(let j=0;j<rows.length;j++){let[y,rx,rz,cx=0,cz=0]=rows[j],pow=clothExponent(profile,y);
   for(let i=0;i<segments;i++){let a=i/segments*Math.PI*2,noise=fold*(.62*Math.sin(a*3+j*1.6)+.28*Math.sin(a*5-j*1.3)+.10*Math.sin(a*8+j));
    let x=signedPow(Math.cos(a),pow),z=signedPow(Math.sin(a),pow);
    // Longitudinal pressed trouser creases; tiny diagonal localized sleeve folds.
    if(profile==='trouser')noise+=.0034*Math.pow(Math.abs(Math.sin(a)),18)*(y<-.14&&y>-.745?1:0);
    if(profile==='sleeve')noise+=fold*.36*Math.sin(y*106+a*2.2)*Math.pow(Math.abs(Math.cos(a)),2);
    pos.push(cx+x*(rx+noise),y+fold*.24*Math.cos(a*4+j),cz+z*(rz+noise*.72));}}
  for(let j=0;j<rows.length-1;j++)for(let i=0;i<segments;i++){let a=j*segments+i,b=j*segments+(i+1)%segments;ix.push(a,a+segments,b,b,a+segments,b+segments);}
  for(let i=1;i<segments-1;i++){let q=(rows.length-1)*segments;ix.push(0,i,i+1,q,q+i+1,q+i);}
  let g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(ix);g.computeVertexNormals();add(g,color,[0,0,0],[0,0,0],[1,1,1],cloth,variation);
 }
 function done(parent){if(!gs.length)return;let pos=[],nor=[],co=[],fa=[],sk=[],ix=[],n=0,mp=[],mn=[],hasMorph=gs.some(g=>g.userData.poseDelta);
 for(let g of gs){pos.push(...g.attributes.position.array);nor.push(...g.attributes.normal.array);co.push(...g.attributes.color.array);fa.push(...g.attributes.fabric.array);sk.push(...g.attributes.skinScatter.array);if(hasMorph){const d=g.userData.poseDelta;mp.push(...(d?d[0]:new Float32Array(g.attributes.position.count*3)));mn.push(...(d?d[1]:new Float32Array(g.attributes.position.count*3)));}for(let i=0;i<g.index.count;i++)ix.push(n+g.index.getX(i));n+=g.attributes.position.count;g.dispose();}
 let g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('normal',new T.Float32BufferAttribute(nor,3));g.setAttribute('color',new T.Float32BufferAttribute(co,3));g.setAttribute('fabric',new T.Float32BufferAttribute(fa,1));g.setAttribute('skinScatter',new T.Float32BufferAttribute(sk,1));g.setIndex(ix);
 if(hasMorph){g.morphTargetsRelative=true;g.morphAttributes.position=[new T.Float32BufferAttribute(mp,3)];g.morphAttributes.normal=[new T.Float32BufferAttribute(mn,3)];}g.computeBoundingSphere();let m=new T.Mesh(g,MAT);m.frustumCulled=true;parent.add(m);return m;
 }
 return{add,addRaw,box,sph,cyl,panel,cord,contours,done};
}
function joint(parent,p){let g=new T.Group();g.position.set(...p);parent.add(g);return g}
function hairCap(h,cfg){
 // Original tapered hairstyles follow the cranium; five silhouettes with small directional tufts.
 let hair=cfg.hair,style=cfg.style,w=style==='instructor'?.080:.085;
 const rows=[
  [.095,w*.91,.061,0,-.030],
  [.126,w*1.02,.085,0,-.018],[.16,w*1.02,.09,0,-.006],[.196,w*.96,.090,0,-.001],
  [.223,w*.80,.079,0,-.005],[.243,w*.51,.058,0,-.006],[.253,w*.18,.025,0,-.011]
 ];
 // Custom cap has the receding forehead hairline high in front, and a closely fitting nape.
 let p=[],ix=[],N=24;
 for(let j=0;j<rows.length;j++){const [y,rx,rz,cx,cz]=rows[j];for(let i=0;i<N;i++){let a=i/N*2*Math.PI,front=Math.max(0,Math.sin(a));let sourceY=y+(j===0?.075:j===1?.045:j===2?.018:0)*front;let irregular=(.0016*Math.sin(i*1.83+j*2.3));const rear=(j>=1&&j<=5?.018:0)*Math.max(0,-Math.sin(a));p.push(Math.cos(a)*(rx+irregular),sourceY,cz+Math.sin(a)*(rz+irregular+rear));}}
 for(let j=0;j<rows.length-1;j++)for(let i=0;i<N;i++){let a=j*N+i,b=j*N+(i+1)%N;ix.push(a,a+N,b,b,a+N,b+N)}for(let i=1;i<N-1;i++)ix.push(6*N,6*N+i+1,6*N+i);
 let g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setIndex(ix);g.computeVertexNormals();h.add(g,hair,[0,0,0],[0,0,0],[1,1,1],0,.18);
 if(style==='instructor'||style==='vest'){
  h.sph(.072,.070,.076,hair,[0,.164,-.078],[.14,0,.04],16);
  h.sph(style==='instructor'?.037:.035,.050,.040,shade(hair,.84),[0,.115,-.13],[.2,0,0],12);
  for(let side of[-1,1])h.cord([[side*.045,.233,.062],[side*.062,.201,.065],[side*.074,.170,.038],[side*.078,.15,-.014]],.0065,shade(hair,1.12));
 }else{
  let count=style==='traveler'?27:style==='coverall'?17:15;
  for(let i=0;i<count;i++){let a=i*2.39996,rad=.022+.049*((i%5)/5),x=Math.cos(a)*rad,z=Math.sin(a)*rad;let y=.241-.027*(rad/.07)**2;
   const factor=style==='traveler'?.014:style==='coverall'?.004:.008;
   h.cord([[x-.013,y-.009,z-.007],[x-.006,y+factor,z],[x+.006,y+factor*.85,z+.012],[x+.015,y-.008,z+.016]],style==='coverall'?.006:.007,shade(hair,.70+.49*(i%6)/5));
  }
  for(let k=0;k<8;k++){let x=(k-3.5)*.016+.004*Math.sin(k*2.4),y=.201+.023*(1-Math.abs(x)/.065)+.003*Math.sin(k*2.8),z=.068+.009*Math.cos(k*1.5);h.cord([[x-.007,y-.008,z-.006],[x+.002,y+.014,z+.005],[x+.011,y+.021,z-.005],[x+.017,y+.019,z-.016]],style==='coverall'?.0035:.0058,shade(hair,.85+.24*(k%4)/3));}
 }
}
function buildTorso(tor,cfg){
 const B=cfg.build,top=cfg.style==='vest'?cfg.accent:cfg.top,skin=cfg.skin,accent=cfg.accent,pants=cfg.pants,style=cfg.style,female=style==='instructor'||style==='vest';
 // Overlapping pelvis and continuous chest-to-shoulder contours, natural waist curve.
 const chest=[[.005,.143*B,.084],[.025,.143*B,.087],[.062,.141*B,.084],[.105,(female?.139:.144)*B,.083],[.16,(female?.144:.148)*B,.084],[.212,.151*B,(female?.093:.090),0,.001],[.27,.158*B,.094,0,.001],[.315,.169*B,.091],[.368,.177*B,.086],[.407,.180*B,.082],[.440,.170*B,.080],[.462,.146*B,.075,0,-.002],[.480,.114*B,.073,0,-.004],[.497,.081,.071,0,-.019],[.512,.071,.067,0,-.025],[.516,.064,.059,0,-.025]];
 tor.contours(chest,top,24,.00165,{profile:'torso',variation:.12});
 function frontZ(x,y){let j=0;while(j<chest.length-2&&chest[j+1][0]<y)j++;let a=chest[j],b=chest[j+1],t=T.MathUtils.clamp((y-a[0])/(b[0]-a[0]),0,1),rx=mix(a[1],b[1],t),rz=mix(a[2],b[2],t),cz=mix(a[4]||0,b[4]||0,t);let pow=clothExponent('torso',y);return cz+rz*Math.pow(Math.max(.025,1-Math.pow(Math.abs(x/rx),2/pow)),pow/2);}
 function frontPanel(points,color,cloth=1,lift=.006){const xy=points.map(p=>p.slice(0,2)),cx=xy.reduce((a,p)=>a+p[0],0)/xy.length,cy=xy.reduce((a,p)=>a+p[1],0)/xy.length,c=[cx,cy];let verts=[],idx=[];const area=xy.reduce((sum,p,i)=>{let q=xy[(i+1)%xy.length];return sum+p[0]*q[1]-p[1]*q[0]},0);function proj(q){return[q[0],q[1],frontZ(q[0],q[1])+lift]}function mid(a,b){return[(a[0]+b[0])*.5,(a[1]+b[1])*.5]}function triangle(a,b,c,level){if(level){let ab=mid(a,b),bc=mid(b,c),ca=mid(c,a);triangle(a,ab,ca,level-1);triangle(ab,b,bc,level-1);triangle(ca,bc,c,level-1);triangle(ab,bc,ca,level-1);return;}let i=verts.length/3;verts.push(...proj(a),...proj(b),...proj(c));idx.push(i,i+1,i+2);}for(let i=0;i<xy.length;i++){const a=xy[i],b=xy[(i+1)%xy.length];triangle(c,area>=0?a:b,area>=0?b:a,2);}let g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(verts,3));g.setIndex(idx);g.computeVertexNormals();tor.add(g,color,[0,0,0],[0,0,0],[1,1,1],cloth,.055);}
 function frontCord(points,r,color,cloth=1){tor.cord(points.map(([x,y])=>[x,y,frontZ(x,y)+.006]),r,color,cloth)}
 function button(x,y,color){tor.sph(.0042,.0042,.0024,color,[x,y,frontZ(x,y)+.009],undefined,8);}
 tor.contours([[-.116,.086*B+.010,.035,0,-.020],[-.096,.125*B+.012,.051,0,-.011],[-.069,.147*B+.016,.068,0,-.007],[-.049,.147*B+.014,.079],[-.028,.144*B+.008,.085],[-.005,.144*B,.084],[.009,.141*B,.082]],pants,22,.001,{profile:'trouser',cloth:.48,variation:.07});
 // Tailored side/front waist dart seams, low relief; keep away from arm openings.
 for(let side of[-1,1]){
  frontCord([[side*.097*B,.05],[side*.099*B,.115],[side*.105*B,.18],[side*.113*B,.228]],.0008,shade(top,.86),1);
 }
 // The shirt wraps a continuous anatomical neck at its true rear-centered base.
 // Integrated collar rim is the final two rows of the main chest loft, no overlapping band.
 const seam=shade(top,.67),edge=shade(top,1.12);
 // Collar, neck opening and garment chest placket lie close to surface; no floating rectangular slabs.
 // A closed folded collar; the actual skin emerges above the collar instead of a flat fake V.
 for(let side of[-1,1]){
  frontPanel([[side*.040,.511,.06],[side*.094,.478,.07],[side*.062,.428,.10],[side*.020,.467,.095]],style==='vest'?cfg.top:edge,1,.018);
  frontCord([[side*.04,.509,.062],[side*.091,.479,.077],[side*.062,.428,.104]],.0012,seam,1);
  
 }
 frontCord([[0,.405,.110],[0,.31,.106],[0,.19,.109],[0,.08,.096],[0,.008,.084]],.0022,seam,1);
 for(let y of[.10,.19,.28,.37])button(0,y,style==='flight'?0xb39571:shade(top,.61));
 // Front pocket curves align to fabric rather than standing proud like blocks.
 if(style!=='travel'&&style!=='vest')for(let side of[-1,1]){
  let x=side*.086*B,z=.095;
  frontPanel([[x-.043,.336,z],[x+.043,.336,z],[x+.041,.258,z+.003],[x,.25,z+.009],[x-.041,.258,z+.003]],shade(top,.76),1,.008);
  frontPanel([[x-.046,.345,z+.005],[x+.046,.345,z+.005],[x+.039,.319,z+.01],[x,.311,z+.012],[x-.039,.319,z+.01]],shade(top,1.13),1,.014);
  button(x,.322,shade(top,.55));
 }
 if(style==='flight'){
  // Cream pilot shirt with dark epaulets and golden rank braid.
  for(let k of [-1,1]){frontPanel([[k*.076*B,.482],[k*.141*B,.454],[k*.157*B,.437],[k*.087*B,.465]],0x303746,1,.009);for(let i=0;i<3;i++){let x=(.087+i*.018)*B,y=.477-i*.009;frontPanel([[k*x,y+.003],[k*(x+.008),y],[k*(x+.012),y-.014],[k*(x+.004),y-.011]],0xbba36a,1,.011);}}
  tor.contours([[-.025,.149*B,.090],[.004,.149*B,.090]],0x3a3834,20,0,{cloth:0,variation:.04,profile:'trouser'});tor.box(.035,.025,.009,0xb4ad96,[0,-.010,.094]);
  frontPanel([[-.138,.383,.080],[-.055,.383,.102],[-.055,.369,.103],[-.138,.369,.083]],0x847456);
  frontPanel([[.051,.389,.102],[.133,.389,.086],[.133,.38,.088],[.051,.38,.104]],accent);
  frontPanel([[.078,.391,.104],[.107,.391,.100],[.113,.379,.101],[.10,.369,.106],[.085,.369,.106],[.071,.379,.104]],0xa98b58);
 }else if(style==='instructor'){
  for(let side of[-1,1])frontPanel([[side*.109*B,.459],[side*.151*B,.431],[side*.157*B,.418],[side*.112*B,.443]],accent,1,.008);
  frontPanel([[-.137,.381,.086],[-.056,.381,.103],[-.056,.366,.105],[-.137,.366,.09]],accent);
 }else if(style==='coverall'){
  frontPanel([[-.129,.379,.083],[-.05,.379,.104],[-.05,.365,.105],[-.129,.365,.085]],accent);
  frontCord([[.105,.252],[.104,.213],[.106,.158]],.0009,shade(top,.81),1);
 }else if(style==='vest'){
  // Orange vest is actual base garment, never a large flat color decal.
  frontPanel([[-.043,.485,0],[.043,.485,0],[.041,.422,0],[.018,.365,0],[0,.334,0],[-.020,.365,0],[-.041,.422,0]],cfg.top,1,.014);
  for(let side of[-1,1]){
   frontPanel([[side*.077,.47,0],[side*.098,.459,0],[side*.113,.32,0],[side*.090,.14,0],[side*.065,.14,0],[side*.085,.32,0]],0xd8d5c8,1,.012);
   for(let y of[.15,.31])frontPanel([[side*.035,y,0],[side*.131,y,0],[side*.131,y+.018,0],[side*.035,y+.018,0]],0xbabcae,1,.013);
  }
 }else if(style==='travel'){
  // Shirt chest detail and rounded pack, fabric straps curving across chest.
  tor.contours([[.09,.103,.068,0,-.117],[.13,.135,.088,0,-.138],[.27,.139,.09,0,-.158],[.393,.122,.075,0,-.137],[.427,.076,.041,0,-.114]],accent,16,.0045);
  for(let side of[-1,1]){tor.cord([[side*.105,.456,.065],[side*.111,.414,.094],[side*.115,.27,.094],[side*.111,.12,.092],[side*.127,.04,.046]],.009,shade(accent,.66),1);}
 }
 // Worn belt follows the hip (jacket/coverall hides the buckle).
 if(style==='instructor'||style==='travel'||style==='vest'){
  tor.contours([[-.027,.149*B,.090],[.004,.149*B,.090]],0x45403a,20,.0005,{cloth:0,variation:.09,profile:'trouser'});tor.box(.034,.025,.009,0xa8a092,[0,-.011,.095]);
 }
}
function distantCast(cfg){let g=new T.Group(),b=cfg.build,top=cfg.top,pants=cfg.pants,skin=cfg.skin,hair=cfg.hair,parts=batch();
 parts.contours([[.83,.128*b,.09],[.92,.144*b,.091],[1.12,.151*b,.10],[1.27,.166*b,.084],[1.35,.146*b,.079],[1.402,.056,.052]],top,10,.002);
 if(cfg.style==='vest')parts.contours([[.9,.142*b,.095],[1.14,.158*b,.108],[1.31,.177*b,.10]],cfg.accent,10,.001);
 parts.contours([[1.36,.054,.051],[1.42,.047,.045],[1.46,.047,.047]],skin,10,0,{cloth:0,variation:0});
 parts.sph(.076,.114,.081,skin,[0,1.548,.012],undefined,10);
 parts.sph(.080,.062,.082,hair,[0,1.622,-.008],undefined,10);
 for(let side of[-1,1]){
  parts.contours([[.89,.039,.041,side*.201*b],[1.03,.038,.041,side*.195*b],[1.18,.047,.049,side*.184*b],[1.31,.053,.052,side*.160*b]],top,8,.002);
  parts.contours([[.73,.032,.03,side*.213*b],[.78,.033,.033,side*.212*b],[.86,.034,.035,side*.204*b],[.91,.034,.035,side*.201*b]],skin,8,0,{cloth:0,variation:.03});
  parts.contours([[.085,.050,.055,side*.081*b],[.31,.062,.064,side*.081*b],[.46,.065,.070,side*.081*b],[.66,.067,.069,side*.081*b],[.87,.074,.077,side*.081*b]],pants,10,.002);
  parts.contours([[.003,.054,.107,side*.081*b,.03],[.018,.057,.112,side*.081*b,.03],[.076,.052,.085,side*.081*b,.02],[.10,.045,.049,side*.081*b]],cfg.shoe,10,.001,{cloth:0,variation:0});
 }
 parts.done(g);return g;
}
export function makeNPC(role){
 let cfg=C[role];if(!cfg)throw Error('Unknown civilian role');
 const root=new T.Group();root.name=cfg.name+' / '+role;root.scale.setScalar(cfg.height/1.690);const poseRoot=new T.Group();root.add(poseRoot);
 let B=cfg.build,top=cfg.top,pants=cfg.pants,skin=cfg.skin,hair=cfg.hair,accent=cfg.accent,body=joint(poseRoot,[0,.89,0]),tor=batch();buildTorso(tor,cfg);tor.done(body);
 let headAnchor=joint(body,[0,.541,.006]),h=batch();
 h.addRaw(makeHeadGeometry(T,skin,{hair:cfg.hair,broad:({pilot:.015,instructor:-.055,mechanic:.075,crew:-.035,traveler:-.012})[role],jaw:({pilot:.10,instructor:-.10,mechanic:.17,crew:-.15,traveler:.05})[role],nose:({pilot:.12,instructor:-.10,mechanic:.45,crew:-.20,traveler:.0})[role]}));hairCap(h,cfg);h.done(headAnchor);
 // Blend the anatomical mesh at the upper neck. Below -35 mm the skin remains fixed to the collar;
 // the skull/face/hair are fully rigid to the head bone. Jaw stays attached to the facial skeleton.
 function makeNeckRig(anchor){
  const original=anchor.children[0],g=original.geometry;anchor.remove(original);const v=g.attributes.position,n=v.count,idx=new Uint16Array(n*4),w=new Float32Array(n*4);
  for(let i=0;i<n;i++){let y=v.getY(i),z=v.getZ(i),t=T.MathUtils.clamp((y+.035)/.078,0,1);t=t*t*(3-2*t);const jaw=T.MathUtils.clamp((z-.018)/.035,0,1)*T.MathUtils.clamp((y+.004)/.022,0,1);t=Math.max(t,jaw);idx[i*4+1]=1;w[i*4]=1-t;w[i*4+1]=t;}
  g.setAttribute('skinIndex',new T.Uint16BufferAttribute(idx,4));g.setAttribute('skinWeight',new T.Float32BufferAttribute(w,4));let mesh=new T.SkinnedMesh(g,MAT),base=new T.Bone(),motion=new T.Bone();base.add(motion);motion.position.set(0,.043,-.029);mesh.add(base);anchor.add(mesh);mesh.updateMatrixWorld(true);mesh.bind(new T.Skeleton([base,motion]));mesh.frustumCulled=false;return motion;
 }
 const head=makeNeckRig(headAnchor);
 // Separate subtle eyewear or blinkable eyes added by helper; no oversized cartoon pupils.
 let eyes=joint(head,[0,0,0]); // helper provides anatomically recessed orbital geometry.
 let arms=[],legs=[];
 // One continuous skinned garment/skin surface per limb. Two bones and a short weight transition
 // give elbows and knees a natural bend without separate visible rings or gaps.
 function flexible(parent,parts,len,blend,wristLen=0,endOffset=-.004){
   let original=parts.done(parent),g=original.geometry;parent.remove(original);
   const v=g.attributes.position,n=v.count,indices=new Uint16Array(n*4),weights=new Float32Array(n*4);
   for(let i=0;i<n;i++){let t=T.MathUtils.clamp((-v.getY(i)-len+blend)/(2*blend),0,1);t=t*t*(3-2*t);indices[i*4+1]=1;weights[i*4]=1-t;weights[i*4+1]=t;
    if(wristLen){let h=T.MathUtils.clamp((-v.getY(i)-wristLen+.018)/.032,0,1);h=h*h*(3-2*h);indices[i*4+2]=2;weights[i*4]*=1-h;weights[i*4+1]*=1-h;weights[i*4+2]=h;}
   }
   g.setAttribute('skinIndex',new T.Uint16BufferAttribute(indices,4));g.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4));
   let mesh=new T.SkinnedMesh(g,MAT),upper=new T.Bone(),lower=new T.Bone(),bones=[upper,lower];upper.add(lower);lower.position.y=-len;let wrist=null;
   if(wristLen){wrist=new T.Bone();wrist.position.set(0,-(wristLen-len),endOffset);lower.add(wrist);bones.push(wrist);}
   mesh.add(upper);parent.add(mesh);mesh.updateMatrixWorld(true);mesh.bind(new T.Skeleton(bones));mesh.computeBoundingSphere();mesh.frustumCulled=false;return wrist?{elbow:lower,wrist,mesh}:lower;
 }
 for(let side of[-1,1]){
  let shoulder=joint(body,[side*.162*B,.401,0]),a=batch(),short=cfg.style==='flight'||cfg.style==='travel'||cfg.style==='vest';
  const armScale=cfg.style==='instructor'||cfg.style==='vest'?.91:cfg.style==='coverall'?1.035:1;
  const scaleArm=rows=>rows.map(([y,x,z,cx=0,cz=0])=>{let k=mix(1,armScale,T.MathUtils.clamp((y+.46)/.30,0,1));return[y,x*k,z*k,cx,cz];});
  const sleeve=[[-.497,.0315,.032],[-.475,.033,.033],[-.458,.033,.034],[-.424,.0355,.036],[-.373,.0385,.041],[-.337,.041,.042],[-.306,.042,.043],[-.283,.038,.0385],[-.258,.040,.040],[-.24,.043,.0415],[-.215,.043,.044],[-.185,.046,.047],[-.138,.049,.050],[-.089,.054,.053],[-.039,.058,.055],[.006,.054,.052],[.032,.048,.043],[.049,.028,.033],[.053,.014,.018]];
  a.contours(scaleArm(short?[[-.15,.052,.051],[-.139,.053,.052],[-.087,.056,.054],[-.039,.059,.055],[.006,.055,.052],[.032,.048,.043],[.049,.028,.033],[.053,.014,.018]]:sleeve),top,18,.0026,{profile:'sleeve',variation:.13});
  if(short){a.contours(scaleArm([[-.493,.0285,.0295],[-.46,.030,.032],[-.412,.034,.035],[-.365,.038,.041],[-.31,.040,.043],[-.265,.037,.038],[-.232,.039,.040],[-.184,.044,.044],[-.14,.048,.047],[-.125,.049,.046]]),skin,18,0,{cloth:0,variation:.035});
   a.contours(scaleArm([[-.151,.0525,.0515],[-.139,.0535,.0525]]),shade(top,.94),18,.0005,{profile:'sleeve'});
  } // long sleeve terminates at its integrated cuff
  a.addRaw(makeHandGeometry(T,skin,side),[0,-.491,-.004],[.02,side*.93,side*.025],[.86,.93,.93],cfg.style==='instructor'?makeHandGeometry(T,skin,side,{open:.55,curl:.35}):null);
  if(cfg.style==='flight'&&side===-1){a.contours([[-.474,.036,.036],[-.453,.037,.038]],0x4e4437,12,0,{cloth:0,variation:.04});a.sph(.019,.012,.018,0xb7b4a7,[0,-.463,.037],undefined,10);a.sph(.014,.009,.004,0x343b3f,[0,-.463,.052],undefined,10);}
  let {elbow,wrist,mesh}=flexible(shoulder,a,.25,.05,.491);arms.push({shoulder,elbow,wrist,mesh,side});
  let hip=joint(poseRoot,[side*.081*B,.87,0]),th=batch();
  const legScaleCloth=cfg.style==='instructor'||cfg.style==='vest'?.94:cfg.style==='coverall'?1.035:1;
  const trouser=[[-.786,.047,.051],[-.763,.050,.055],[-.745,.049,.053],[-.719,.050,.054],[-.674,.050,.054],[-.624,.052,.057],[-.575,.055,.059],[-.528,.057,.060],[-.480,.057,.060],[-.447,.056,.059],[-.429,.055,.058],[-.413,.056,.056],[-.394,.059,.061],[-.366,.060,.062],[-.324,.063,.063],[-.264,.066,.068],[-.205,.069,.072],[-.148,.074,.075],[-.090,.077,.078],[-.054,.078,.080],[-.012,.069,.074],[.008,.058,.063]];
  th.contours(trouser.map(([y,x,z])=>[y,x*mix(1,legScaleCloth,T.MathUtils.clamp((y+.75)/.55,0,1)),z*mix(1,legScaleCloth,T.MathUtils.clamp((y+.75)/.55,0,1))]),pants,20,.0027,{profile:'trouser',variation:.13});
  th.contours([[-.852,.054,.105,0,.034],[-.842,.061,.116,0,.036],[-.818,.060,.115,0,.040],[-.797,.054,.102,0,.034],[-.775,.045,.073,0,.012],[-.756,.041,.049,0,.004]],cfg.shoe,18,.0012,{cloth:0,variation:.08});
  th.contours([[-.867,.053,.106,0,.034],[-.855,.061,.117,0,.036],[-.843,.061,.116,0,.036]],shade(cfg.shoe,.64),18,.0007,{cloth:0,variation:.04});
  for(let yy of[-.785,-.796,-.806])th.cord([[-.025,yy,.09],[0,yy+.002,.105],[.025,yy,.09]],.0018,shade(cfg.shoe,.75));
  let {elbow:knee,wrist:ankle}=flexible(hip,th,.409,.075,.758,0);legs.push({hip,knee,ankle,side});
 }
 // Real human conversational gesture: CMU Motion Capture Database trial 18_08,
 // actual 11.8–15.8s performance, source 120Hz sampled at 30Hz. Playback at original 1× timing.
 // R2 anatomical assets are unchanged; the imported measured pose controls the articulated rig.
 const motionMatrix=new T.Matrix4(),upFront=new T.Vector3(0,0,1),capture=CMU_CONVERSATION,JOINTS=Object.fromEntries(capture.info.joints.map((n,i)=>[n,i]));
 function armOrientation(direction){const y=direction.clone().normalize().negate(),x=y.clone().cross(upFront);if(x.lengthSq()<1e-6)x.set(1,0,0);else x.normalize();const z=x.clone().cross(y).normalize();return new T.Quaternion().setFromRotationMatrix(motionMatrix.makeBasis(x,y,z));}
 function smooth(a,b,x){let v=T.MathUtils.clamp((x-a)/(b-a),0,1);return v*v*(3-2*v);}
 const V=(a)=>new T.Vector3(...a),Q=(a)=>new T.Quaternion(...a).normalize(),first=capture.frames[0],last=capture.frames[capture.frames.length-1];
 const sourceLegLength=V(first.p[JOINTS.LeftLeg]).distanceTo(V(first.p[JOINTS.LeftUpLeg]))+V(first.p[JOINTS.LeftFoot]).distanceTo(V(first.p[JOINTS.LeftLeg]));
 const legScale=.758/sourceLegLength;
 const firstPelvis=V(first.p[JOINTS.Hips]),restChest=Q(first.q.Spine1),restPelvis=Q(first.q.Hips),restHead=restChest.clone().invert().multiply(Q(first.q.Head));
 const footMin={Left:Math.min(...capture.frames.map(f=>f.p[JOINTS.LeftFoot][1])),Right:Math.min(...capture.frames.map(f=>f.p[JOINTS.RightFoot][1]))};
 function smoothQ(i,n){const base=Q(capture.frames[i].q[n]),r=n.includes('Hand')?4:n.endsWith('ForeArm')?3:2;let sum=[0,0,0,0];for(let k=-r;k<=r;k++){const q=Q(capture.frames[Math.max(0,Math.min(capture.frames.length-1,i+k))].q[n]),w=Math.exp(-.5*(k/Math.max(1,r*.60))**2)*(base.dot(q)<0?-1:1);sum[0]+=q.x*w;sum[1]+=q.y*w;sum[2]+=q.z*w;sum[3]+=q.w*w;}return Q(sum);}
 function smoothP(i,n){let out=new T.Vector3(),w=0;for(let k=-2;k<=2;k++){let f=capture.frames[Math.max(0,Math.min(capture.frames.length-1,i+k))],v=Math.exp(-.5*(k/1.15)**2);out.addScaledVector(V(f.p[JOINTS[n]]),v);w+=v;}return out.multiplyScalar(1/w);}
 function sampleCapture(time){const t=T.MathUtils.clamp(time,0,capture.info.duration),i=Math.min(capture.frames.length-2,Math.floor(t*capture.info.outputHz)),a=capture.frames[i],b=capture.frames[i+1],f=T.MathUtils.clamp((t-a.t)/Math.max(.00001,b.t-a.t),0,1);return{p:n=>smoothP(i,n).lerp(smoothP(i+1,n),f),q:n=>smoothQ(i,n).slerp(smoothQ(i+1,n),f)};}
 const neutralShoulders={};for(const n of['Left','Right'])neutralShoulders[n]=V(first.p[JOINTS[n+'Arm']]).sub(V(first.p[JOINTS.Spine1])).applyQuaternion(restChest.clone().invert());
 function sourceFoot(s,n){const side=n==='Left'?1:-1,foot=s.p(n+'Foot'),toe=s.p(n+'ToeBase'),firstFoot=V(first.p[JOINTS[n+'Foot']]),firstToe=V(first.p[JOINTS[n+'ToeBase']]),fwd=toe.clone().sub(foot),fwd0=firstToe.sub(firstFoot),yaw0=Math.atan2(fwd0.x,fwd0.z);
   const yaw=side*.07+Math.atan2(Math.sin(Math.atan2(fwd.x,fwd.z)-yaw0),Math.cos(Math.atan2(fwd.x,fwd.z)-yaw0))*.8;
   const rise=Math.max(0,(foot.y-footMin[n])*legScale*.58);
   const pitch=Math.max(-.14,Math.min(.14,-Math.atan2(fwd.y,Math.hypot(fwd.x,fwd.z))))*smooth(.015,.055,rise);
   const q=new T.Quaternion().setFromEuler(new T.Euler(pitch,yaw,0,'YXZ'));
   // Transfer measured steps around a comfortable airport stance instead of inheriting a
   // capture actor's unusually staggered initial shoe positions.
   const x=side*.115+(foot.x-firstFoot.x)*legScale*.65,z=-side*.037+(foot.z-firstFoot.z)*legScale*.65;
   let lowest=0;for(const xx of[-.054,.054])for(const yy of[-.109,-.080])for(const zz of[-.071,.136])lowest=Math.min(lowest,vec(xx,yy,zz).applyQuaternion(q).y);
   return{x,z,rise,q,sole:-lowest};
 }
 function solveLeg(l,target,pole,footQ){
   const L1=.409,L2=.349,hip=l.hip.position,delta=target.clone().sub(hip),d=Math.max(.001,Math.min(L1+L2-.0006,delta.length())),axis=delta.normalize();
   // Use the recorded knee plane as a subtle cue, but project it toward each
   // planted shoe's forward axis; no inward-crossed knee/capture calibration artefact.
   let forward=vec(0,0,1).applyQuaternion(footQ);forward.addScaledVector(axis,-forward.dot(axis));if(forward.lengthSq()<1e-5)forward=vec(0,0,1).addScaledVector(axis,-axis.z);forward.normalize();
   let measured=pole.clone().addScaledVector(axis,-pole.dot(axis));if(measured.lengthSq()>1e-5)measured.normalize();
   let bend=forward.clone();if(measured.dot(forward)>.18)bend.lerp(measured,.22).normalize();
   const ca=T.MathUtils.clamp((L1*L1+d*d-L2*L2)/(2*L1*d),-1,1),sa=Math.sqrt(Math.max(0,1-ca*ca));
   const kneeDir=axis.clone().multiplyScalar(ca).addScaledVector(bend,sa),kneePos=hip.clone().addScaledVector(kneeDir,L1),anklePos=hip.clone().addScaledVector(axis,d),lowerDir=anklePos.sub(kneePos);
   const hq=armOrientation(kneeDir),kq=armOrientation(lowerDir);l.hip.quaternion.copy(hq);l.knee.quaternion.copy(hq.clone().invert().multiply(kq));l.ankle.quaternion.copy(kq.clone().invert().multiply(footQ));
 }
 function measuredWelcome(local,shot){
   const playing=shot===0,playRate=1.0,clipTime=playing?Math.max(0,(local-.10)*playRate):capture.info.duration;
   const sourceTime=playing?Math.min(clipTime,capture.info.duration):capture.info.duration,s=sampleCapture(sourceTime),pelvis=s.p('Hips').sub(firstPelvis),rawPelvis=s.q('Hips'),rawChest=s.q('Spine1'),rawHead=s.q('Head');
   const pq=new T.Quaternion().slerp(rawPelvis.clone().multiply(restPelvis.clone().invert()),.86),cq=new T.Quaternion().slerp(rawChest.clone().multiply(restChest.clone().invert()),.88);
   const armAmount=playing?smooth(0,.25,clipTime)*(1-smooth(capture.info.duration,capture.info.duration+.30,clipTime))*.80:0;
   poseRoot.position.set(pelvis.x*legScale*.88,-.018+pelvis.y*legScale*.85,pelvis.z*legScale*.88);
   const feet={Left:sourceFoot(s,'Left'),Right:sourceFoot(s,'Right')},common=Math.min(feet.Left.rise,feet.Right.rise);
   for(const n of['Left','Right'])feet[n].y=feet[n].sole+Math.max(0,feet[n].rise-common);
   for(const l of legs){const n=l.side>0?'Left':'Right',f=feet[n],offset=vec(l.side*.081*B,0,0).applyQuaternion(pq);l.hip.position.copy(vec(0,.87,0).add(offset));const worldX=l.hip.position.x+poseRoot.position.x,worldZ=l.hip.position.z+poseRoot.position.z,hor2=(f.x-worldX)**2+(f.z-worldZ)**2,allowed=Math.sqrt(Math.max(.01,.752*.752-hor2));poseRoot.position.y=Math.min(poseRoot.position.y,f.y+allowed-l.hip.position.y);}
   body.position.copy(vec(0,.87,0).add(vec(0,.02,0).applyQuaternion(pq)));body.position.y+=.0015*Math.sin(local*2.4);body.quaternion.copy(cq);
   // Preserve measured head motion but rebase capture-specific downward initial gaze.
   const headDelta=rawChest.clone().invert().multiply(rawHead).multiply(restHead.clone().invert()),headEuler=new T.Euler().setFromQuaternion(headDelta,'YXZ');headEuler.x=T.MathUtils.clamp(headEuler.x*.84,-.16,.16);headEuler.y=T.MathUtils.clamp(headEuler.y*.84,-.35,.35);headEuler.z=T.MathUtils.clamp(headEuler.z*.84,-.13,.13);head.quaternion.setFromEuler(headEuler);
   for(const a of arms){const n=a.side>0?'Left':'Right',uq=s.q(n+'Arm'),fq=s.q(n+'ForeArm'),wq=s.q(n+'HandNative');
    const shoulderShift=s.p(n+'Arm').sub(s.p('Spine1')).applyQuaternion(rawChest.clone().invert()).sub(neutralShoulders[n]).multiplyScalar(legScale*.72*armAmount);
    for(const k of['x','y','z'])shoulderShift[k]=T.MathUtils.clamp(shoulderShift[k],-.035,.035);
    a.shoulder.position.copy(vec(a.side*.162*B,.401,0).add(shoulderShift));
    const neutralU=armOrientation(vec(a.side*.030,-.246,.011)),neutralF=armOrientation(vec(a.side*.008,-.241,.022)),neutralE=neutralU.clone().invert().multiply(neutralF);
    const rawU=rawChest.clone().invert().multiply(uq),rawE=uq.clone().invert().multiply(fq);
    a.shoulder.quaternion.copy(neutralU.slerp(rawU,armAmount*.82));a.elbow.quaternion.copy(neutralE.slerp(rawE,armAmount));
    const baked=new T.Quaternion().setFromEuler(new T.Euler(.02,a.side*.93,a.side*.025)),neutralW=new T.Quaternion().setFromEuler(new T.Euler(.035,-a.side*.09,a.side*.015));
    const rawW=fq.clone().invert().multiply(wq).multiply(baked.invert());a.wrist.quaternion.copy(neutralW.slerp(rawW,armAmount));
    if(a.mesh.morphTargetInfluences){const handHeight=s.p(n+'Hand').y-s.p(n+'Arm').y;a.mesh.morphTargetInfluences[0]=smooth(-.235,.055,handHeight)*.72*armAmount;}
   }
   for(const l of legs){const n=l.side>0?'Left':'Right',f=feet[n],target=vec(f.x-poseRoot.position.x,f.y-poseRoot.position.y,f.z-poseRoot.position.z),pole=s.p(n+'Leg').sub(s.p(n+'UpLeg'));solveLeg(l,target,pole,f.q);}
 }
 function update(t,mode='idle',phase=0){
  const walk=mode==='walk',wave=mode==='wave',cycle=t*5.7+phase,blend=walk?1:0,local=((t%6)+6)%6;
  if(wave&&cfg.style==='instructor'){measuredWelcome(local,Math.floor(t/6));return;}
  // Ordinary exploration remains unchanged from R2. No synthetic waving animation survives.
  poseRoot.position.set(0,0,0);body.position.set(0,.89+Math.sin(t*1.8+phase)*.0025+(walk?Math.abs(Math.sin(cycle))*.016:0),0);
  body.rotation.set(0,0,.003*Math.sin(t*.9+phase));head.rotation.set(-.016*Math.sin(t*.77),.075*Math.sin(t*.68+phase),.018*Math.sin(t*.9+phase));
  for(let a of arms){const side=a.side,swing=walk?Math.sin(cycle+side*Math.PI*.5):0;let u=vec(side*.030,-.246,.011+(walk?-.08*swing:0)),f=vec(side*.008,-.241,.022+(walk?-.07*swing:0));const uq=armOrientation(u),fq=armOrientation(f);
   a.shoulder.position.set(side*.162*B,.401,0);a.shoulder.quaternion.copy(uq);a.elbow.quaternion.copy(uq.clone().invert().multiply(fq));if(a.mesh.morphTargetInfluences)a.mesh.morphTargetInfluences[0]=0;
   a.wrist.rotation.set(.035+.025*Math.sin(t*1.1+phase+side),-side*.09,side*.015);
  }
  for(let l of legs){let r=Math.sin(cycle+l.side*Math.PI*.5);l.hip.position.set(l.side*.081*B,.87,0);l.hip.rotation.set(r*.4*blend,0,0);l.knee.rotation.set(blend*Math.max(0,-r)*.57,0,0);l.ankle.quaternion.identity();}
 }
 const nearParts=root.children.slice(),distant=distantCast(cfg);root.add(distant);distant.visible=false;let near=true;function setNear(enabled){if(near===enabled)return;near=enabled;for(const o of nearParts)o.visible=enabled;distant.visible=!enabled;}update(0);return{root,poseRoot,update,setNear,role,name:cfg.name,eyes,body,head,arms,legs,distant};
}
// Optional expression layer mounted on the existing head bone, without
// changing the anatomical face mesh at rest or touching measured body motion.
// Iris caps rotate on the actual eye sphere; curved skin lids cover the sclera
// for momentary genuine occlusion rather than shrinking a cartoon eyeball.
let headVertexCount=0;
function installCastExpression(a){
 const cfg=C[a.role],mesh=a.head.parent?.parent,g=mesh?.geometry,p=g?.attributes?.position;
 if(!p||!a.eyes)return null;
 if(!headVertexCount){let h=makeHeadGeometry(T,cfg.skin);headVertexCount=h.attributes.position.count;h.dispose()}
 const count=144,start=headVertexCount-count*2;if(start<0||p.count<headVertexCount)return null;
 const original=Float32Array.from(p.array.slice(start*3,headVertexCount*3));
 const lids=[],seams=[],skin=new T.MeshStandardMaterial({color:new T.Color(cfg.skin).multiplyScalar(.87),roughness:.83,metalness:0,side:T.DoubleSide}),crease=new T.MeshStandardMaterial({color:new T.Color(cfg.skin).multiplyScalar(.52),roughness:.87,side:T.DoubleSide});
 installCastLocalLight(skin);installCastLocalLight(crease);
 const centres=[];
 for(let side of[0,1]){
  let xx=0,yy=0,zz=0;for(let j=0;j<24;j++){const o=(side*count+j)*3;xx+=original[o]/24;yy+=original[o+1]/24;zz+=original[o+2]/24}
  const c=new T.Vector3(xx,yy,zz-.01415-.00215);centres.push(c);
  let seamG=new T.BufferGeometry(),n=20,spos=new Float32Array((n+1)*6),six=[];
  for(let j=0;j<n;j++){let k=j*2;six.push(k,k+1,k+2,k+1,k+3,k+2)}seamG.setAttribute('position',new T.BufferAttribute(spos,3).setUsage(T.DynamicDrawUsage));seamG.setIndex(six);
  let seamMesh=new T.Mesh(seamG,crease);seamMesh.position.copy(a.head.position).negate();seamMesh.frustumCulled=false;seamMesh.visible=false;a.eyes.add(seamMesh);seams.push({mesh:seamMesh,c,n});
  for(let upper of[true,false]){
   const cols=20,rows=6,verts=new Float32Array((cols+1)*(rows+1)*3),ix=[];for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){let x=j*(cols+1)+i,b=x+cols+1;ix.push(x,b,x+1,x+1,b,b+1)}
   let lg=new T.BufferGeometry();lg.setAttribute('position',new T.BufferAttribute(verts,3).setUsage(T.DynamicDrawUsage));lg.setAttribute('skinScatter',new T.Float32BufferAttribute(new Float32Array(verts.length/3).fill(1),1));lg.setIndex(ix);
   let cap=new T.Mesh(lg,skin);cap.position.copy(a.head.position).negate();cap.frustumCulled=false;cap.visible=false;a.eyes.add(cap);lids.push({cap,c,upper,cols,rows});
  }
 }
 const vec=new T.Vector3(),euler=new T.Euler(),quat=new T.Quaternion();
 let closure=0,last=-1,gazeX=0,gazeY=0;
 function update(t,phase=0){
  const tm=t+phase+.31,period=3.9+phase*.29,cycle=((tm%period)+period)%period;
  closure=cycle>1.52&&cycle<1.70?Math.sin((cycle-1.52)/.18*Math.PI)**1.4:0;
  let event=Math.floor(tm/.84),u=tm/.84-event,blend=T.MathUtils.smoothstep(u,0,.18);
  function gx(i){return Math.sin((i+phase*7)*2.417)*.072}function gy(i){return Math.sin((i+phase*4)*1.663)*.046}
  gazeX=T.MathUtils.lerp(gx(event-1),gx(event),blend);gazeY=T.MathUtils.lerp(gy(event-1),gy(event),blend);
  quat.setFromEuler(euler.set(gazeY,gazeX,0,'YXZ'));
  for(let k=0;k<2;k++){const c=centres[k];for(let j=0;j<count;j++){let o=(k*count+j)*3;vec.fromArray(original,o).sub(c).applyQuaternion(quat).add(c);p.setXYZ(start+k*count+j,vec.x,vec.y,vec.z)}}
  p.addUpdateRange?.(start*3,2*count*3);p.needsUpdate=true;
  for(let l of lids){l.cap.visible=closure>.015;if(!l.cap.visible)continue;const pos=l.cap.geometry.attributes.position,R=.01525,{c,upper,cols,rows}=l;
   for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){let u=i/cols*2-1,curve=Math.sqrt(Math.max(0,1-u*u)),x=u*.0139,outer=(upper?.0090:-.0074)*curve,meeting=-.0008*curve,
    y=T.MathUtils.lerp(outer,T.MathUtils.lerp(outer,meeting,closure),j/rows),z=Math.sqrt(Math.max(.000001,R*R-x*x-y*y))+.0017;pos.setXYZ(j*(cols+1)+i,c.x+x,c.y+y,c.z+z)}
   pos.needsUpdate=true;l.cap.geometry.computeVertexNormals();
  }
  for(let l of seams){l.mesh.visible=closure>.90;if(!l.mesh.visible)continue;const pos=l.mesh.geometry.attributes.position,{c,n}=l,R=.01525;
   for(let j=0;j<=n;j++){let u=j/n*2-1,curve=Math.sqrt(Math.max(0,1-u*u)),x=u*.0137,y=-.0008*curve,z=Math.sqrt(Math.max(.000001,R*R-x*x-y*y))+.00195;for(let k=0;k<2;k++)pos.setXYZ(j*2+k,c.x+x,c.y+y+(k-.5)*.00048*curve,c.z+z)}
   pos.needsUpdate=true;l.mesh.geometry.computeVertexNormals();
  }
 }
 return {update,info:()=>({blink:closure,gazeX,gazeY,irisVertices:2*count})};
}
// OSM apron way 9916240902, as extracted in LofotenOSM. Keep every
// pose and camera on the actual rendered polygon, not fictional old offsets.
// Exactly the scenery.js transform + triangulation + 0.7m rendered surface.
const THETA=.22313345317671715,CO=Math.cos(THETA),SI=Math.sin(THETA);
const local=([x,z])=>[CO*x*.1-SI*z*.1,-SI*x*.1-CO*z*.1];
export function makeMappedApron(height){
 const faces=[];
 for(const[id,cls,sub,raw] of LofotenOSM.aeroway){
  if(String(id)!=='9916240902'||(sub||cls)!=='apron')continue;
  let rings=raw.map(r=>r.map(local)),flat=rings.flat();
  const tris=T.ShapeUtils.triangulateShape(rings[0].map(p=>new T.Vector2(...p)),rings.slice(1).map(r=>r.map(p=>new T.Vector2(...p))));
  for(const f of tris){let p=f.map(i=>flat[i]);if(p.some(q=>height(...q)<0||inAirfield(...q,-2)))continue;faces.push(p.map(([x,z])=>[x,height(x,z)+.7,z]))}
 }
 function at(x,z){let y=-Infinity;for(const[a,b,c]of faces){let x1=b[0]-a[0],z1=b[2]-a[2],x2=c[0]-a[0],z2=c[2]-a[2],d=x1*z2-z1*x2;if(Math.abs(d)<1e-8)continue;let tx=x-a[0],tz=z-a[2],u=(tx*z2-tz*x2)/d,v=(x1*tz-z1*tx)/d;if(u>=-1e-6&&v>=-1e-6&&u+v<=1+1e-6)y=Math.max(y,a[1]+u*(b[1]-a[1])+v*(c[1]-a[1]))}return y}
 return{at,faces,id:'9916240902'};
}
export const LOFOTEN_CAST_PLACES=Object.freeze([
 ['pilot',-100.4,-267.7,1.23],['instructor',-98.45,-266.60,1.30],['mechanic',-98.50,-259.00,1.1],['crew',-106.00,-258.95,.7],['traveler',-102.30,-268.60,1.37]
].map(Object.freeze));
export function makeAirportCast(A,{apron,places=LOFOTEN_CAST_PLACES,valid=()=>true}={}){
 if(!apron||!places.every(([,x,z])=>Number.isFinite(apron.at(x,z))&&valid(x,z)&&Math.abs(x)>A.padHalfWidth+15))throw new Error('Mapped apron placement unavailable');
 const root=new T.Group();root.name='Svolvær Helle mapped civilian apron cast';root.visible=false;
 const shadowMat=new T.ShaderMaterial({transparent:true,depthWrite:false,vertexShader:'varying vec2 uv0;void main(){uv0=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying vec2 uv0;void main(){vec2 p=(uv0-.5)*2.;float r=dot(p,p);gl_FragColor=vec4(.045,.052,.055,(1.-smoothstep(.08,1.,r))*.32);}'}),shadowGeo=new T.PlaneGeometry(.58,.54);
 let cast=places.map(([role,x,z,heading],i)=>{const y=apron.at(x,z)+.01;let a=makeNPC(role);const expression=installCastExpression(a),hairDetail=installHairDetail(a,C[role]);a.root.position.set(x,y,z);a.root.rotation.y=heading;root.add(a.root);let shadow=new T.Mesh(shadowGeo,shadowMat);shadow.rotation.x=-Math.PI/2;shadow.position.set(0,.002,.028);a.root.add(shadow);return{...a,x,z,y,heading,i,shadow,expression,hairDetail}});
 const grounding=createFootGrounding(root,cast,apron);
 function update(t,cameraPosition,quality='high',intro=true,story=null){
  setCastLight(intro&&!story);const dmax=quality==='low'?65:125,groundOn=grounding.info().enabled;
  for(let a of cast){let dx=cameraPosition.x-a.x,dz=cameraPosition.z-a.z;const dy=cameraPosition.y-(a.y+1);const dist2=dx*dx+dy*dy+dz*dz;a.root.visible=dist2<dmax*dmax;if(!a.root.visible){a.hairDetail?.set('low',1e6);continue;}a.hairDetail?.set(quality,Math.sqrt(dist2));a.setNear(dist2<(intro?8:quality==='low'?9:16)**2);let walk=!intro&&a.role==='crew',p=t*.3,xx=a.x+(walk?Math.sin(p)*2:0),zz=a.z+(walk?Math.cos(p)*1.5:0);if(!valid(xx,zz)||!Number.isFinite(apron.at(xx,zz))){xx=a.x;zz=a.z;}
   a.root.position.set(xx,apron.at(xx,zz)+.01,zz);a.root.rotation.y=intro?Math.atan2(dx,dz)+(a.role==='instructor'?.25:-.12):walk?Math.atan2(Math.cos(p)*2,-Math.sin(p)*1.5):a.heading;a.shadow.visible=!groundOn&&!a.distant.visible;if(!a.distant.visible){a.update(t,walk?'walk':(intro&&a.role==='instructor'&&!story?'wave':'idle'),a.i*.8);a.expression?.update(t,a.i*.8);a.shadow.position.x=a.poseRoot.position.x;a.shadow.position.z=.028+a.poseRoot.position.z;}}
  grounding.update();
 }
 return{root,cast,update,apronId:apron.id,grounding};
}
