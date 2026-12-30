// Original compact AC-07 instrument-panel page. Reuses the existing 512x108
// display, mesh and texture. All numbers reflect actual simulation state.
const DEG=Math.PI/180,finite=Number.isFinite,clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const rounded=(x,step=1)=>finite(x)?Number((Math.round(x/step)*step).toFixed(step===.1?1:step===.5?1:0)):null;
const heading=x=>finite(x)?((Math.round(x)%360)+360)%360:null;
const number=x=>x===null?'—':String(x),hdg=x=>x===null?'—':String(x).padStart(3,'0');
const signed=x=>x===null?'—':(x>0?'+':'')+String(x);
export function ac07PanelState(f,m){
 const pitch=rounded(finite(m.pitchDeg)?m.pitchDeg:finite(f.pitch)?f.pitch/DEG:null,.5),bank=rounded(finite(m.bankDeg)?m.bankDeg:finite(f.roll)?f.roll/DEG:null,.5);
 const native=f.fdmModel==='ac07-jsbsim',trim= native?rounded(finite(f.trimNorm)?f.trimNorm*100:null):rounded(finite(f.trimAlpha)?f.trimAlpha/DEG:null,.1);
 const flap=rounded(finite(f.flaps)?clamp(f.flaps,0,1)*100:null),slip=native&&finite(f.beta)&&finite(m.iasKnots)&&m.iasKnots>15?rounded(f.beta/DEG,.5):null;
 const s={speedKind:['IAS','TAS','GS'].includes(m.speedKind)?m.speedKind:'SPD',speed:rounded(m.speedKnots),alt:rounded(m.altitudeFeet),hdg:heading(m.headingDeg),trk:heading(m.trackDeg),pitch,bank,trim,trimUnit:native?'%':'°',flap,slip};
 return {...s,key:JSON.stringify(s)};
}
// Body attitude via actual world-up projection. With positive game bank (left
// wing down), the horizon slopes down right on a y-down Canvas. Nose-up lowers
// the horizon. This is directly the inverse aircraft orientation, not a HUD
// cosmetic guess or a simulated turn/slip ball.
export function ac07Horizon(pitchDeg,bankDeg,focal=40){
 const p=clamp(pitchDeg,-89.9,89.9)*DEG,r=bankDeg*DEG;
 return {rotation:r,offset:focal*Math.tan(p),up:[Math.sin(r)*Math.cos(p),Math.cos(r)*Math.cos(p),-Math.sin(p)]};
}
const palette={base:'#122a2b',border:'#597574',dim:'#a8c7b8',value:'#f0e1a1',sky:'#447ca0',earth:'#806547',white:'#e6e8da',gold:'#eed696'};
function fit(c,text,x,y,width,size=16,color=palette.dim,weight='600'){
 c.fillStyle=color;c.textAlign='left';c.textBaseline='alphabetic';let n=size;c.font=`${weight} ${n}px monospace`;while(n>10&&c.measureText(text).width>width){n--;c.font=`${weight} ${n}px monospace`;}c.fillText(text,x,y,width);
}
function line(c,x1,y1,x2,y2,color=palette.border,w=1){c.strokeStyle=color;c.lineWidth=w;c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2);c.stroke();}
export function drawAc07Panel(c,s){
 c.fillStyle=palette.base;c.fillRect(0,0,512,108);
 // Original primary status values retain distinct labeled fields. Additional
 // configuration is in the PANEL sightline only; WIDE remains exactly intact.
 const fields=[
  [s.speedKind+' '+number(s.speed)+' KT',7,28,144,22],['HDG '+hdg(s.hdg)+'°',157,28,151,22],
  ['ALT '+number(s.alt)+' FT',7,61,144,20],['TRIM '+signed(s.trim)+(s.trim===null?'':s.trimUnit),157,61,151,22],
  ['FLAP '+number(s.flap)+(s.flap===null?'':'%'),7,95,144,22],['TRK '+hdg(s.trk)+'°',157,95,151,22]
 ];
 for(const [text,x,y,w,size] of fields)fit(c,text,x,y,w,size,palette.value,'bold');
 line(c,7,35,308,35);line(c,7,68,308,68);line(c,152,5,152,103);line(c,311,4,311,104);
 const cx=410,cy=37,focal=34,left=316,top=5,width=190,height=64;
 c.fillStyle='#0e1a20';c.fillRect(left,top,width,height);c.save();c.beginPath();c.rect(left,top,width,height);c.clip();
 if(s.pitch!==null&&s.bank!==null){const h=ac07Horizon(s.pitch,s.bank,focal);c.translate(cx,cy);c.rotate(h.rotation);const y=clamp(h.offset,-250,250);c.fillStyle=palette.sky;c.fillRect(-400,-400,800,400+y);c.fillStyle=palette.earth;c.fillRect(-400,y,800,400-y);line(c,-400,y,400,y,palette.white,1.6);
  // The moving pitch ladder represents actual degrees relative to horizon.
  for(let mark=-30;mark<=30;mark+=10){if(mark===0)continue;const py=focal*Math.tan(clamp(s.pitch-mark,-89,89)*DEG);if(Math.abs(py)>120)continue;const l=mark%20===0?19:11;line(c,-l,py,l,py,palette.white,1.1);}
 }
 c.restore();
 if(s.pitch===null||s.bank===null){fit(c,'ATT —',left+25,cy+4,105,18);}
 else{
  // Fixed aircraft reference remains at the optical center of the indicator.
  line(c,cx-31,cy,cx-10,cy,palette.gold,2);line(c,cx+10,cy,cx+31,cy,palette.gold,2);line(c,cx-10,cy,cx-4,cy+4,palette.gold,2);line(c,cx+10,cy,cx+4,cy+4,palette.gold,2);line(c,cx-4,cy+4,cx,cy,palette.gold,2);line(c,cx+4,cy+4,cx,cy,palette.gold,2);
 }
 c.strokeStyle=palette.border;c.lineWidth=1;c.strokeRect(left,top,width,height);
 const bank=s.bank===null?'—':Math.abs(s.bank)<.5?'0°':(s.bank>0?'L':'R')+Math.abs(s.bank)+'°';const pitch=s.pitch===null?'—':signed(s.pitch)+'°';fit(c,'P '+pitch+'  '+bank,left+2,86,width-4,18,palette.value,'bold');fit(c,'SLIP '+signed(s.slip)+(s.slip===null?'':'°'),left+2,104,width-4,17,palette.dim,'bold');
}
