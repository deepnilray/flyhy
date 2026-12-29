// Original Flyhy live arcade displays mounted in the authored GPL Citation X cockpit.
// Model and XML offset provenance in CitationX-cockpit-source.zip.
import * as T from './vendor/three.module.min.js';
const P=x=>x; // engine world is projected physical metres
import {flightInstruments} from './flight.js';
const S=.553687,SHIFT=new T.Vector3(0,-.07457256952294355,-.4550756696880826),PANEL=new T.Vector3(0,.426-.564,-6.613-1.123),PT=-Math.PI/12;
const Q=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),PT),NORMAL=new T.Vector3(0,0,1).applyQuaternion(Q),X=new T.Vector3(1,0,0);
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export const citationEye=[-.2076326161623001,.15243908762931824,-4.3308844566345215];
function norm(v){return v.multiplyScalar(S).add(SHIFT);}
function mount(x,z,long=.002){return norm(new T.Vector3(x,z,long).applyQuaternion(Q).add(PANEL));}
const screenSlots=[{role:'PFD',x:-.375,z:.138,long:.002},{role:'MFD',x:-.1865,z:.136,long:.0011},{role:'EICAS',x:.005,z:.138,long:.002},{role:'MFD',x:.195,z:.136,long:.0011},{role:'PFD',x:.384,z:.138,long:.002}];
const W=384,H=480,TAU=Math.PI*2;
const ctext=(c,s,x,y,size=18,color='#dbeadc',align='center',weight='normal')=>{c.fillStyle=color;c.font=weight+' '+size+'px monospace';c.textAlign=align;c.textBaseline='middle';c.fillText(s,x,y);};
function line(c,x,y,a,b,col='#c3dbd7',w=2){c.strokeStyle=col;c.lineWidth=w;c.beginPath();c.moveTo(x,y);c.lineTo(a,b);c.stroke();}
function frame(c,label){c.fillStyle='#071313';c.fillRect(0,0,W,H);c.strokeStyle='#47635f';c.lineWidth=2;c.strokeRect(3,3,W-6,H-6);ctext(c,label,W/2,17,17,'#a5cec4','center','bold');}
function compass(c,heading,y=327,r=96){c.save();c.translate(W/2,y);c.strokeStyle='#779b8d';c.lineWidth=2;c.beginPath();c.arc(0,0,r,0,TAU);c.stroke();for(let i=0;i<36;i++){let a=(i*10-heading)*Math.PI/180,len=i%3===0?12:6;line(c,Math.sin(a)*(r-len),-Math.cos(a)*(r-len),Math.sin(a)*r,-Math.cos(a)*r,'#bad7bd',2);if(i%3===0)ctext(c,i===0?'N':i===9?'E':i===18?'S':i===27?'W':String(i),Math.sin(a)*(r-25),-Math.cos(a)*(r-25),14,'#dce9d6');}line(c,-8,0,8,0,'#f1e4a7',3);line(c,0,-10,0,12,'#f1e4a7',3);c.fillStyle='#f3d475';c.beginPath();c.moveTo(-7,-r-3);c.lineTo(7,-r-3);c.lineTo(0,-r+9);c.fill();c.restore();}
function pfd(c,s){frame(c,'PFD');c.save();c.beginPath();c.rect(67,48,250,222);c.clip();c.translate(W/2,159+s.pitch*145);c.rotate(-s.roll);c.fillStyle='#2c75ad';c.fillRect(-400,-400,800,400);c.fillStyle='#8f6a40';c.fillRect(-400,0,800,400);line(c,-400,0,400,0,'#f2f4e7',3);for(let i=-4;i<=4;i++)if(i){const y=i*26,len=i%2?27:44;line(c,-len,y,len,y,'#f2f4e7',2);ctext(c,String(Math.abs(i*5)),len+15,y,12,'#f5f3dd');ctext(c,String(Math.abs(i*5)),-len-15,y,12,'#f5f3dd');}c.restore();
 line(c,126,159,175,159,'#f1d461',4);line(c,175,159,192,171,'#f1d461',4);line(c,192,171,208,159,'#f1d461',4);line(c,208,159,257,159,'#f1d461',4);
 for(const [x,k,v,step]of[[6,'IAS',s.ias,10],[320,'ALT',s.alt,100]]){c.fillStyle='#152b2e';c.fillRect(x,48,57,222);ctext(c,k,x+28,36,14,'#a0cbc5');let base=Math.round(v/step)*step;for(let j=-3;j<=3;j++){const y=159+j*31+(v-base)/step*31;line(c,x+45,y,x+55,y,'#c4d5c4',1);ctext(c,String(base-j*step),x+25,y,12,'#c6d8d8');}c.fillStyle='#071314';c.fillRect(x,145,57,30);c.strokeStyle='#e4dfb3';c.strokeRect(x,145,57,30);ctext(c,Math.round(v),x+28,160,k==='ALT'?14:20,'#f3f4e9','center','bold');}
 compass(c,s.hdg,365,76);ctext(c,'HDG '+String(s.hdg).padStart(3,'0'),W/2,278,17,'#ade8b7');ctext(c,'VS '+s.vs+' FPM',W/2,457,16,'#b8ddca');}
function mfd(c,s){frame(c,'MFD / NAV');ctext(c,'HDG '+String(s.hdg).padStart(3,'0'),W/2,46,20,'#a8d3b9');ctext(c,'RANGE 20 NM',W/2,72,15,'#7ea895');compass(c,s.hdg,247,140);
 for(let r of[50,95]){c.strokeStyle='#385c50';c.lineWidth=1;c.beginPath();c.arc(192,247,r,0,TAU);c.stroke();}
 line(c,192,247,192,134,'#d18fe3',3);c.fillStyle='#c9e9d7';c.beginPath();c.moveTo(192,235);c.lineTo(183,258);c.lineTo(192,253);c.lineTo(201,258);c.fill();ctext(c,'TRACK REFERENCE',W/2,410,14,'#93aa9b');ctext(c,'TAS '+s.tas+' KT   M '+s.mach.toFixed(2),W/2,444,18,'#e1e6d3');}
function eicas(c,s){frame(c,'EICAS / ENGINE');for(let j=0;j<2;j++){let x=105+j*174,y=139,r=64;ctext(c,'ENG '+(j+1),x,48,18,'#8fc8a1');for(let i=0;i<21;i++){let a=(-140+i*14)*Math.PI/180;line(c,x+Math.sin(a)*(r-9),y-Math.cos(a)*(r-9),x+Math.sin(a)*r,y-Math.cos(a)*r,i>18?'#d36c5f':'#72ac91',2);}const a=(-140+280*s.spool)*Math.PI/180;line(c,x,y,x+Math.sin(a)*48,y-Math.cos(a)*48,'#dcebd0',3);ctext(c,'N1*',x,y+35,15,'#93cfa8');ctext(c,(20+75*s.spool).toFixed(1)+'%',x,y+78,22,'#b8e5c2','center','bold');c.fillStyle='#244936';c.fillRect(x-65,259,130,12);c.fillStyle='#9ce3a0';c.fillRect(x-65,259,130*s.spool,12);ctext(c,'POWER '+Math.round(s.spool*100)+'%',x,301,16,'#dce7cf');}
 c.strokeStyle='#3e6658';c.strokeRect(14,330,W-28,90);ctext(c,'GEAR '+s.gear,192,352,18,'#b4dbb7');ctext(c,'THROTTLE '+Math.round(s.throttle*100)+'%',192,380,18,'#badab7');ctext(c,'* SIMULATED ENGINE DATA',W/2,451,12,'#7aab96');}
function makeTex(){const c=document.createElement('canvas');c.width=W;c.height=H;const texture=new T.CanvasTexture(c);texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4;return{ctx:c.getContext('2d'),texture};}
export function makeCitationCockpit(registry){
 let shell;try{shell=registry?.clone('citation-x-cockpit',{uniqueMaterials:true});if(!shell)throw Error('Source flight deck not loaded');}catch(e){throw Error('Required J-12 flight deck: '+String(e.message||e));}
 const group=new T.Group();group.name='Citation X PAF detailed flight deck';group.add(shell);
 const displays={PFD:makeTex(),MFD:makeTex(),EICAS:makeTex()},standby={ALT:makeTex(),AI:makeTex(),HSI:makeTex()},cdu=makeTex(),bezel=new T.MeshStandardMaterial({color:0x171b1b,roughness:.76,metalness:.05}),rim=new T.MeshStandardMaterial({color:0x353d3c,roughness:.68,metalness:.08});
 const mats=Object.fromEntries(Object.entries(displays).map(([k,v])=>[k,new T.MeshBasicMaterial({map:v.texture,color:0xe4e4db,toneMapped:false})]));
 for(const slot of screenSlots){const p=mount(slot.x,slot.z,slot.long),base=new T.Mesh(new T.BoxGeometry(.175*S,.214*S,.010*S),rim);base.position.copy(p);base.quaternion.copy(Q);base.name=slot.role+' physical bezel';group.add(base);
 const inset=new T.Mesh(new T.BoxGeometry(.164*S,.203*S,.006*S),bezel);inset.position.copy(p).addScaledVector(NORMAL,.006*S);inset.quaternion.copy(Q);group.add(inset);
 const display=new T.Mesh(new T.PlaneGeometry(.151*S,.188*S),mats[slot.role]);display.position.copy(p).addScaledVector(NORMAL,.011*S);display.quaternion.copy(Q);display.name=slot.role+' live display';group.add(display);}
 // Source XML standby instrument exact mounts (ALT, STBYai, HSI).
 for(const [kind,x,z,long]of [['ALT',-.230,.311,.002],['AI',-.137,.310,.001],['HSI',-.044,.307,.002]]){
  const p=mount(x,z,long),shape=kind==='HSI'?new T.PlaneGeometry(.074*S,.074*S):new T.CircleGeometry(.038*S,32),frameGeo=kind==='HSI'?new T.BoxGeometry(.084*S,.084*S,.008*S):new T.CylinderGeometry(.043*S,.043*S,.008*S,32);
  const frame=new T.Mesh(frameGeo,bezel);frame.position.copy(p);frame.quaternion.copy(Q);if(kind!=='HSI')frame.rotateX(Math.PI/2);group.add(frame);
  const dial=new T.Mesh(shape,new T.MeshBasicMaterial({map:standby[kind].texture,toneMapped:false}));dial.position.copy(p).addScaledVector(NORMAL,.008*S);dial.quaternion.copy(Q);dial.name='Live standby '+kind;group.add(dial);}
 // Source XML CDU mounting offsets with original cosmetic live data/keypad.
 const cq=new T.Quaternion().setFromAxisAngle(X,-59.59*Math.PI/180),cn=new T.Vector3(0,0,1).applyQuaternion(cq);
 for(const x of[-.082,.090]){const p=norm(new T.Vector3(x,.426-.564-.05,-6.613-1.123+.088)),base=new T.Mesh(new T.BoxGeometry(.143*S,.215*S,.009*S),rim);base.position.copy(p);base.quaternion.copy(cq);group.add(base);
  const face=new T.Mesh(new T.PlaneGeometry(.134*S,.203*S),new T.MeshBasicMaterial({map:cdu.texture,toneMapped:false}));face.position.copy(p).addScaledVector(cn,.006*S);face.quaternion.copy(cq);face.name='CDU scenic display and keypad';group.add(face);}
 // Close two lower lining gaps left by the absent exterior fuselage. This
 // original interior lining is below the actual window sill, never in glazing.
 const lining=new T.MeshStandardMaterial({color:0x82786d,roughness:.86,side:T.DoubleSide});
 for(const s of[-1,1]){const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute([s*.463,-.070,-4.90,s*.463,-.070,-4.15,s*.463,-.389,-4.15,s*.463,-.389,-4.90],3));g.setIndex([0,1,2,0,2,3]);g.computeVertexNormals();group.add(new T.Mesh(g,lining));}
 const roll=['L','R'].map(s=>shell.getObjectByName('CitationYokeRoll'+s)),pitch=['L','R'].map(s=>shell.getObjectByName('CitationYokePitch'+s));
 let last=-Infinity;
 function update(f,dt){for(const o of roll)if(o)o.rotation.z=-(f.controlRoll||0)*Math.PI/6;for(const o of pitch)if(o)o.rotation.x=-(f.controlPitch||0)*Math.PI/45;
 if(f.time-last<.13&&f.time>=last&&dt)return;last=f.time;const i=f.instrumentReadout??flightInstruments(f);const stat={ias:Math.max(0,Math.round(i.iasKnots||0)),tas:Math.max(0,Math.round(i.tasKnots||0)),alt:Math.round(i.altitudeFeet??P(f.y)*3.28084),hdg:Math.round(i.headingDeg??((f.heading*180/Math.PI+12.47+360)%360))%360,vs:Math.round(i.verticalFpm??f.vertical*196.85),pitch:f.pitch||0,roll:f.roll||0,mach:i.mach||0,spool:clamp(f.engineSpool??f.throttle??0,0,1),throttle:clamp(f.throttle??0,0,1),gear:f.gear>.8?'DOWN':f.gear<.2?'UP':'TRANSIT'};
 pfd(displays.PFD.ctx,stat);mfd(displays.MFD.ctx,stat);eicas(displays.EICAS.ctx,stat);
 for(const [kind,d]of Object.entries(standby)){const c=d.ctx;c.fillStyle='#101819';c.fillRect(0,0,W,H);c.save();c.translate(W/2,H/2);c.scale(1,H/W);const rad=165;c.strokeStyle='#b6c4b0';c.lineWidth=3;c.beginPath();c.arc(0,0,rad,0,TAU);c.stroke();
  if(kind==='AI'){c.save();c.beginPath();c.arc(0,0,rad-4,0,TAU);c.clip();c.rotate(-stat.roll);const yy=stat.pitch*180;c.fillStyle='#367da8';c.fillRect(-240,-240,480,240+yy);c.fillStyle='#8d6645';c.fillRect(-240,yy,480,240);line(c,-240,yy,240,yy,'#e6e4cc',5);c.restore();line(c,-70,0,-20,0,'#e6d284',7);line(c,20,0,70,0,'#e6d284',7);}
  else{for(let i=0;i<12;i++){const angle=i*TAU/12;line(c,Math.sin(angle)*140,-Math.cos(angle)*140,Math.sin(angle)*160,-Math.cos(angle)*160,'#dce6cd',3);if(i%3===0)ctext(c,kind==='HSI'?['N','E','S','W'][i/3]:String(i*1000),Math.sin(angle)*113,-Math.cos(angle)*113,23,'#cbdac5');}let angle=kind==='HSI'?stat.hdg*Math.PI/180:stat.alt%12000*TAU/12000;line(c,-Math.sin(angle)*28,Math.cos(angle)*28,Math.sin(angle)*134,-Math.cos(angle)*134,'#e8e3be',6);ctext(c,kind==='ALT'?String(stat.alt):String(stat.hdg).padStart(3,'0'),0,82,36,'#e7eacb');}c.restore();d.texture.needsUpdate=true;}
 const c=cdu.ctx;c.fillStyle='#272c2e';c.fillRect(0,0,W,H);c.fillStyle='#07180f';c.fillRect(15,12,W-30,155);ctext(c,'ASTER COAST',W/2,35,22,'#95dca9');ctext(c,'HDG '+String(stat.hdg).padStart(3,'0')+'  IAS '+stat.ias,W/2,77,24,'#83dfa6');ctext(c,'ALT '+stat.alt+' FT',W/2,122,24,'#83dfa6');for(let j=0;j<5;j++)for(let i=0;i<6;i++){const x=12+i*61,y=190+j*55;c.fillStyle='#131a1c';c.fillRect(x,y,53,43);c.strokeStyle='#677477';c.strokeRect(x,y,53,43);ctext(c,'ABCDEF GHIJKL MNOPQR STUVWX YZ0123'.replace(/ /g,'')[j*6+i]||'•',x+26,y+21,20,'#d2ddd0');}cdu.texture.needsUpdate=true;
 for(const d of Object.values(displays))d.texture.needsUpdate=true;}
 return{group,update,sourced:true,eye:citationEye,info:()=>({sourced:true,source:'Citation X PAF GPLv2',screens:5,standbyInstruments:3,scenicCDUs:2,canvasTextures:7,yokeRollNodes:roll.filter(Boolean).length,yokePitchNodes:pitch.filter(Boolean).length,engineData:'approximate arcade indications',geometry:'author-derived flight deck; original live displays'})};
}
