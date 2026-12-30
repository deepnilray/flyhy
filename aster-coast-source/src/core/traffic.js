// Fictional VFR traffic, driven by simulation time. No wall-clock movement
// during a pause, no tracking service, no physical collision authority.
export function circuitAt(field,time=0){
 const west=field.id==='leknes',r=west?1950:1600,v=west?55:49;
 const t=(Number.isFinite(time)?time:0)*v/r+(west?2.8:1.8);
 return {id:west?'Fjord 32':'Coast 71',x:field.x+r*Math.cos(t),z:field.z+r*Math.sin(t),
  y:west?1150:1050,heading:t+Math.PI,bank:Math.atan(v*v/(9.80665*r)),speed:v};
}
export function trafficReport(s,field){
 const other=circuitAt(field,s.time),dx=other.x-s.x,dz=other.z-s.z;
 const distance=Math.hypot(dx,dz),clock=(Math.round((Math.atan2(dx,-dz)-s.heading)*6/Math.PI)%12+12)%12||12;
 const height=Math.round((other.y-s.y)*3.28084/100)*100;
 const location=distance<80?'overlapping position':clock+' o’clock, '+(distance/1852).toFixed(1)+' NM';
 return {other,clock,distance,height,text:other.id+', '+location+', '+(height===0?'same altitude':Math.abs(height)+' ft '+(height>0?'above':'below'))+'.'};
}
