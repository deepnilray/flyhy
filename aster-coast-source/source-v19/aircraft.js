import {analogNeedle} from '../src/core/instruments.js';
import*as T from'./vendor/three.module.min.js';import{pbrMaps}from'./textures.js';import{clamp}from'./world.js';import{makeHeadGeometry}from'./head_geometry.js';
const v=a=>new T.Vector3(...a);
function builder(group){const mesh=(g,m,p,s)=>{const o=new T.Mesh(g,m);if(p)o.position.set(...p);if(s)o.scale.set(...s);group.add(o);return o};const tube=(a,b,r,m)=>{let x=v(a),y=v(b),d=y.clone().sub(x),o=mesh(new T.CylinderGeometry(r,r,d.length(),10),m,x.clone().add(y).multiplyScalar(.5).toArray());o.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),d.normalize());return o};const sphere=(p,s,m)=>mesh(new T.SphereGeometry(1,26,16),m,p,s);return{mesh,tube,sphere}}
// Reduce static opaque draw calls by baking same-material parts to local mesh space.
function merge(group){let buckets=new Map();for(let o of[...group.children])if(o.isMesh&&!Array.isArray(o.material)&&!o.material.transparent){let k=o.material.uuid;if(!buckets.has(k))buckets.set(k,[]);buckets.get(k).push(o)}
let V=new T.Vector3,N=new T.Vector3,M=new T.Matrix3();for(let a of buckets.values()){if(a.length<2)continue;let mat=a[0].material,n=0,j=0;for(let o of a){n+=o.geometry.attributes.position.count;j+=o.geometry.index?.count||o.geometry.attributes.position.count}
let pos=new Float32Array(n*3),nor=new Float32Array(n*3),uv=new Float32Array(n*2),col=mat.vertexColors?new Float32Array(n*3):null,idx=n>65535?new Uint32Array(j):new Uint16Array(j),off=0,ix=0;
for(let o of a){o.updateMatrix();M.getNormalMatrix(o.matrix);let g=o.geometry,p=g.attributes.position,q=g.attributes.normal,u=g.attributes.uv,c=g.attributes.color;
for(let i=0;i<p.count;i++){V.fromBufferAttribute(p,i).applyMatrix4(o.matrix).toArray(pos,(off+i)*3);if(q)N.fromBufferAttribute(q,i).applyMatrix3(M).normalize().toArray(nor,(off+i)*3);else N.set(0,1,0).toArray(nor,(off+i)*3);uv[(off+i)*2]=u?u.getX(i):0;uv[(off+i)*2+1]=u?u.getY(i):0;if(col){col[(off+i)*3]=c?c.getX(i):1;col[(off+i)*3+1]=c?c.getY(i):1;col[(off+i)*3+2]=c?c.getZ(i):1}}
for(let i=0;i<(g.index?.count||p.count);i++)idx[ix++]=off+(g.index?g.index.getX(i):i);off+=p.count;group.remove(o);g.dispose()}
let g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(pos,3));g.setAttribute('normal',new T.BufferAttribute(nor,3));g.setAttribute('uv',new T.BufferAttribute(uv,2));if(col)g.setAttribute('color',new T.BufferAttribute(col,3));g.setIndex(new T.BufferAttribute(idx,1));g.computeBoundingSphere();group.add(new T.Mesh(g,mat))}}
// Tiny repeatable component PBR maps, shared per material kind (no per-object assets).
const componentCache=new Map(),AIR_WET={value:0};
function componentMaps(kind='plastic',strength=.20){
 if(!componentCache.has(kind)){
  const n=64,b=new Uint8Array(n*n*4),nr=new Uint8Array(n*n*4),r=new Uint8Array(n*n*4),he=new Float32Array(n*n);
  const byte=x=>Math.round(clamp(x,0,1)*255),hash=(x,y)=>{let k=Math.imul(x+13,374761393)^Math.imul(y+71,668265263);k=Math.imul(k^(k>>>13),1274126177);return((k^(k>>>16))>>>0)/4294967295};
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){let i=y*n+x,j=i*4,a=x/n,v=y/n,g=hash(x,y)-.5,w=Math.sin(a*Math.PI*2*6)*Math.sin(v*Math.PI*2*5),base=.97+.022*g,rough=.91+.065*g,h=.045*g;
   if(kind==='rubber'){let rib=Math.pow(Math.max(0,Math.cos(a*Math.PI*2*9)),15);base=.94-.055*rib+.025*g;rough=.94+.045*g;h=.06*g-.16*rib;}
   else if(kind==='cloth'){let weave=Math.sin(a*Math.PI*2*16)*Math.sin(v*Math.PI*2*16);base=.96+.028*weave+.019*g;rough=.955+.03*g;h=.045*weave+.04*g;}
   else if(kind==='leather'){base=.955+.04*g+.018*w;rough=.90+.065*g+.035*w;h=.11*g+.035*w;}
   else if(kind==='skin'){base=.985+.014*g+.009*w;rough=.94+.045*g;h=.025*g;}
   else if(kind==='hair'){let strand=Math.sin(a*Math.PI*2*18+v*5);base=.95+.045*strand+.02*g;rough=.91+.07*strand;h=.035*strand+.02*g;}
   else if(kind==='glass'){base=.992+.008*g;rough=.89+.07*w+.025*g;h=.008*w;}
   else if(kind==='exhaust'){base=.87+.04*g;rough=.57+.16*v+.05*g;h=.025*g;}
   else if(kind==='metal'){let brush=Math.sin(v*Math.PI*2*20);base=.965+.031*brush+.013*g;rough=.89+.08*g+.04*brush;h=.032*brush+.015*g;}
   if(kind==='exhaust'){let e=Math.exp(-(((v-.24)/.17)**2)),hot=Math.exp(-(((v-.58)/.2)**2));b.set([byte(base*(1-.24*e+.05*hot)),byte(base*(1-.13*e-.12*hot)),byte(base*(1+.05*e-.32*hot)),255],j);}else b.set([byte(base),byte(base),byte(base),255],j);r.set([byte(rough),byte(rough),byte(rough),255],j);he[i]=h;
  }
  const at=(x,y)=>he[((y+n)%n)*n+(x+n)%n];for(let y=0;y<n;y++)for(let x=0;x<n;x++){let dx=(at(x+1,y)-at(x-1,y))*1.1,dy=(at(x,y+1)-at(x,y-1))*1.1,l=Math.hypot(dx,dy,1);nr.set([byte(.5-.5*dx/l),byte(.5-.5*dy/l),byte(.5+.5/l),255],(y*n+x)*4);}
  function tex(buf,srgb=false){let t=new T.DataTexture(buf,n,n,T.RGBAFormat);t.colorSpace=srgb?T.SRGBColorSpace:T.NoColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.generateMipmaps=true;t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;t.needsUpdate=true;return t}
  componentCache.set(kind,{map:tex(b,true),normalMap:tex(nr),roughnessMap:tex(r)});
 }
 return {...componentCache.get(kind),normalScale:new T.Vector2(strength,strength)};
}
const std=(color,roughness=.5,metalness=0,rest={})=>new T.MeshStandardMaterial({color,roughness,metalness,...(!rest.map?componentMaps(metalness>.6?'metal':roughness>.85?'rubber':'plastic',.16):{}),...rest});
// Painted aluminium is dielectric. The atlas roughness (~.42-.56) multiplies
// this material factor, giving effective .35-.48; restrained clearcoat .05.
const varnish=(color,roughness=.67,strength=.23,rest={})=>{
 const m=new T.MeshPhysicalMaterial({color,roughness:clamp(.82+(roughness-.67)*.30,.78,.90),metalness:0,clearcoat:.05,clearcoatRoughness:.20,envMapIntensity:.78,...pbrMaps('paint',strength),...rest});
 m.onBeforeCompile=shader=>{shader.uniforms.uAirWet=AIR_WET;shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vAirLocal;').replace('#include <begin_vertex>','#include <begin_vertex>\nvAirLocal=position;');shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nuniform float uAirWet;varying vec3 vAirLocal;').replace('#include <map_fragment>','#include <map_fragment>\nfloat dirts=smoothstep(.10,.62,-vAirLocal.y)*(.72+.28*sin(vAirLocal.z*5.7+vAirLocal.x*2.1));diffuseColor.rgb*=1.-dirts*.18;').replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.72,dirts*.27);roughnessFactor*=mix(1.,.79,uAirWet);');};
 m.customProgramCacheKey=()=> 'flyhy-airframe-paint-v2';return m;
};
function headUV(g){let p=g.attributes.position,uv=[];for(let i=0;i<p.count;i++){let u=(Math.atan2(p.getZ(i),p.getX(i))+Math.PI)/(2*Math.PI),v=(p.getY(i)+.08)/.37;uv.push(u,v)}g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));return g;}
export function makeLandingBeamMap(){const n=64,a=new Uint8Array(n*n*4);for(let y=0;y<n;y++)for(let x=0;x<n;x++){let u=(x+.5-n/2)/(n/2),v=(y+.5-n/2)/(n/2),r=Math.hypot(u*.90,v*1.12),hot=Math.exp(-r*r*4.8),halo=.30*Math.exp(-r*r*1.9),fade=1-clamp((r-.77)/.23,0,1),b=Math.round(clamp((hot+halo)*fade,0,1)*255);a.set([b,b,b,255],(y*n+x)*4);}const t=new T.DataTexture(a,n,n,T.RGBAFormat);t.colorSpace=T.NoColorSpace;t.minFilter=T.LinearFilter;t.magFilter=T.LinearFilter;t.needsUpdate=true;return t;}
export function makePlane(){
 // Original civilian bush aircraft, strongly based on the geometry of a classic
 // four-seat high-wing taildragger, with an enclosed cabin, cantilevered tail,
 // braced wings and realistic proportions. Ground support points are untouched.
 const plane=new T.Group(),{mesh,tube,sphere}=builder(plane);
 const fineGroup=new T.Group(),fine=builder(fineGroup);plane.add(fineGroup);
 plane.name='Flyhy civilian utility taildragger';
 const white=varnish(0xf1ede1,.68,.14,{clearcoat:.23}),blue=varnish(0x18364a,.69,.16,{clearcoat:.27}),
  ochre=varnish(0xb67733,.70,.13),panel=std(0x444c4d,.74,.05),dark=std(0x20292d,.59,.08),
  steel=new T.MeshPhysicalMaterial({color:0x9da6ad,roughness:.46,metalness:1,anisotropy:.28,anisotropyRotation:1.57,...pbrMaps('metal',.19)}),chrome=new T.MeshPhysicalMaterial({color:0xc1c7c9,roughness:.14,metalness:1,anisotropy:.12,...componentMaps('metal',.08)}),
  rubber=std(0x181a1d,.91,0,componentMaps('rubber',.22)),
  glass=new T.MeshPhysicalMaterial({color:0x485f6d,roughness:.15,metalness:.03,clearcoat:.45,clearcoatRoughness:.11,envMapIntensity:1.35,transparent:true,opacity:.48,depthWrite:false,side:T.DoubleSide,...componentMaps('glass',.025)}),
  windowSeal=std(0x1c282b,.69,.05),heatPatina=std(0x88817c,.52,.91,componentMaps('exhaust',.09));
 // Fuselage sections: z, half-width, half-height, centre-y, roundness power.
 // Rounded rectangular cabin, then an elliptical tail boom and tapered cowling.
 const sections=[
 [-3.84,.205,.190,.13,1],[-3.71,.34,.34,.13,.91],[-3.51,.48,.45,.13,.81],
 [-3.21,.54,.49,.15,.76],[-2.86,.56,.51,.14,.76],[-2.48,.57,.53,.13,.76],
 [-2.17,.58,.58,.14,.76],[-1.93,.60,.66,.24,.70],
 [-1.72,.61,.79,.40,.68],[-1.47,.61,.88,.49,.62],[-1.21,.61,.90,.51,.57],
 [-.77,.62,.90,.51,.56],[-.20,.62,.89,.50,.56],[.35,.61,.86,.48,.58],
 [.82,.59,.81,.44,.62],[1.18,.53,.73,.39,.74],[1.65,.42,.58,.31,.89],
 [2.04,.34,.43,.25,1],[2.49,.27,.31,.20,1],[2.95,.20,.23,.15,1],
 [3.39,.13,.15,.10,1],[3.68,.085,.105,.085,1],[3.91,.027,.035,.085,1]];
 let N=48;
 const powSign=(x,p)=>Math.sign(x)*Math.pow(Math.abs(x),p);
 const sectionAt=z=>{let i=sections.findIndex(r=>r[0]>=z);i=clamp(i<0?sections.length-1:i,1,sections.length-1);
  const a=sections[i-1],b=sections[i],t=clamp((z-a[0])/(b[0]-a[0]),0,1);return a.map((x,j)=>x+(b[j]-x)*t)};
 const skin=(z,a,extra=0)=>{const [,x,y,cy,p]=sectionAt(z);return new T.Vector3(powSign(Math.cos(a),p)*(x+extra),cy+powSign(Math.sin(a),p)*(y+extra),z)};
 function surface(zs,as,mat,offset=0,skip=null){
  let pos=[],uv=[],ix=[],n=as.length;for(let j=0;j<zs.length;j++)for(let i=0;i<n;i++){
   skin(zs[j],as[i],offset).toArray(pos,pos.length);uv.push(i/(n-1),j/(zs.length-1))}
  for(let j=0;j<zs.length-1;j++)for(let i=0;i<n-1;i++){if(skip?.((zs[j]+zs[j+1])/2,(as[i]+as[i+1])/2))continue;let a=j*n+i,b=a+n;ix.push(a,a+1,b,a+1,b+1,b)}
  let g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(ix);g.computeVertexNormals();return mesh(g,mat);
 }
 const zs=sections.map(r=>r[0]);
 const holes=[[-2.04,-1.27,.315,Math.PI-.315]];
 for(let side of[1,-1])for(let [z0,z1,a0,a1] of [[-1.21,-.08,.23,.93],[.02,.78,.28,.89]])holes.push([z0,z1,side>0?a0:Math.PI-a1,side>0?a1:Math.PI-a0]);
 const uniq=a=>[...new Set(a)].sort((a,b)=>a-b);
 const cutZ=uniq([...zs,...holes.flatMap(h=>h.slice(0,2))]),cutA=uniq([...Array.from({length:N+1},(_,i)=>i/N*Math.PI*2),...holes.flatMap(h=>h.slice(2))]);
 surface(cutZ,cutA,white,0,(z,a)=>holes.some(h=>z>h[0]&&z<h[1]&&a>h[2]&&a<h[3]));
 // Dark lower fuselage and two restrained continuous, painted stripes.
 surface(zs,Array.from({length:23},(_,i)=>Math.PI+.25+i/22*(Math.PI-.50)),blue,.006);
 for(let side of[1,-1]){
  const a=side===1?0:Math.PI,sgn=side===1?1:-1;
  surface(zs,[a+sgn*(-.075),a+sgn*(-.022),a+sgn*.009].sort((a,b)=>a-b),ochre,.010);
  surface(zs,[a+sgn*.035,a+sgn*.074].sort((a,b)=>a-b),blue,.010);
 }
 // Spinner, oil-cooling scoop and dark annular intake below the propeller.
 function revolved(rows,mat){let p=[],u=[],ix=[],M=32;for(let j=0;j<rows.length;j++)for(let k=0;k<=M;k++){
  let a=k/M*Math.PI*2,[z,rx,ry,cy]=rows[j];p.push(Math.cos(a)*rx,cy+Math.sin(a)*ry,z);u.push(k/M,j/(rows.length-1))}
 for(let j=0;j<rows.length-1;j++)for(let k=0;k<M;k++){let a=j*(M+1)+k,b=a+M+1;ix.push(a,a+1,b,a+1,b+1,b)}
 let g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(u,2));g.setIndex(ix);g.computeVertexNormals();mesh(g,mat)}
 revolved([[-4.35,.015,.015,.13],[-4.29,.072,.072,.13],[-4.19,.148,.148,.13],[-4.05,.209,.209,.13],[-3.98,.219,.219,.13]],blue);
 for(let s of[-1,1]){let g=new T.SphereGeometry(1,18,10);mesh(g,dark,[s*.258,.065,-3.688],[.148,.133,.032]);
  mesh(new T.SphereGeometry(1,14,8),dark,[s*.43,-.12,-3.4],[.04,.038,.13]);}
 mesh(new T.SphereGeometry(1,18,10),dark,[0,-.255,-3.56],[.23,.075,.072]);
 mesh(new T.SphereGeometry(1,18,10),blue,[0,-.29,-3.38],[.25,.10,.22]);
 for(let s of[-1,1]){
  for(let j=0;j<5;j++){let z=-2.96+j*.13,p=skin(z,s>0?-.27:Math.PI+.27,.009);let vent=fine.mesh(new T.BoxGeometry(.013,.035,.075),dark,p.toArray());vent.rotation.y=s*.12;}
  tube([s*.47,-.29,-2.40],[s*.51,-.32,-2.80],.036,heatPatina);
 }
 // Windshield is a single curved, dark reflecting screen integrated into the
 // upper leading cabin, not a bubble canopy stuck on top. Side windows follow
 // the rounded cabin skin; a metal centre post and panel seams define the doors.
 const patch=(z0,z1,a0,a1,mat,extra=.014)=>surface(Array.from({length:13},(_,i)=>z0+(z1-z0)*i/12),Array.from({length:17},(_,i)=>a0+(a1-a0)*i/16),mat,extra);
 function framedWindow(z0,z1,a0,a1){
  const bz=.016,ba=.018;
  patch(z0-bz,z0+bz,a0-ba,a1+ba,windowSeal,.020);patch(z1-bz,z1+bz,a0-ba,a1+ba,windowSeal,.020);
  patch(z0,z1,a0-ba,a0+ba,windowSeal,.020);patch(z0,z1,a1-ba,a1+ba,windowSeal,.020);
  const w=patch(z0,z1,a0,a1,glass,.027);w.renderOrder=3;
 }
 framedWindow(-2.04,-1.27,.315,Math.PI-.315);
 // Narrow windshield split and genuine window frames.
 patch(-2.04,-1.27,Math.PI/2-.020,Math.PI/2+.020,white,.035);
 function sideWindow(s,z0,z1,lo,hi){
  const a0=s>0?lo:Math.PI-hi,a1=s>0?hi:Math.PI-lo;
  framedWindow(z0,z1,a0,a1);
 }
 // The openings contain real seat geometry and a seated generic civilian
 // pilot, not painted silhouettes. Glass gets a controlled environment spec.
 const upholstery=std(0x344047,.78,0,componentMaps('leather',.22)),seatEdge=std(0x202c32,.80,0),cabinFloor=std(0x30383a,.86,0);
 mesh(new T.BoxGeometry(1.06,.07,2.14),cabinFloor,[0,.12,-.22]);
 for(let s of[-1,1])for(let z of[-.58,.53]){
  sphere([s*.284,.43,z],[.225,.09,.30],upholstery);
  let q=sphere([s*.284,.69,z+.20],[.20,.32,.072],upholstery);q.rotation.x=-.12;
  sphere([s*.284,.96,z+.19],[.14,.15,.09],seatEdge);
 }
 let pilotHead=new T.Group();pilotHead.position.set(-.28,.86,-.52);pilotHead.rotation.y=Math.PI;plane.add(pilotHead);const pn=builder(pilotHead);
 sphere([-.28,.71,-.51],[.19,.28,.125],std(0x4c5b5c,.88,0,componentMaps('cloth',.20)));
 pn.mesh(headUV(makeHeadGeometry(T,0xb38364,{hair:0x292827,broad:.02,jaw:.06,nose:.12})),std(0xffffff,.55,0,{vertexColors:true,...componentMaps('skin',.10)}),null,[.83,.83,.83]);
 pn.sphere([0,.163,-.018],[.075,.073,.075],std(0x262628,.79,0,componentMaps('hair',.13)));
 const headset=std(0x252d30,.76,.08);
 for(let k of[-1,1])pn.sphere([k*.073,.108,-.015],[.019,.039,.032],headset);
 pn.mesh(new T.TubeGeometry(new T.CatmullRomCurve3([v([-.074,.113,-.015]),v([-.06,.20,-.015]),v([0,.219,-.015]),v([.06,.20,-.015]),v([.074,.113,-.015])]),14,.008,5,false),headset);
 merge(pilotHead);
 mesh(new T.BoxGeometry(1.04,.20,.25),dark,[0,.65,-1.50]);
  for(let s of[-1,1]){
  sideWindow(s,-1.21,-.08,.23,.93);sideWindow(s,.02,.78,.28,.89);
  const a=s>0?0:Math.PI,sg=s>0?1:-1;
  function seam(ps,r=.006,mat=panel){const curve=new T.CatmullRomCurve3(ps);fine.mesh(new T.TubeGeometry(curve,Math.max(8,ps.length*2),r,4,false),mat)}
  for(let z of[-1.27,-.03,.84])seam(Array.from({length:20},(_,i)=>skin(z,a+sg*(-.65+i/19*1.69),.010)));
  seam(Array.from({length:21},(_,i)=>skin(-1.27+i/20*2.11,a+sg*(-.65),.01)));
  const p=skin(-.24,a+sg*.07,.022);let handle=fine.mesh(new T.BoxGeometry(.029,.025,.133),steel,p.toArray());handle.rotation.y=s*.12;
  for(let z of[-.98,-.31,.27]){const p=skin(z,a+sg*(-.62),.022);fine.mesh(new T.IcosahedronGeometry(1,0),steel,p.toArray(),[.014,.012,.022])}
  // Fine removable cowl section seam, weathering restrained.
  for(let z of[-2.22,1.42,2.72]){if(s<0)continue;let ring=new T.CatmullRomCurve3(Array.from({length:49},(_,i)=>skin(z,i/48*Math.PI*2,.010)),true);fine.mesh(new T.TubeGeometry(ring,48,.004,4,true),panel)}
 }
 // Flush cowl rivet heads and static inspection panels, close-range only.
 for(let z of[-2.22,2.72])for(let j=0;j<24;j++)fine.mesh(new T.IcosahedronGeometry(1,0),steel,skin(z,j/24*Math.PI*2,.015).toArray(),[.008,.008,.008]);
 for(let side of[-1,1])for(let j=0;j<10;j++){const a=side>0?-.35:Math.PI+.35,p=skin(-.04+j*.30,a,.012);fine.mesh(new T.IcosahedronGeometry(1,0),steel,p.toArray(),[.007,.007,.007])}
 // High wing: actual NACA-derived smooth airfoil, modest dihedral, broad centre
 // chord and rounded tips at 10.7 m span; a little taper toward each end.
 const rows=[[-5.34,1.57,-.96,.22,.115],[-5.20,1.58,-1.13,.75,.115],[-4.96,1.58,-1.23,1.26,.117],[-4.47,1.56,-1.31,1.52,.118],[-3.55,1.52,-1.38,1.62,.119],[-2.30,1.47,-1.44,1.68,.120],[-.64,1.39,-1.47,1.73,.122],[0,1.39,-1.47,1.73,.122],[.64,1.39,-1.47,1.73,.122],[2.30,1.47,-1.44,1.68,.120],[3.55,1.52,-1.38,1.62,.119],[4.47,1.56,-1.31,1.52,.118],[4.96,1.58,-1.23,1.26,.117],[5.20,1.58,-1.13,.75,.115],[5.34,1.57,-.96,.22,.115]];
 const thickness=(t,th,ch)=>5*th*(.2969*Math.sqrt(t)-.126*t-.3516*t*t+.2843*t**3-.1036*t**4)*ch;
 const camber=(t,ch)=>.025*4*t*(1-t)*ch;
 function wing(rs,mat,tail=false,t0=0,t1=1,owner=plane){let p=[],uv=[],co=[],ix=[],P=36;for(let j=0;j<rs.length;j++){
  let[x,y,z,ch,th]=rs[j];for(let k=0;k<P;k++){let a=k/P*Math.PI*2,t=t0+(t1-t0)*(1-Math.cos(a))/2;
   p.push(x,y+camber(t,ch)+(k<P/2?1:-1)*thickness(t,th,ch),z+t*ch);uv.push(j/(rs.length-1),k/P);
   let c=new T.Color(tail?(Math.abs(x)>1.68?0x223b4b:0xf1ede1):(Math.abs(x)>4.97?0x193c50:0xf1ede1));co.push(c.r,c.g,c.b)}}
  for(let j=0;j<rs.length-1;j++)for(let k=0;k<P;k++){let a=j*P+k,b=j*P+(k+1)%P;ix.push(a,b,a+P,b,b+P,a+P)}
  for(let k=1;k<P-1;k++){ix.push(0,k+1,k);let a=(rs.length-1)*P;ix.push(a,a+k,a+k+1)}
  let g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setAttribute('color',new T.Float32BufferAttribute(co,3));g.setIndex(ix);g.computeVertexNormals();let obj=new T.Mesh(g,mat);owner.add(obj);return obj;
 }
 const wingMat=varnish(0xffffff,.74,.13,{vertexColors:true,side:T.DoubleSide,clearcoat:.18});
 const ailerons=[];
 wing(rows.slice(5,10),wingMat);wing(rows.slice(0,3),wingMat);wing(rows.slice(12),wingMat);
 function hinge(rs,sgn,mat,tail=false,t=.74){
  wing(rs,mat,tail,0,t);
  const group=new T.Group();const mid=rs[(rs.length/2)|0],y=mid[1]+camber(t,mid[3]),z=mid[2]+t*mid[3];
  group.position.set(0,y,z);const q=wing(rs,mat,tail,t,1,group);q.geometry.translate(0,-y,-z);plane.add(group);ailerons.push({group,sgn,tail});
 }
 hinge(rows.slice(2,6),-1,wingMat);hinge(rows.slice(9,13),1,wingMat);
 const tr=[[-1.95,.16,3.01,.52,.10],[-1.73,.16,2.75,.80,.10],[-.55,.15,2.40,1.08,.10],[0,.15,2.39,1.10,.10],[.55,.15,2.40,1.08,.10],[1.73,.16,2.75,.80,.10],[1.95,.16,3.01,.52,.10]];hinge(tr,-1,wingMat,true,.68);
 function wp(x,t,rs=rows){let i=rs.findIndex(r=>r[0]>=x);i=clamp(i<0?rs.length-1:i,1,rs.length-1);let a=rs[i-1],b=rs[i],u=(x-a[0])/(b[0]-a[0]),r=a.map((v,i)=>v+(b[i]-v)*u);return new T.Vector3(x,r[1]+camber(t,r[3])+thickness(t,r[4],r[3])+.009,r[2]+t*r[3]);}
 for(let s of[-1,1]){
  // Slender lift struts have an oval airfoil-like cross-section rather than tubes.
  const a=[s*.48,-.28,-.61],b=[s*3.05,1.42,-.69];const str=tube(a,b,.047,white);str.scale.x=1.55;str.scale.z=.78;
  tube([s*.52,-.24,-.58],[s*.80,.03,-.63],.035,panel);
  let seam=new T.CatmullRomCurve3(Array.from({length:26},(_,i)=>wp(s*(.70+i/25*4.18),.74)));
  fine.mesh(new T.TubeGeometry(seam,44,.007,4,false),panel);
  for(let x of[.98,2.56,4.86]){let c=new T.CatmullRomCurve3(Array.from({length:9},(_,i)=>wp(s*x,.72+i/8*.28)));fine.mesh(new T.TubeGeometry(c,13,.006,4,false),panel);}
  let tailSeam=new T.CatmullRomCurve3(Array.from({length:14},(_,i)=>wp(s*(.35+i/13*1.49),.66,tr)));fine.mesh(new T.TubeGeometry(tailSeam,18,.006,4,false),panel);
  let p=wp(s*1.45,.32);fine.mesh(new T.CylinderGeometry(.065,.065,.017,16),steel,p.toArray());
 }
 // Proper swept, thickness-tapering dorsal fin and separate rudder seam.
 const finRows=[[.08,0,1.62,2.29,.10],[.31,0,2.08,1.73,.105],[.65,0,2.37,1.28,.095],[1.04,0,2.57,1.02,.085],[1.45,0,2.75,.79,.072],[1.77,0,2.87,.57,.048],[1.86,0,2.99,.34,.025]];
 // wing() generates airfoils along x; rotate that same geometry 90 degrees
 // around z for the vertical stabilizer. Its chord remains aligned fore-aft.
 const fin=wing(finRows,white);fin.rotation.z=Math.PI/2;
 let rud=new T.CatmullRomCurve3([v([.06,.16,3.55]),v([.07,.65,3.32]),v([.06,1.16,3.35]),v([.04,1.77,3.34])]);fine.mesh(new T.TubeGeometry(rud,20,.009,4,false),panel);
 // Navigation lamps and fixed meaningful landing lens located in wing leading edge.
 const navLamps=[],wheels=[],suspension=[];
 for(let s of[-1,1]){
  const nav=new T.MeshStandardMaterial({color:s<0?0xd93632:0x298658,roughness:.25,emissive:s<0?0xec2820:0x12a84b,emissiveIntensity:.85});
  sphere([s*5.29,1.59,-.88],[.049,.041,.10],nav);navLamps.push(nav);
 }
 const tailLamp=new T.MeshStandardMaterial({color:0xfffbef,roughness:.28,emissive:0xffeed7,emissiveIntensity:.72});sphere([0,.15,3.89],[.031,.035,.057],tailLamp);
 const beacon=new T.MeshStandardMaterial({color:0xd52329,roughness:.35,emissive:0xef2414,emissiveIntensity:.08});sphere([0,1.89,3.17],[.042,.041,.064],beacon);
 const landingLens=sphere([-2.0,1.48,-1.426],[.115,.064,.026],new T.MeshStandardMaterial({color:0xc7c1ab,roughness:.08,emissive:0xffead1,emissiveIntensity:0,...componentMaps('glass',.04)}));
 // Actual wheel centres, radii, ground support are retained verbatim from flight.js.
 const hub=std(0x80898d,.38,.78),tread=std(0x0c1013,.94,0,componentMaps('rubber',.24)),brake=std(0x464d52,.68,.58);
 function wheel(pos,r,width,tail=false){const g=new T.Group();g.position.set(...pos);plane.add(g);const b=builder(g),n=tail?22:40,w=width/2;
  let profile=[[0,-w*.64],[r*.48,-w*.70],[r*.75,-w*.84],[r*.93,-w*.75],[r,-w*.40],[r,w*.40],[r*.93,w*.75],[r*.75,w*.84],[r*.48,w*.70],[0,w*.64]].map(([x,y])=>new T.Vector2(x,y));
  let t=b.mesh(new T.LatheGeometry(profile,n),rubber);t.rotation.z=Math.PI/2;
  for(let s of[-1,1]){let c=b.mesh(new T.CylinderGeometry(r*.55,r*.55,.015,n),hub,[s*w*.75,0,0]);c.rotation.z=Math.PI/2;
   c=b.mesh(new T.CylinderGeometry(r*.31,r*.31,.018,n),brake,[s*w*.86,0,0]);c.rotation.z=Math.PI/2;
   c=b.mesh(new T.CylinderGeometry(r*.15,r*.15,.023,14),chrome,[s*w*.96,0,0]);c.rotation.z=Math.PI/2;}
  const bolts=new T.Group();g.add(bolts);const bb=builder(bolts);if(!tail)for(let s of[-1,1])for(let k=0;k<6;k++){let a=k*Math.PI/3;bb.mesh(new T.IcosahedronGeometry(1,0),chrome,[s*(w*.96+.010),Math.cos(a)*r*.36,Math.sin(a)*r*.36],[.008,.011,.011])}
  if(!tail)for(let a of[-w*.32,w*.32]){let q=b.mesh(new T.TorusGeometry(r*.985,.004,4,n),tread,[a,0,0]);q.rotation.y=Math.PI/2}
  merge(g);merge(bolts);wheels.push({group:g,r,bolts});return g;
 }
 for(let s of[-1,1]){
  let a=[s*.41,-.32,-.60],b=[s*.89,-.96,-.50];let strut=tube(a,b,.071,white);strut.scale.z=.68;
  const boot=tube([s*.71,-.72,-.53],[s*.80,-.86,-.516],.052,dark);const bootGroup=new T.Group();plane.add(bootGroup);bootGroup.add(boot);suspension.push(boot);
  tube([s*.71,-.72,-.53],[s*.89,-1,-.5],.036,steel);
  tube([s*.42,-.33,-.24],[s*.88,-.95,-.5],.024,steel);
  tube([s*.89,-1,-.5],[s*.97,-1,-.5],.042,chrome);wheel([s*.89,-1,-.5],.255,.155);
 }
 tube([0,-.014,3.19],[0,-.345,3.32],.039,steel);wheel([0,-.4,3.32],.115,.073,true);
 // Registration on both rear fuselage sides. Text maps share one small atlas.
 let cv=document.createElement('canvas');cv.width=512;cv.height=96;let c=cv.getContext('2d');c.textAlign='center';c.textBaseline='middle';c.font='bold 70px sans-serif';c.fillStyle='#193c50';c.fillText('LN-FHY',256,48);const tex=new T.CanvasTexture(cv);tex.colorSpace=T.SRGBColorSpace;
 for(let side of[-1,1]){let pos=[],uv=[],ix=[],N=14,M=6;for(let j=0;j<=N;j++)for(let k=0;k<=M;k++){
   let z=1.35+j/N*1.22,a=.20+k/M*.31,p=skin(z,side>0?a:Math.PI-a,.019);p.toArray(pos,pos.length);uv.push(side<0?j/N:1-j/N,k/M)
  }for(let j=0;j<N;j++)for(let k=0;k<M;k++){let i=j*(M+1)+k,b=i+M+1;ix.push(i,b,i+1,i+1,b,b+1)}
  let geom=new T.BufferGeometry();geom.setAttribute('position',new T.Float32BufferAttribute(pos,3));geom.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geom.setIndex(ix);geom.computeVertexNormals();
  let q=mesh(geom,new T.MeshStandardMaterial({map:tex,roughness:.72,metalness:0,transparent:true,depthWrite:false,side:T.DoubleSide}));q.renderOrder=2;
 }
 // Propeller: visible tapered twisted blades at idle, motion integration at rpm.
 const propeller=new T.Group();propeller.position.set(0,.13,-4.018);plane.add(propeller);
 let pp=[],pc=[],pu=[],ix=[],P=14,br=[[.11,.071,.47],[.22,.105,.37],[.44,.134,.26],[.68,.133,.17],[.88,.115,.11],[1.12,.084,.06],[1.29,.045,.03],[1.32,.010,.02]];
 for(let j=0;j<br.length;j++){let[r,w,tw]=br[j];for(let k=0;k<P;k++){let a=k/P*Math.PI*2,x=Math.cos(a)*w,z=Math.sin(a)*w*.17;pp.push(x*Math.cos(tw)-z*Math.sin(tw),r,z*Math.cos(tw)+x*Math.sin(tw));let c=new T.Color(r>1.20?0xf2eee1:r>1.13?0xb67733:0x30383e);pc.push(c.r,c.g,c.b);pu.push(k/P,j/(br.length-1))}}
 for(let j=0;j<br.length-1;j++)for(let k=0;k<P;k++){let a=j*P+k,b=j*P+(k+1)%P;ix.push(a,b,a+P,b,b+P,a+P)}
 let pg=new T.BufferGeometry();pg.setAttribute('position',new T.Float32BufferAttribute(pp,3));pg.setAttribute('color',new T.Float32BufferAttribute(pc,3));pg.setAttribute('uv',new T.Float32BufferAttribute(pu,2));pg.setIndex(ix);pg.computeVertexNormals();let pm=new T.MeshStandardMaterial({vertexColors:true,roughness:.43,side:T.DoubleSide,...componentMaps('plastic',.10)});
 for(let j=0;j<2;j++){const q=new T.Mesh(pg,pm);q.rotation.z=j*Math.PI;propeller.add(q)}
 const rotor=makeRotor();rotor.position.copy(propeller.position);rotor.position.z-=.005;plane.add(rotor);
 Object.assign(rotor.userData,{wheels,propeller,beacon,navLamps,suspension,pilotHead,ailerons,detailTier:'near'});propeller.visible=false;
 merge(fineGroup);merge(plane);
 // Distant silhouette uses the same proportions and real wing shape (only
 // simpler material), plus wheel/contact geometry: no rectangular toy wing.
 const farModel=new T.Group();farModel.name='Far utility taildragger';const far=builder(farModel);
 far.sphere([0,.08,-1.15],[.57,.52,2.64],white);
 far.sphere([0,.58,-.26],[.58,.74,1.52],blue);
 far.sphere([0,.14,1.79],[.36,.34,1.91],white);
 // Share immutable wing and fin geometry with a distinct far object.
 wing(rows,wingMat,false,0,1,farModel);wing(tr,wingMat,true,0,1,farModel);
 far.mesh(new T.BoxGeometry(.095,1.36,.67),white,[0,.91,3.13]);
 for(let s of[-1,1]){far.tube([s*.42,-.32,-.6],[s*.89,-1,-.5],.045,white);far.tube([s*.48,-.28,-.61],[s*3.05,1.42,-.69],.036,white);far.sphere([s*.89,-1,-.5],[.073,.255,.255],dark)}
 far.sphere([0,-.4,3.32],[.04,.115,.115],dark);
 // Merging must not dispose geometry shared with the detailed model.
 plane.add(farModel);farModel.visible=false;let savedVisibility=null;
 function setDetail(q='high',dist=12){let tier=dist>(q==='low'?46:83)?'far':dist>(q==='low'?20:37)?'medium':'near';rotor.userData.detailTier=tier;
  if(tier==='far'){if(!savedVisibility)savedVisibility=plane.children.filter(c=>c!==farModel).map(c=>[c,c.visible]);for(let[c]of savedVisibility)c.visible=false;farModel.visible=true;return;}
  if(savedVisibility){for(const[c,v]of savedVisibility)c.visible=v;savedVisibility=null}farModel.visible=false;fineGroup.visible=tier==='near';
 }
 function setWeather(wet=0){AIR_WET.value=clamp(Number(wet)||0,0,1)}
 return {plane,propeller,disk:rotor,landingLens,landingLightOffset:[-2.0,1.48,-1.426],setDetail,setWeather};
}
function makeRotor(){
 // Analytically integrated blade shutter coverage, with a visibly rotating soft streak
 // at a separate alias-safe display phase. Real phase drives the remaining flicker.
 let mat=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,
 uniforms:{rpm:{value:2120},displayPhase:{value:0},phase:{value:0}},
 vertexShader:'varying vec2 vUV;void main(){vUV=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:`varying vec2 vUV;uniform float rpm,displayPhase,phase;void main(){
 vec2 p=2.*vUV-1.;float r=length(p);if(r>1.||r<.12)discard;
 float a=atan(p.y,p.x),rel=a-displayPhase;
 float sweep=smoothstep(0.,1.,rpm/3000.)*.66+.25;
 float arc=pow(max(0.,cos(2.*rel)),mix(7.,2.0,sweep));
 float back=pow(max(0.,cos(2.*(rel+.75))),4.);
 float radial=smoothstep(.12,.27,r)*(1.-smoothstep(.95,1.,r));
 float tips=smoothstep(.84,.91,r)*(1.-smoothstep(.94,.99,r));
 float f=.035+.028*cos(2.*(a-phase));
 float blur=smoothstep(500.,2800.,rpm);float opacity=radial*(.020+.23*arc*(1.-.32*blur)+.036*back+f*.44)+tips*(.024+.079*arc);
 vec3 color=mix(vec3(.038,.046,.050),vec3(.30,.32,.31),tips*.40);
 gl_FragColor=vec4(color,clamp(opacity*smoothstep(60.,800.,rpm),0.,.32));
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`});
 let m=new T.Mesh(new T.CircleGeometry(1.38,64),mat);m.renderOrder=3;return m
}
export function updateRotor(rotor,f,dt){let u=rotor.material.uniforms;u.rpm.value=f.rpm;u.phase.value=f.propPhase;u.displayPhase.value=(u.displayPhase.value+dt*(3.8+f.rpm*.0024))%(2*Math.PI);
if(rotor.userData.beacon)rotor.userData.beacon.emissiveIntensity=f.rpm>100?(Math.pow(Math.max(0,Math.cos((f.time||0)*6.0)),18)*1.7+.08):.025;
const wheeled=['parked','taxi','takeoff','landed'].includes(f.phase);for(let w of rotor.userData.wheels||[]){if(wheeled&&dt>0)w.group.rotation.x=(w.group.rotation.x-f.speed*dt/w.r)%(2*Math.PI);if(w.bolts)w.bolts.visible=rotor.userData.detailTier==='near'&&(!wheeled||f.speed<13);}
if(rotor.userData.pilotHead){let h=rotor.userData.pilotHead;h.rotation.y=Math.PI+clamp(f.controlRoll||0,-1,1)*.11+.023*Math.sin((f.time||0)*.63);h.rotation.z=.018*Math.sin((f.time||0)*1.4);}
for(const a of rotor.userData.ailerons||[]){const target=a.tail?clamp(f.controlPitch||0,-1,1)*.24:a.sgn*clamp(f.controlRoll||0,-1,1)*.25;a.group.rotation.x+=(target-a.group.rotation.x)*Math.min(1,Math.max(0,dt)*13)}
for(const boot of rotor.userData.suspension||[]){let target=wheeled?.85:1;boot.scale.y+= (target-boot.scale.y)*Math.min(1,Math.max(0,dt)*8);}
if(rotor.userData.propeller){rotor.userData.propeller.visible=f.rpm<550;rotor.visible=f.rpm>=550}}

export function makeCockpit(){let group=new T.Group(),{mesh,tube,sphere}=builder(group),dark=std(0x253038,.83,.10,pbrMaps('metal',.08)),trim=std(0x697780,.45,.55),cream=new T.MeshBasicMaterial({color:0xf0dec2}),red=varnish(0xf1ede1,.68,.14),black=new T.MeshBasicMaterial({color:0x111a20});sphere([0,.56,-2.47],[.43,.22,1.39],red);// Rounded instrument console and anti-glare brow, no false flat black rectangle.
 const shape=new T.Shape();shape.moveTo(-.45,-.25);shape.quadraticCurveTo(-.50,-.25,-.50,-.19);shape.lineTo(-.50,.17);shape.quadraticCurveTo(-.50,.245,-.42,.25);shape.lineTo(.42,.25);shape.quadraticCurveTo(.50,.245,.50,.17);shape.lineTo(.50,-.19);shape.quadraticCurveTo(.50,-.25,.45,-.25);shape.closePath();
 mesh(new T.ExtrudeGeometry(shape,{depth:.10,bevelEnabled:true,bevelThickness:.015,bevelSize:.015,bevelSegments:2,curveSegments:8}),dark,[0,.73,-1.035]);
 sphere([0,.985,-1.10],[.51,.048,.16],dark);
 const bez=std(0x0c1319,.8);mesh(new T.BoxGeometry(.75,.162,.013),bez,[0,.59,-.913]);
 for(let s of[-1,1])for(let y of[.53,.93]){const screw=mesh(new T.CylinderGeometry(.014,.014,.007,12),trim,[s*.46,y,-.898]);screw.rotation.x=Math.PI/2;mesh(new T.BoxGeometry(.016,.0025,.002),bez,[s*.46,y,-.892]);}
 // Sidewall structure, vents and throttle/radio knobs stay within cockpit.
 for(let s of[-1,1]){mesh(new T.BoxGeometry(.09,.30,.96),dark,[s*.49,.49,-.48]);mesh(new T.BoxGeometry(.083,.09,.43),trim,[s*.435,.47,-.36]);for(let j=0;j<3;j++){let knob=mesh(new T.CylinderGeometry(.020,.020,.022,12),black,[s*.415,.65+j*.048,-.901]);knob.rotation.x=Math.PI/2;}}for(let s of[-1,1]){tube([s*.43,.81,-1.10],[s*.41,1.38,-.49],.014,trim);tube([s*.45,.81,-1.1],[s*.55,.54,.23],.02,dark)}let arch=new T.CatmullRomCurve3([new T.Vector3(-.41,1.38,-.49),new T.Vector3(-.21,1.50,-.50),new T.Vector3(0,1.54,-.50),new T.Vector3(.21,1.50,-.50),new T.Vector3(.41,1.38,-.49)]);mesh(new T.TubeGeometry(arch,32,.013,6,false),trim);
 // Original transparent windscreen with physical sky reflection, no refraction pass.
 const windshield=new T.BufferGeometry(),wp=[],wi=[];for(let j=0;j<=12;j++){let u=j/12;for(let i=0;i<=16;i++){let t=i/16,x=(t-.5)*(.86-.04*u),y=.81+u*(.60+.13*Math.sin(t*Math.PI)),z=-1.1+.61*u;wp.push(x,y,z);}}for(let j=0;j<12;j++)for(let i=0;i<16;i++){let a=j*17+i,b=a+17;wi.push(a,a+1,b,a+1,b+1,b);}windshield.setAttribute('position',new T.Float32BufferAttribute(wp,3));windshield.setIndex(wi);let wu=[];for(let j=0;j<=12;j++)for(let i=0;i<=16;i++)wu.push(i/16,j/12);windshield.setAttribute('uv',new T.Float32BufferAttribute(wu,2));windshield.computeVertexNormals();const wind=mesh(windshield,new T.MeshPhysicalMaterial({color:0xa6c0cc,roughness:.07,metalness:0,clearcoat:.05,clearcoatRoughness:.16,transparent:true,opacity:.065,depthWrite:false,side:T.DoubleSide,envMapIntensity:.7,...componentMaps('glass',.025)}));wind.renderOrder=5;
 
// Original cockpit construction detail. Layered recessed gauge hardware,
// seat/sidewall padding and trim follow the existing AC-07 geometry; keep the
// sightline and all original instrument faces/needle pivots untouched.
const detail=new T.Group();detail.name='AC07 interior detailing';const db=builder(detail);
const padded=std(0x343532,.90,0,componentMaps('leather',.20));
for(let side of [-1,1]){
 // Sidewall leather panel and rounded sill terminate at the actual A pillar.
 db.mesh(new T.BoxGeometry(.025,.22,.66),padded,[side*.435,.60,-.43]);
 db.tube([side*.432,.721,-.74],[side*.432,.721,-.10],.012,padded);
 db.tube([side*.425,.828,-1.08],[side*.405,1.375,-.49],.009,dark);
 // Low side seat bolster and seam stay below the window and the pilot eye.
 db.mesh(new T.CapsuleGeometry(.042,.37,3,8),padded,[side*.36,.31,-.15]).rotation.x=Math.PI/2;
 db.tube([side*.357,.354,-.34],[side*.357,.354,.04],.006,trim);
 for(let y of [.55,.90]){const screw=db.mesh(new T.CylinderGeometry(.009,.009,.004,10),trim,[side*.405,y,-.895]);screw.rotation.x=Math.PI/2;}
}
// Behind the existing rim: concentric lip, lower bezel recess and two
// restrained attachment screws. No opaque geometry crosses the glass dial.
for(let x of [-.30,0,.30]){
 db.mesh(new T.TorusGeometry(.109,.0035,5,32),dark,[x,.83,-.914]);
 for(let a of [Math.PI*1.25,Math.PI*1.75]){
  const screw=db.mesh(new T.CylinderGeometry(.005,.005,.003,8),trim,[x+Math.cos(a)*.121,.83+Math.sin(a)*.121,-.897]);screw.rotation.x=Math.PI/2;
 }
}
// Upper trim follows the existing canopy arch; it does not create a new
// projection into the windscreen. Main arch and windshield stay unchanged.
const innerArch=new T.CatmullRomCurve3([new T.Vector3(-.405,1.378,-.482),new T.Vector3(-.21,1.494,-.492),new T.Vector3(0,1.534,-.492),new T.Vector3(.21,1.494,-.492),new T.Vector3(.405,1.378,-.482)]);
db.mesh(new T.TubeGeometry(innerArch,24,.006,5,false),dark);
// Two small usable-state indicators in the unused strip between gauges and
// the existing electronic readout. No new flight controls or opaque dials.
// Physical flap slider follows actual flap position; trim wheel follows the
// current trim state. Both sit wholly below the three gauge faces.
const switchBase=std(0x151e20,.86),switchMetal=trim,switchIvory=cream;
const flapX=-.19,flapY=.695;
db.mesh(new T.BoxGeometry(.122,.025,.011),switchBase,[flapX,flapY,-.909]);
db.mesh(new T.BoxGeometry(.092,.003,.003),switchMetal,[flapX,flapY,-.901]);
for(let dx of [-.045,0,.045])db.mesh(new T.BoxGeometry(.002,.008,.003),switchIvory,[flapX+dx,flapY-.008,-.900]);
const flapIndicator=new T.Group();flapIndicator.name='AC07 actual flap position';const fb=builder(flapIndicator);fb.mesh(new T.BoxGeometry(.011,.009,.023),switchMetal);fb.mesh(new T.BoxGeometry(.017,.015,.009),switchIvory,[0,0,.013]);flapIndicator.position.set(flapX-.044,flapY,-.897);detail.add(flapIndicator);
const trimX=.218,trimY=.695;
db.mesh(new T.TorusGeometry(.018,.003,5,24),switchMetal,[trimX,trimY,-.902]);
const trimIndicator=new T.Group();trimIndicator.name='AC07 actual trim position';const tb=builder(trimIndicator);tb.mesh(new T.CylinderGeometry(.014,.014,.012,12),switchBase).rotation.x=Math.PI/2;tb.mesh(new T.BoxGeometry(.003,.011,.003),switchIvory,[0,.006,.008]);trimIndicator.position.set(trimX,trimY,-.896);detail.add(trimIndicator);
// The status-panel fasteners are outside its visible 0.74m face.
for(const side of [-1,1]){const screw=db.mesh(new T.CylinderGeometry(.006,.006,.003,10),trim,[side*.386,.59,-.897]);screw.rotation.x=Math.PI/2;}
merge(detail);group.add(detail);
let rotor=makeRotor();rotor.position.set(0,.20,-4.06);group.add(rotor);
let control=new T.Group(),cb=builder(control),sleeve=std(0x39413d,.94,0,componentMaps('cloth',.24)),cuff=std(0x282e2c,.94,0,componentMaps('cloth',.23)),hand=std(0x454843,.56,0,componentMaps('leather',.25)),grip=std(0x232b30,.76,0,componentMaps('rubber',.20));
cb.tube([0,.37,-.43],[0,.64,-.50],.035,grip);cb.tube([-.20,.64,-.50],[.20,.64,-.50],.027,grip);
// Compact leather flight gloves: palm remains behind grip, closed fingers wrap
// its actual circumference. Sleeves cover the wrist; no exposed detached digits.
for(let side of[-1,1]){
 const wrist=[side*.165,.626,-.437],elbow=[side*.36,.34,.12];
 cb.tube(elbow,wrist,.043,sleeve);cb.sphere(wrist,[.042,.039,.036],cuff);
 cb.sphere([side*.153,.646,-.459],[.049,.031,.045],hand);
 for(let j=0;j<4;j++){
  let x=side*(.122+j*.019),pts=[];
  for(let k=0;k<=8;k++){let a=(.15+k/8*2.58);pts.push(new T.Vector3(x,.64+.036*Math.sin(a),-.50+.036*Math.cos(a)))}
  cb.mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts),10,.011,6,false),hand);
  cb.sphere(pts.at(-1).toArray(),[.011,.011,.011],hand);
 }
 let thumb=new T.CatmullRomCurve3([v([side*.114,.638,-.442]),v([side*.103,.627,-.471]),v([side*.113,.609,-.494]),v([side*.124,.609,-.51])]);cb.mesh(new T.TubeGeometry(thumb,10,.015,7,false),hand);
}
merge(control);
group.add(control);
let needles=[];function gauge(x,y,r,label){let z=-.915;mesh(new T.TorusGeometry(r,.011,8,40),trim,[x,y,z]);mesh(new T.CircleGeometry(r-.008,40),black,[x,y,z+.002]);let c=document.createElement('canvas');c.width=c.height=192;let d=c.getContext('2d');d.scale(1.5,1.5);d.fillStyle='#e8e2cf';d.strokeStyle='#ddddc9';d.lineWidth=1.5;d.textAlign='center';d.font='bold 11px Arial';d.fillText(label==='ALT'?'ALT kft':label,64,89);for(let j=0;j<=12;j++){let a=-Math.PI*.75+j/12*Math.PI*1.5,sx=64+Math.sin(a)*49,sy=64-Math.cos(a)*49,rr=j%2===0?40:44;d.beginPath();d.moveTo(sx,sy);d.lineTo(64+Math.sin(a)*rr,64-Math.cos(a)*rr);d.stroke();if(j%3===0){d.font='bold 9px Arial';let value=label==='KTS'?Math.round(j/12*220):label==='ALT'?Math.round(j/12*20):[-5,-2.5,0,2.5,5][j/3];d.fillText(String(value),64+Math.sin(a)*32,67-Math.cos(a)*32)}}if(label==='KTS'){d.strokeStyle='#638874';d.lineWidth=3;d.beginPath();d.arc(64,64,49,-Math.PI*.56,Math.PI*.16);d.stroke()}let t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;mesh(new T.PlaneGeometry(r*1.91,r*1.91),new T.MeshBasicMaterial({map:t,transparent:true,depthWrite:false}),[x,y,z+.006]);let needle=new T.Group();needle.position.set(x,y,z+.010);group.add(needle);let tip=new T.Mesh(new T.BoxGeometry(.009,r*.72,.006),cream);tip.position.y=r*.30;needle.add(tip);needles.push(needle)}
gauge(-.30,.83,.102,'KTS');gauge(0,.83,.102,'ALT');gauge(.30,.83,.102,'V/S');
 // Thin instrument captions sharing one generated canvas, with placard and status labels.
 const cap=document.createElement('canvas');cap.width=512;cap.height=64;const tx=cap.getContext('2d');tx.textAlign='center';tx.fillStyle='#d9d9c9';tx.font='bold 22px monospace';tx.fillText('AC-07  •  FLIGHT SYSTEMS',256,23);tx.font='15px monospace';tx.fillStyle='#92a1a4';tx.fillText('AIR SPEED         ALTITUDE        VERTICAL SPEED',256,52);const ct=new T.CanvasTexture(cap);ct.colorSpace=T.SRGBColorSpace;mesh(new T.PlaneGeometry(.78,.087),new T.MeshBasicMaterial({map:ct,transparent:true,depthWrite:false}),[0,.961,-.903]);let c=document.createElement('canvas');c.width=512;c.height=108;let d=c.getContext('2d'),tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;mesh(new T.PlaneGeometry(.74,.145),new T.MeshBasicMaterial({map:tex}),[0,.59,-.895]);let last='';function update(f,dt){updateRotor(rotor,f,dt);flapIndicator.position.x=flapX-.044+.088*clamp(Number(f.flaps)||0,0,1);const trimPosition=f.fdmModel==='ac07-jsbsim'?(Number(f.trimNorm)||0)/.6:(Number(f.trimAlpha)||0)/.12;trimIndicator.rotation.z=-clamp(trimPosition,-1,1)*Math.PI*.75;control.rotation.z=(f.controlRoll||0)*.19;control.rotation.x=(f.controlPitch||0)*.12;control.position.y=Math.sin((f.propPhase||0)*2)*.00085*clamp((f.rpm||0)/1000,0,1);const m=f.instrumentReadout||{speedKind:'TAS',speedKnots:f.speed*1.943844,altitudeFeet:f.y*3.28084,verticalFpm:f.vertical*196.8504,headingDeg:(f.heading*180/Math.PI+12.47+360)%360};needles[0].rotation.z=analogNeedle(m.speedKnots,0,220);needles[1].rotation.z=analogNeedle(m.altitudeFeet,0,20000);needles[2].rotation.z=analogNeedle(m.verticalFpm,-5000,5000);let a=[Math.round(m.speedKnots),Math.round(m.altitudeFeet),Math.round(m.headingDeg)%360],str=m.speedKind+'|'+a.join('|');if(str===last)return;last=str;d.fillStyle='#122a2b';d.fillRect(0,0,512,108);d.font='600 20px monospace';d.fillStyle='#a8c7b8';[m.speedKind+' KT','ALT FT','HDG'].forEach((x,i)=>d.fillText(x,[23,177,377][i],29));d.font='bold 39px monospace';d.fillStyle='#f0e1a1';a.forEach((x,i)=>d.fillText(String(x),[23,177,377][i],78));tex.needsUpdate=true}merge(group);return{group,update}}
