// Original fictional civil light jet. Local forward is -Z; model dimensions are metres.
// Aft twin turbofans, swept low wing, T-tail, pressurised cabin and tricycle landing gear.
import * as T from './vendor/three.module.min.js';
import {applyJetSurface} from './jet-surface.js';
import {clamp} from './world.js';
const v=p=>new T.Vector3(...p), smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)};
const bodyStations=[[-6.25,.015,.02,-.18],[-6.07,.19,.20,-.13],[-5.78,.36,.32,-.045],[-5.40,.52,.44,.03],[-4.95,.66,.61,.02],[-4.55,.77,.77,.015],[-4.10,.82,.79,.0],[-3.5,.83,.84,0],[-2.0,.83,.86,0],[-.7,.83,.86,0],[.9,.82,.85,0],[2.3,.78,.8,0],[3.35,.66,.68,.065],[4.1,.52,.54,.14],[4.9,.35,.35,.25],[5.48,.20,.23,.33],[5.74,.06,.09,.41],[5.9,.015,.025,.42]];
function station(stations,z){
 let i=0;while(i<stations.length-2&&z>stations[i+1][0])i++;
 let [a,b]=[stations[i],stations[i+1]],t=clamp((z-a[0])/(b[0]-a[0]),0,1);
 // Catmull-Rom interpolation with actual Z-spacing and bounded shape.
 return a.map((val,j)=>{if(j===0)return z;let p=stations[Math.max(0,i-1)],q=stations[Math.min(stations.length-1,i+2)],m=(b[0]-a[0])*(b[j]-p[j])/(b[0]-p[0]||1),n=(b[0]-a[0])*(q[j]-a[j])/(q[0]-a[0]||1);return (2*t*t*t-3*t*t+1)*a[j]+(t*t*t-2*t*t+t)*m+(-2*t*t*t+3*t*t)*b[j]+(t*t*t-t*t)*n;});
}
function bodyPoint(z,a,offset=0){let [,r,h,y]=station(bodyStations,z);return new T.Vector3((r+offset)*Math.cos(a),y+(h+offset)*Math.sin(a),z)}
function loft(stations,segments=36,steps=90,colorFn=null,cutFn=null){
 const p=[],uv=[],col=[],ind=[],cuts={},c=new T.Color(),z0=stations[0][0],z1=stations.at(-1)[0];
 for(let j=0;j<=steps;j++){let z=z0+(z1-z0)*j/steps,[,r,h,y]=station(stations,z);
 for(let i=0;i<=segments;i++){let a=i/segments*2*Math.PI;p.push(r*Math.cos(a),y+h*Math.sin(a),z);uv.push(i/segments,j/steps);if(colorFn){c.set(colorFn(a,z));col.push(c.r,c.g,c.b)}}
 }
 for(let j=0;j<steps;j++)for(let i=0;i<segments;i++){let a=j*(segments+1)+i,b=a+segments+1,tag=cutFn?.((i+.5)/segments*Math.PI*2,z0+(z1-z0)*(j+.5)/steps);let dest=tag?(cuts[tag]||(cuts[tag]=[])):ind;dest.push(a,a+1,b,a+1,b+1,b)}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));if(colorFn)g.setAttribute('color',new T.Float32BufferAttribute(col,3));g.setIndex(ind);g.computeVertexNormals();if(cutFn)repairCutNormals(g);g.userData.cuts=cuts;return g;
}
function repairCutNormals(g){const n=g.attributes.normal;if(!n)return;for(let i=0;i<n.count;i++){const x=n.getX(i),y=n.getY(i),z=n.getZ(i);if(x*x+y*y+z*z<.1)n.setXYZ(i,0,1,0)}}
const airfoil=t=>.14*(.2969*Math.sqrt(Math.max(0,t))-.126*t-.3516*t*t+.2843*t*t*t-.1015*t*t*t*t)*5;
// One airfoil loft smoothly turns its section normal up into the winglet.
// The left wing is an exact mirror: thickness, camber, taper and normals.
function wing(stations,side=1,segments=26,vertical=false,{colorFn=null,cutFn=null}={}){
 const p=[],uv=[],idx=[],colors=[],cuts={},s=stations.length,c=new T.Color();
 for(let n=0;n<s;n++){let [span,lead,chord,y,thick=1,tilt=0]=stations[n];let bend=tilt*Math.PI/180;
  for(let i=0;i<=segments;i++){let a=i/segments*2*Math.PI,t=(1-Math.cos(a))*.5,z=lead+chord*t,h=airfoil(t)*chord*thick*Math.sign(Math.sin(a))+(vertical?0:.018*chord*Math.sin(t*Math.PI));
   p.push(...(vertical?[h,y+span,z]:[side*(span+h*Math.sin(bend)),y+h*Math.cos(bend),z]));uv.push(n/(s-1),t);if(colorFn){c.set(colorFn(n,span,t,a));colors.push(c.r,c.g,c.b)}
  }
 }
 for(let n=0;n<s-1;n++)for(let i=0;i<segments;i++){let a=n*(segments+1)+i,b=a+segments+1,am=(i+.5)/segments*Math.PI*2,sm=(stations[n][0]+stations[n+1][0])*.5,tm=(1-Math.cos(am))*.5,zz=(stations[n][1]+stations[n+1][1])*.5+(stations[n][2]+stations[n+1][2])*.5*tm,tag=cutFn?.(sm,zz,am);let dest=tag?(cuts[tag]||(cuts[tag]=[])):idx;dest.push(...((side<0||vertical)?[a,b,a+1,a+1,b,b+1]:[a,a+1,b,a+1,b+1,b]))}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));if(colorFn)g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.setIndex(idx);g.computeVertexNormals();if(cutFn)repairCutNormals(g);g.userData.cuts=cuts;return g;
}
// Extract the exact removed skin triangles for hinged doors. No overlapping panel
// on top of the fuselage or wing; closed panels occupy their original aperture.
function doorGeometry(source,indices,pivot){
 const map=new Map(),pos=[],uv=[],col=[],ix=[],a=source.attributes.position,u=source.attributes.uv,c=source.attributes.color;
 for(const old of indices){if(!map.has(old)){map.set(old,map.size);pos.push(a.getX(old)-pivot[0],a.getY(old)-pivot[1],a.getZ(old)-pivot[2]);uv.push(u?u.getX(old):0,u?u.getY(old):0);if(c)col.push(c.getX(old),c.getY(old),c.getZ(old));}ix.push(map.get(old))}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));if(c)g.setAttribute('color',new T.Float32BufferAttribute(col,3));g.setIndex(ix);g.computeVertexNormals();return g;
}
function surfacePatch(corners,offset=.012,n=10){
 const p=[],ind=[];
 for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){
 let u=i/n,t=j/n,lerp=(a,b,t)=>a+(b-a)*t,z=lerp(lerp(corners[0][0],corners[1][0],u),lerp(corners[3][0],corners[2][0],u),t),ang=lerp(lerp(corners[0][1],corners[1][1],u),lerp(corners[3][1],corners[2][1],u),t);
 // round corners by shifting z/angle towards the patch's centre only at extremes
 const d=bodyPoint(z,ang,offset);p.push(d.x,d.y,d.z);
 }
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){let a=j*(n+1)+i,b=a+n+1;ind.push(a,b,a+1,a+1,b,b+1)}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setIndex(ind);g.computeVertexNormals();return g;
}
// Curved non-overlapping cabin glazing: inner glass disk and separate outer rim.
function ellipsePatch(z,ang,rZ,rA,from,to,offset=.029){
 const verts=[],indices=[],segments=40,rings=7,first=from===0;
 if(first){const p=bodyPoint(z,ang,offset);verts.push(p.x,p.y,p.z);}
 const base=first?1:0;
 for(let j=first?1:0;j<=rings;j++){let r=from+(to-from)*j/rings;for(let i=0;i<=segments;i++){let a=i/segments*2*Math.PI;const p=bodyPoint(z+r*rZ*Math.cos(a),ang+r*rA*Math.sin(a),offset);verts.push(p.x,p.y,p.z);}}
 if(first)for(let i=0;i<segments;i++)indices.push(0,1+i,2+i);
 for(let j=0;j<(first?rings-1:rings);j++)for(let i=0;i<segments;i++){const a=base+j*(segments+1)+i,b=a+segments+1;indices.push(a,b,a+1,a+1,b,b+1);}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(verts,3));g.setIndex(indices);g.computeVertexNormals();return g;
}
function frameGeometry(outer,inner,offset=.034){
 const p=[],ind=[],n=18;for(let edge=0;edge<4;edge++){let j=(edge+1)%4,base=p.length/3;for(let k=0;k<=n;k++){let t=k/n;for(const ring of [outer,inner]){let z=ring[edge][0]+(ring[j][0]-ring[edge][0])*t,a=ring[edge][1]+(ring[j][1]-ring[edge][1])*t;let v=bodyPoint(z,a,offset);p.push(v.x,v.y,v.z)}}for(let k=0;k<n;k++){let a=base+k*2;ind.push(a,a+2,a+1,a+1,a+2,a+3)}}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setIndex(ind);g.computeVertexNormals();return g;
}
// Reversed ring normals are deliberate for the inward surface of the intake.
function radialSurface(rings,segments=48){
 const p=[],uv=[],ix=[];for(let j=0;j<rings.length;j++){const [z,r]=rings[j];for(let k=0;k<=segments;k++){let a=k/segments*Math.PI*2;p.push(r*Math.cos(a),r*Math.sin(a),z);uv.push(k/segments,j/(rings.length-1));}}
 for(let j=0;j<rings.length-1;j++)for(let k=0;k<segments;k++){let a=j*(segments+1)+k,b=a+segments+1;ix.push(a,b,a+1,a+1,b,b+1)}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(ix);g.computeVertexNormals();return g;
}
function fanBlades(){
 const p=[],ix=[],N=20;
 for(let i=0;i<N;i++){const angle=i/N*Math.PI*2,base=p.length/3;
  for(let j=0;j<=4;j++){let t=j/4,r=.078+.190*t,sweep=.14+.58*t*t,width=.028+.012*Math.sin(t*Math.PI),z=.01+.042*t;
   for(let k of [-1,0,1]){let a=angle+sweep+k*width/Math.max(.07,r);p.push(r*Math.cos(a),r*Math.sin(a),z+.015*(1-k*k)-k*.012);}
   for(let k of [-1,0,1]){let a=angle+sweep+k*width/Math.max(.07,r);p.push(r*Math.cos(a),r*Math.sin(a),z-.008-k*.012);}
  }
  for(let j=0;j<4;j++){let a=base+j*6,b=a+6;for(let k=0;k<2;k++){ix.push(a+k,b+k,a+k+1,a+k+1,b+k,b+k+1);ix.push(a+3+k,a+4+k,b+3+k,a+4+k,b+4+k,b+3+k)}for(let k of [0,2])ix.push(a+k,a+k+3,b+k,b+k,a+k+3,b+k+3)}
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setIndex(ix);g.computeVertexNormals();return g;
}
function builder(group){
 const mesh=(g,m,pos=null,scale=null)=>{let a=new T.Mesh(g,m);if(pos)a.position.set(...pos);if(scale)a.scale.set(...scale);group.add(a);return a};
 const tube=(points,r,m)=>mesh(new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p=>p.isVector3?p:v(p))),Math.max(8,points.length*4),r,6,false),m);
 const ball=(pos,sc,m)=>mesh(new T.SphereGeometry(1,20,14),m,pos,sc);
 const box=(pos,sc,m)=>mesh(new T.BoxGeometry(...sc),m,pos);
 return{mesh,tube,ball,box};
}
// Merge by material to bound static draw calls. No cockpit display or dynamic wheel is baked.
function compact(group){
 const groups=new Map();for(const o of [...group.children])if(o.isMesh&&!o.material.transparent){const k=o.material.uuid;if(!groups.has(k))groups.set(k,[]);groups.get(k).push(o)}
 const P=new T.Vector3(),N=new T.Vector3(),M=new T.Matrix3();
 for(const a of groups.values()){if(a.length<2)continue;const pos=[],norm=[],uv=[],idx=[],colors=[],useColors=!!a[0].material.vertexColors;let off=0;
 for(const o of a){o.updateMatrix();M.getNormalMatrix(o.matrix);let g=o.geometry,p=g.attributes.position,n=g.attributes.normal,u=g.attributes.uv,c=g.attributes.color;
 for(let i=0;i<p.count;i++){P.fromBufferAttribute(p,i).applyMatrix4(o.matrix);pos.push(P.x,P.y,P.z);if(n)N.fromBufferAttribute(n,i).applyMatrix3(M).normalize();else N.set(0,1,0);norm.push(N.x,N.y,N.z);uv.push(u?u.getX(i):0,u?u.getY(i):0);if(useColors)colors.push(c?c.getX(i):1,c?c.getY(i):1,c?c.getZ(i):1)}
 for(let i=0;i<(g.index?.count||p.count);i++)idx.push(off+(g.index?g.index.getX(i):i));off+=p.count;group.remove(o);g.dispose();
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('normal',new T.Float32BufferAttribute(norm,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));if(useColors)g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.setIndex(idx);group.add(new T.Mesh(g,a[0].material));
 }
}
const std=(color,roughness=.45,metalness=0,extras={})=>new T.MeshStandardMaterial({color,roughness,metalness,...extras});
const coat=(color,extras={})=>new T.MeshPhysicalMaterial({color,roughness:.33,metalness:.04,clearcoat:.40,clearcoatRoughness:.15,envMapIntensity:.95,...extras});
const livery=(a,z)=>{let h=Math.sin(a), stripe=h+.05*Math.tanh((z-1.75)*.72);return stripe<-.50?0x293b50:stripe<-.42?0xa9a39a:stripe<-.35?0x22384f:0xf4f2eb};
export function makeJet(){
 const plane=new T.Group(),main=new T.Group(),detail=new T.Group(),gearSet=new T.Group(),doorSet=new T.Group(),fans=[],doors=[],flexMeshes=[],flexFollowers=[],fanHandles=[],tailMeshes=[];
 plane.name='Flyhy J-12 Light Jet';plane.add(main,detail,gearSet,doorSet);
 const b=builder(main),d=builder(detail),paint=coat(0xf4f2eb),skin=coat(0xffffff,{vertexColors:true}),navy=coat(0x263b54),silver=std(0xb5c1c7,.29,.74),metal=std(0x68717a,.38,.64),dark=std(0x17242f,.46,.10),rubber=std(0x212629,.88),wellMetal=std(0x25292d,.77,.16,{side:T.DoubleSide}),intake=std(0x303941,.44,.65,{side:T.DoubleSide}),fanMat=std(0x7b8790,.35,.58,{side:T.DoubleSide}),
 screen=coat(0x142738,{roughness:.13,metalness:0,ior:1.46,clearcoat:.16,clearcoatRoughness:.13,envMapIntensity:.74,specularIntensity:.55,side:T.DoubleSide}),
 cabin=coat(0x172d3b,{roughness:.17,metalness:0,ior:1.45,clearcoat:.08,envMapIntensity:.48,specularIntensity:.30,side:T.DoubleSide}),frame=std(0x343d45,.70,0,{side:T.DoubleSide});
 for(const [m,name]of[[skin,'J12 airframe skin'],[paint,'J12 paint'],[navy,'J12 navy trim'],[silver,'J12 polished metal'],[metal,'J12 machinery metal'],[dark,'J12 dark trim'],[rubber,'J12 tire rubber'],[wellMetal,'J12 wheel well'],[intake,'J12 engine intake'],[fanMat,'J12 fan blades'],[screen,'J12 windshield glass'],[cabin,'J12 cabin glass'],[frame,'J12 glazing frame']])m.name=name;
 main.name='J12 static body';detail.name='J12 close details';gearSet.name='J12 landing gear';doorSet.name='J12 exact cutout skin doors';
 const bodyColor=(a,z)=>{const c=new T.Color(livery(a,z)),side=Math.abs(Math.cos(a)),low=1-smooth(-.58,.16,Math.sin(a)),wingAO=Math.exp(-Math.pow((z+.04)/1.30,2))*side*low*.22,pylonAO=Math.exp(-Math.pow((z-1.9)/.70,2))*Math.pow(side,5)*smooth(.05,.60,Math.sin(a))*.23;return c.multiplyScalar(1-wingAO-pylonAO)};
 const noseCut=(a,z)=>z>-4.23&&z<-3.31&&Math.abs(a-Math.PI*1.5)<.30?(Math.cos(a)>0?'noseR':'noseL'):null;
 const fuselage=loft(bodyStations,64,122,bodyColor,noseCut);b.mesh(fuselage,skin);
 function addDoor(source,tag,pivot,sign,axis='z'){let ix=source.userData.cuts[tag];if(!ix?.length)return;const group=new T.Group();group.name=tag+' gear door';group.position.set(...pivot);const mesh=new T.Mesh(doorGeometry(source,ix,pivot),skin);group.add(mesh);doorSet.add(group);doors.push({group,sign,axis});}
 addDoor(fuselage,'noseR',[.238,-.749,-3.78],1);addDoor(fuselage,'noseL',[-.238,-.749,-3.78],-1);
 // Dark inside faces, not a painted flat black hole or external box.
 function well(cx,cy,cz,w,l,h){const m=wellMetal;b.box([cx,cy+h*.5,cz],[w,.024,l],m);for(const side of [-1,1]){b.box([cx+side*w*.5,cy,cz],[.026,h,l],m);b.box([cx,cy,cz+side*l*.5],[w,h,.026],m)}}
 well(0,-.665,-3.78,.48,.88,.19);
 // Unified windshield outline with a shared front/rear seam. The pane surfaces
 // lie inside their graphite frames; all surfaces follow the parametric fuselage.
 for(const side of [1,-1]){
  const ang=a=>side>0?a:Math.PI-a,low=[-4.50,ang(.34)],high=[-4.27,ang(1.03)];
  const front=[[-5.32,ang(.37)],[-4.98,ang(1.40)],high,low],rear=[low,high,[-3.78,ang(.91)],[-3.77,ang(.28)]];
  for(const outer of [front,rear]){const mid=outer.reduce((s,c)=>[s[0]+c[0]/4,s[1]+c[1]/4],[0,0]),inner=outer.map(c=>[mid[0]+(c[0]-mid[0])*.925,mid[1]+(c[1]-mid[1])*.915]);b.mesh(frameGeometry(outer,inner,.032),frame);b.mesh(surfacePatch(inner,.029,18),screen);}
  for(let z of [-2.85,-1.75,-.65,.45,1.55]){let a=side>0?.17:Math.PI-.17;b.mesh(ellipsePatch(z,a,.25,.225,.90,1,.034),frame);b.mesh(ellipsePatch(z,a,.25,.225,0,.90,.031),cabin);}
  // Low swept wing and tip are one continuous loft. Section bend rotates gradually,
  // rather than placing an upright piece above a pointed horizontal wing.
  const w=[[.62,-1.65,3.10,-.34,1.1,0],[1.05,-1.45,2.86,-.34,1.0,0],[1.35,-1.34,2.69,-.323,.96,0],[2.07,-1.09,2.26,-.27,.86,0],[3.45,-.43,1.60,-.15,.67,0],[4.8,.26,1.05,-.02,.53,0],[5.53,.82,.68,.105,.38,0],[5.72,.91,.55,.15,.36,30],[5.85,1.02,.44,.265,.33,57],[5.91,1.17,.32,.43,.27,77],[5.94,1.34,.16,.66,.17,87],[5.95,1.48,.045,.82,.10,90]];
  const wingColor=(j,x)=>new T.Color(j>=8?0x263b54:0xf4f2eb).multiplyScalar(.80+.20*smooth(.62,1.60,x));
  const cut=(x,z,a)=>x>1.34&&x<2.08&&z>.15&&z<1.12&&a>Math.PI+.10?'mainDoor':null;
  const wg=wing(w,side,36,false,{colorFn:wingColor,cutFn:cut});const wingMesh=new T.Mesh(wg,skin);wingMesh.name=side<0?'J12 left blended wing':'J12 right blended wing';plane.add(wingMesh);flexMeshes.push({mesh:wingMesh,side,rootX:.75,tipX:5.95,stations:w});addDoor(wg,'mainDoor',[side*1.35,-.405,.65],-side);
  well(side*1.70,-.355,.64,.68,.90,.16);
  // Wing root fillet physically intersects the skin; darkened vertex colours
  // around the root provide cheap, baked ambient contact shading.
  b.ball([side*.73,-.34,-.05],[.40,.24,1.34],paint);
  const lamp=new T.Mesh(new T.SphereGeometry(1,20,14),std(side<0?0xb91424:0x00a577,.28,0,{emissive:side<0?0xc71e28:0x12c18b,emissiveIntensity:1.4}));lamp.position.set(side*5.84,.28,1.045);lamp.scale.set(.037,.044,.078);lamp.name=side<0?'J12 left wingtip lamp':'J12 right wingtip lamp';plane.add(lamp);flexFollowers.push({object:lamp,side,x:5.84});
  b.ball([side*1.38,-.31,-1.25],[.13,.047,.05],std(0xf9efdd,.1,.2,{emissive:0xffefd3,emissiveIntensity:.1}));
  // Structural nacelle pylon: a swept aerofoil from the fuselage into the
  // nacelle centreline. The root and inboard nacelle are baked darker.
  const pyl=[[.57,1.01,1.47,.42,1.0],[.77,1.10,1.38,.43,.94],[.98,1.20,1.14,.47,.87],[1.20,1.38,.85,.49,.70]];
  b.mesh(wing(pyl,side,22,false,{colorFn:(j,x)=>new T.Color(0xf4f2eb).multiplyScalar(.65+.29*smooth(.56,1.18,x))}),skin);
  const ep=[side*1.18,.49,1.85],cowl=[[-.91,.32,.32,0],[-.80,.44,.43,0],[-.53,.52,.50,0],[-.05,.53,.51,0],[.47,.47,.46,.01],[.79,.36,.35,.02],[.94,.27,.27,.02]];
  const nacelleColor=(a,z)=>new T.Color(0xf4f2eb).multiplyScalar(1-.27*Math.pow(Math.max(0,-side*Math.cos(a)),3)*Math.exp(-Math.pow((z-.04)/.64,2)));
  b.mesh(loft(cowl,44,42,nacelleColor),skin,ep);
  // Smooth rolled annular lip and inward bellmouth, a genuinely recessed fan
  // plane, dark backing, swept twisted 3D blades and conical spinner.
  b.mesh(radialSurface([[-.91,.32],[-.945,.318],[-.959,.305],[-.949,.287],[-.90,.277]],48),silver,ep);
  b.mesh(radialSurface([[-.90,.277],[-.80,.277],[-.66,.270],[-.51,.266]],44),intake,ep);
  b.mesh(new T.CircleGeometry(.265,44),new T.MeshBasicMaterial({color:0x10171b,side:T.DoubleSide}),[ep[0],ep[1],ep[2]-.485]);
  const fan=new T.Group();fan.position.set(ep[0],ep[1],ep[2]-.535);fan.name=side<0?'J12 left recessed turbofan':'J12 right recessed turbofan';fan.add(new T.Mesh(fanBlades(),fanMat));plane.add(fan);fans.push(fan);fanHandles.push({object:fan,side,blurRadius:.267,bladeCount:20});
  b.mesh(loft([[-.16,.022,.022,0],[-.11,.055,.055,0],[-.05,.087,.087,0],[.06,.10,.10,0]],24,18),silver,[ep[0],ep[1],ep[2]-.535]);
  b.mesh(radialSurface([[.87,.271],[.94,.270],[.968,.252],[.958,.229],[.86,.217],[.73,.213]],42),intake,[ep[0],ep[1]+.02,ep[2]]);
  b.mesh(new T.CircleGeometry(.213,36),new T.MeshBasicMaterial({color:0x171f25,side:T.DoubleSide}),[ep[0],ep[1]+.02,ep[2]+.72]);
  b.mesh(loft([[.70,.118,.118,0],[.81,.10,.10,0],[.94,.028,.028,0]],24,12),metal,[ep[0],ep[1]+.02,ep[2]]);
  const elevator=new T.Mesh(wing([[0,3.31,1.65,2.12,.65],[.6,3.6,1.42,2.14,.55],[1.65,4.18,.89,2.21,.48],[2.1,4.52,.13,2.22,.3]],side,24),paint);elevator.name=side<0?'J12 left tailplane':'J12 right tailplane';plane.add(elevator);tailMeshes.push({mesh:elevator,side,type:'elevator'});
 }
 const rudder=new T.Mesh(wing([[0,3.13,2.45,.32,1],[.50,3.40,2.14,.32,.85],[1.22,3.91,1.53,.32,.70],[1.80,4.26,1.13,.32,.55]],1,32,true),navy);rudder.name='J12 vertical tail';plane.add(rudder);tailMeshes.push({mesh:rudder,type:'rudder'});
 let beaconMat=std(0x8d1725,.3,0,{emissive:0xe51938,emissiveIntensity:.3});b.ball([0,.884,-.31],[.048,.049,.10],beaconMat);
 b.ball([0,2.22,4.91],[.043,.05,.08],std(0xd5e6f0,.21,0,{emissive:0xe8efff,emissiveIntensity:.65}));
 const legs=[];
 for(const [x,z,ry,nose] of [[-1.72,.65,.29,false],[1.72,.65,.29,false],[0,-3.78,.22,true]]){
  const leg=new T.Group(),gb=builder(leg);leg.position.set(x,nose?-.51:-.36,z);gearSet.add(leg);const hubY=-1.43+ry-leg.position.y;
  gb.tube([[0,0,0],[.05,hubY+.13,.08]],.053,metal);gb.tube([[.05,hubY+.13,.08],[.025,hubY,.04]],.043,silver);gb.tube([[.0,-.07,.17],[.05,hubY+.17,.08]],.035,metal);
  const swivel=new T.Group();swivel.position.set(.025,hubY,.04);leg.add(swivel);if(nose)swivel.name='Steerable nose-wheel fork';const fork=builder(swivel);
  const wheel=new T.Group();swivel.add(wheel);const wb=builder(wheel);
  for(let side of nose?[0]:[-1,1]){let t=wb.mesh(new T.TorusGeometry(ry*.78,ry*.22,12,32),rubber,[side*.088,0,0]);t.rotation.y=Math.PI/2;let h=wb.mesh(new T.CylinderGeometry(ry*.54,ry*.54,.12,22),silver,[side*.088,0,0]);h.rotation.z=Math.PI/2;}
  let axle=fork.mesh(new T.CylinderGeometry(.04,.04,nose?.18:.39,14),metal,[0,0,0]);axle.rotation.z=Math.PI/2;legs.push({leg,swivel,wheel,axle,r:ry,nose,side:Math.sign(x)});
 }
 compact(main);compact(detail);
 const surfacePass=applyJetSurface(plane);
 let gear=1,noseSteer=0;
 function update(f,dt,agl){
  const target=f.phase==='crashed'||f.phase!=='airborne'||agl<220&&f.speed<106?1:0;
  if(!dt||f.phase!=='airborne')gear=target;else gear+= (target-gear)*(1-Math.exp(-Math.max(0,dt)*1.4));
  const steer=f.phase!=='airborne'?clamp(-(f.yawRate||0)*(1.45+.045*(f.speed||0)),-.58,.58):0;
  noseSteer=dt>0?noseSteer+(steer-noseSteer)*(1-Math.exp(-dt*11)):steer;
  for(let k of legs){k.leg.visible=gear>.022;k.leg.rotation.z=k.nose?0:k.side*(1-gear)*1.50;k.leg.rotation.x=k.nose?(1-gear)*1.46:0;if(k.nose)k.swivel.rotation.y=noseSteer;if(f.phase!=='airborne')k.wheel.rotation.x-=f.speed*Math.max(0,dt)/k.r}
  for(const door of doors)door.group.rotation.z=door.sign*gear*1.25;
  for(const fan of fans)fan.rotation.z=(fan.rotation.z+Math.max(0,dt)*(3.5+12*(f.throttle||0)))%(2*Math.PI);
  beaconMat.emissiveIntensity=.2+2.1*Math.pow(Math.max(0,Math.cos((f.time||0)*5.5)),20);
 }
 function setDetail(q='high',distance=12){detail.visible=distance<(q==='low'?29:65);for(const fan of fans)fan.visible=distance<(q==='low'?50:100)}
 function setWeather(wet=0){for(const m of[paint,skin]){m.roughness=.33-.09*clamp(wet,0,1);m.clearcoat=.40+.15*clamp(wet,0,1)}}
 return{plane,update,setDetail,setWeather,gearState:()=>gear,cabinGlass:cabin,windshieldGlass:screen,materials:{skin,paint,navy,silver,metal,screen,cabin,intake,fanMat,wellMetal,rubber,frame},motion:{bodyGroups:[main,detail],flexMeshes,flexFollowers,tailMeshes,gear:legs,doors,fans:fanHandles,leftWing:flexMeshes.find(m=>m.side<0)?.mesh,rightWing:flexMeshes.find(m=>m.side>0)?.mesh,noseFork:legs.find(k=>k.nose)?.swivel},visualInfo:()=>({mirroredBlendedWinglets:true,dielectricWindshield:true,fanBlades:20,gearDoors:doors.length,noseSteer,gear})};
}
export function makeJetCockpit(){
 const group=new T.Group(),b=builder(group),dark=std(0x252e35,.80),trim=std(0x535b64,.55),panel=std(0x17212a,.7),soft=std(0x48525b,.85),black=std(0x0b1017,.64),mat=std(0xd9e0e6,.55,.12);
 b.box([0,-.10,-3.80],[1.34,.22,1.8],dark);b.ball([0,.30,-4.68],[.72,.15,.33],dark);b.box([0,.20,-4.36],[1.41,.42,.20],panel);
 for(const side of [-1,1]){b.box([side*.697,.04,-3.67],[.11,.36,1.5],soft);b.tube([[side*.68,.27,-4.70],[side*.55,.78,-4.18],[side*.53,.94,-3.50]],.023,trim);b.tube([[side*.68,.27,-4.70],[side*.58,.78,-4.24],[side*.10,.91,-4.16],[0,.91,-4.16]],.018,trim);b.tube([[side*.64,.28,-4.62],[side*.78,.28,-3.12]],.027,trim)}
 // Windscreen lower sill and centre pillar. Interior view is not obstructed by the exterior shell.
 b.tube([[-.68,.27,-4.70],[-.36,.34,-4.92],[0,.37,-4.98],[.36,.34,-4.92],[.68,.27,-4.70]],.036,trim);
 b.tube([[0,.37,-4.98],[0,.91,-4.16]],.015,dark);
 b.tube([[-.53,.94,-3.50],[0,1.02,-3.60],[.53,.94,-3.50]],.028,trim);
 b.box([0,-.08,-3.81],[.21,.30,.77],dark);
 for(const s of [-1,1]){b.tube([[s*.052,.14,-4.05],[s*.052,.24,-3.89]],.025,mat);b.ball([s*.052,.245,-3.89],[.038,.028,.051],black)}
 const yokes=[];
 for(const s of [-1,1]){const y=new T.Group(),q=builder(y);q.tube([[0,-.12,.04],[0,.07,0]],.025,black);q.tube([[-.13,.12,0],[-.10,.032,0],[0,.01,0],[.1,.032,0],[.13,.12,0]],.027,black);q.box([0,.025,0],[.09,.055,.03],trim);y.position.set(s*.34,-.045,-3.92);group.add(y);yokes.push(y)}
 // Real-time readable avionics textures, shared atlas and one draw call per display.
 const displays=[];for(let j=0;j<3;j++){const c=document.createElement('canvas');c.width=320;c.height=252;let tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;let x=(j-1)*.434;b.box([x,.22,-4.235],[.413,.347,.029],black);b.mesh(new T.PlaneGeometry(.382,.31),new T.MeshBasicMaterial({map:tex}),[x,.22,-4.215]);displays.push({c,tex,ctx:c.getContext('2d')});}
 let last=-Infinity;function update(f,dt){
  for(let y of yokes){y.rotation.z=(f.controlRoll||0)*.32;y.rotation.x=(f.controlPitch||0)*.16}
  if(f.time-last<.14&&f.time>=last&&dt)return;last=f.time;
  const m=f.instrumentReadout||{speedKind:'TAS',speedKnots:f.speed*1.943844,altitudeFeet:f.y*3.28084,verticalFpm:f.vertical*196.85,headingDeg:(f.heading*180/Math.PI+12.47+360)%360};const sp=Math.round(m.speedKnots),alt=Math.round(m.altitudeFeet),hdg=Math.round(m.headingDeg)%360,vs=Math.round(m.verticalFpm);
  for(let j=0;j<3;j++){let {ctx:d,tex}=displays[j];d.fillStyle='#07151c';d.fillRect(0,0,320,252);d.font='bold 13px monospace';d.fillStyle='#9ecac7';d.fillText(['PFD • AIR DATA','NAV / ENGINE','PFD • FLIGHT'][j],12,20);
   if(j===1){d.strokeStyle='#52766c';for(let k=1;k<4;k++){d.beginPath();d.arc(160,116,k*25,0,Math.PI*2);d.stroke()}d.fillStyle='#d8ffde';d.fillRect(157,108,6,14);for(let k=0;k<2;k++){const x=15+k*161;d.fillStyle='#607d7b';d.fillRect(x,188,128,10);d.fillStyle='#8ad6a0';d.fillRect(x,188,128*f.throttle,10);d.fillStyle='#c4d8d7';d.fillText('N1 '+Math.round(25+70*f.throttle)+'%',x,218)}d.fillText('HDG '+String(hdg).padStart(3,'0'),13,39)}
   else{d.save();d.beginPath();d.rect(66,34,187,166);d.clip();d.translate(160,117+f.pitch*92);d.rotate(-f.roll);d.fillStyle='#226e9b';d.fillRect(-300,-320,600,320);d.fillStyle='#926e46';d.fillRect(-300,0,600,320);d.strokeStyle='#e7eee6';d.beginPath();d.moveTo(-280,0);d.lineTo(280,0);d.stroke();for(let k=-2;k<=2;k++){d.beginPath();d.moveTo(-18,k*22);d.lineTo(18,k*22);d.stroke()}d.restore();d.strokeStyle='#f5d171';d.lineWidth=3;d.beginPath();d.moveTo(119,117);d.lineTo(151,117);d.lineTo(158,125);d.lineTo(167,117);d.lineTo(200,117);d.stroke();d.fillStyle='#183239';d.fillRect(4,34,58,166);d.fillRect(258,34,58,166);d.fillStyle='#9ed2cb';d.font='bold 12px monospace';d.fillText(m.speedKind+' KT',5,55);d.fillText('ALT',264,55);d.fillStyle='#ebf4f1';d.font='bold 21px monospace';d.fillText(String(sp),8,118);d.font='bold 16px monospace';d.fillText(String(alt),260,118);d.font='14px monospace';d.fillText('HDG '+String(hdg).padStart(3,'0')+'       V/S '+vs,30,230);}
 tex.needsUpdate=true;}
 }
 compact(group);return{group,update};
}
// Two independent earth-fixed wake histories, no smoke attached to the airframe.
// Temperature and ice humidity are deterministic scenarios, not live weather.
export function condensation(f,weather='clear'){
 const base=weather==='snow'||weather==='storm'?-4:3,temp=base-.0065*f.y;
 const humid={clear:.68,overcast:.93,rain:.86,snow:.94,storm:.97}[weather]??.68;
 const strength=smooth(-38,-44,temp)*smooth(95,125,f.speed)*smooth(.20,.39,f.throttle);
 return{temp,humid,strength:f.aircraft!=='prop'&&f.phase==='airborne'?strength:0,life:humid>.82?100:48};
}
export function makeJetContrails(){
 const root=new T.Group(),MAX=112,pos=new Float32Array(MAX*2*2*3),uv=new Float32Array(MAX*2*2*2),opacity=new Float32Array(MAX*2*2),idx=[];
 for(let e=0;e<2;e++){const off=e*MAX*2;for(let j=0;j<MAX-1;j++){const a=off+j*2,b=a+2;idx.push(a,b,a+1,a+1,b,b+1)}}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(pos,3).setUsage(T.DynamicDrawUsage));g.setAttribute('uv',new T.BufferAttribute(uv,2).setUsage(T.DynamicDrawUsage));g.setAttribute('aFade',new T.BufferAttribute(opacity,1).setUsage(T.DynamicDrawUsage));g.setIndex(idx);
 let mat=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,uniforms:{uSun:{value:new T.Vector3(.4,.7,.3)},uTime:{value:0}},vertexShader:`varying vec2 vUv;varying float vFade;attribute float aFade;varying vec3 vP;void main(){vUv=uv;vFade=aFade;vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
 fragmentShader:`varying vec2 vUv;varying float vFade;varying vec3 vP;uniform vec3 uSun;uniform float uTime;
 float hash(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}
 float no(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);}
 void main(){float r=abs(vUv.x*2.-1.);float age=vUv.y;float n=no(vP*.19+vec3(0.,uTime*.03,0.));float n2=no(vP*.81+vec3(12.5,2.1,3.4));float density=(1.-smoothstep(.26,.97,r+.14*(n-.5)))*(.48+.42*n+.10*n2);float core=1.-smoothstep(.04,.34,r);density=max(density,core*.94);float alpha=clamp(density*vFade*1.38+core*vFade*.24,0.,.80);if(alpha<.007)discard;vec3 c=mix(vec3(.45,.59,.75),vec3(1.72,1.76,1.81),smoothstep(-.12,.35,uSun.y));c=mix(c,vec3(.99,.80,.64),smoothstep(.0,.12,uSun.y)*(1.-smoothstep(.12,.45,uSun.y))*.27);gl_FragColor=vec4(c,alpha);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`});
 let mesh=new T.Mesh(g,mat);mesh.frustumCulled=false;mesh.visible=false;mesh.renderOrder=4;root.add(mesh);
 let trails=[[],[]],last=null,lastEmit=-Infinity,reset=false,stats={active:false,points:0,temperature:null,strength:0};let end=new T.Vector3(),sideVec=new T.Vector3(),tan=new T.Vector3(),camVec=new T.Vector3(),p0=new T.Vector3(),p1=new T.Vector3(),p2=new T.Vector3();
 function clear(){trails=[[],[]];last=null;lastEmit=-Infinity;mesh.visible=false;stats.points=0;reset=true;}
 function update(f,plane,camera,weather,sun,detail='high'){
  let c=condensation(f,weather),time=f.time||0;stats.temperature=c.temp;stats.strength=c.strength;
  if(last!==null&&(time<last.time-.001||Math.hypot(plane.position.x-last.x,plane.position.y-last.y,plane.position.z-last.z)>1100))clear();
  const step=detail==='low'?.58:.42,limit=detail==='low'?80:MAX;
  plane.updateMatrixWorld(true);
  for(let e=0;e<2;e++){
   end.set(e===0?-1.18:1.18,.51,2.80).applyMatrix4(plane.matrixWorld);
   let tr=trails[e];if(c.strength>.015&&f.aircraft==='jet'&&time-lastEmit>=step-.001){
    if(tr.length===0&&last===null){ // High-air-start represents an aircraft already cruising.
     const dir=new T.Vector3(0,-.016,1).applyQuaternion(plane.quaternion);
     for(let j=12;j>=1;j--){let pt=end.clone().addScaledVector(dir,j*f.speed*step);tr.push({p:pt,t:time-j*step,s:c.strength,life:c.life})}
    }
    tr.push({p:end.clone(),t:time,s:c.strength,life:c.life});}
   while(tr.length&&(time-tr[0].t>tr[0].life||tr.length>=limit))tr.shift();
   const live=c.strength>.015&&tr.length>0&&f.aircraft==='jet',nodes=live?tr.concat([{p:end,t:time,s:c.strength,life:c.life}]):tr.slice();
   // Render newest to oldest. Segment whose age exceeds life is transparent.
   nodes.reverse();for(let j=0;j<MAX;j++){
    const q=nodes[Math.min(j,nodes.length-1)],old=nodes[Math.min(j+1,nodes.length-1)],young=nodes[Math.min(j-1<0?0:j-1,nodes.length-1)];
    const i=(e*MAX+j)*2;
    if(!q){for(let k=0;k<2;k++){opacity[i+k]=0;pos.fill(0,(i+k)*3,(i+k)*3+3)}continue}
    const age=Math.max(0,time-q.t),wind=Math.min(age,80);p0.copy(q.p).add(new T.Vector3(wind*.8,-Math.min(age*.15,15),wind*.28));
    tan.subVectors(old.p,young.p).normalize();camVec.subVectors(camera.position,p0).normalize();sideVec.crossVectors(tan,camVec).normalize();if(sideVec.lengthSq()<.001)sideVec.set(1,0,0);
    const width=.14+Math.min(4.0,Math.pow(age+.10,.75)*.70),fade=(j>=nodes.length?0:q.s*(.36+.64*smooth(.02,.8,age))*(1-smooth(q.life*.36,q.life,age))*(1-smooth(limit*.75,limit,j)));
    for(let k=0;k<2;k++){p1.copy(p0).addScaledVector(sideVec,(k?1:-1)*width);p1.toArray(pos,(i+k)*3);uv[(i+k)*2]=k;uv[(i+k)*2+1]=age/80;opacity[i+k]=fade}
   }
  }
  if(c.strength>.015&&f.aircraft==='jet'&&time-lastEmit>=step-.001)lastEmit=time;
  last={x:plane.position.x,y:plane.position.y,z:plane.position.z,time};
  mat.uniforms.uSun.value.copy(sun);mat.uniforms.uTime.value=time;
  for(const key of ['position','uv','aFade'])g.attributes[key].needsUpdate=true;
  mesh.visible=trails.some(t=>t.length>=2)&&f.aircraft==='jet';
  stats.active=mesh.visible;stats.points=trails[0].length+trails[1].length;
 }
 return{root,update,clear,info:()=>({...stats})};
}
