import {toWorld,toProjected,projectionHeading,FRAME} from '../data/world-frame.js';
import './flight-chart.css';
const COLORS={0:[36,49,57],32:[53,78,76],64:[44,85,114],128:[69,96,68],255:[30,61,83]};
const css='#d4e9ef';
const create=(tag,attrs={})=>{let e=document.createElement(tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);return e};
// Project through the same UTM grid basis as the coastline and airport data.
// Rotation is the projected aircraft heading, not the compass display correction.
export function chartPoint(frame,east,north,width,rotation=0){
 const x=(east-frame.east)*width/frame.range,y=(frame.north-north)*width/frame.range;
 const c=Math.cos(rotation),s=Math.sin(rotation);
 return [width/2+x*c+y*s,width/2-x*s+y*c];
}
function runwayEndsAt(a,t){
 const h=Number(a.heading)||0,s=Math.sin(h),c=Math.cos(h);
 return [{x:a.x-s*t,z:a.z+c*t},{x:a.x+s*t,z:a.z-c*t}];
}
export function runwayThresholds(a){return runwayEndsAt(a,Number(a.threshold)||Number(a.runwayLength)/2)}
export function runwayEndpoints(a){return runwayEndsAt(a,Number(a.runwayLength)/2)}
export function airportNavigation(state,a){
 const dx=a.x-state.x,dz=a.z-state.z,distanceNm=Math.hypot(dx,dz)/1852;
 const wrap=x=>((x%360)+360)%360;
 const worldCourse=Math.atan2(dx,-dz)*180/Math.PI,worldHeading=state.heading*180/Math.PI;
 const relative=((worldCourse-worldHeading+540)%360)-180;
 const heading=Number.isFinite(state.trueHeadingDeg)?state.trueHeadingDeg:wrap(worldHeading+FRAME.headingCorrectionDeg);
 const course=wrap(heading+relative);
 return {course,relative,distanceNm};
}
export function createFlightChart({view,flight,route=()=>null}){
 if(typeof view.coastCode!=='function')throw Error('Chart needs shared coastline classification');
 const panel=create('aside',{class:'flight-chart','aria-label':'Flight chart'}),toggle=create('button',{type:'button','aria-expanded':'false','aria-label':'Open flight chart'}),body=create('div',{class:'chart-body'}),scaleButton=create('button',{type:'button','aria-label':'Change map range'}),orientationButton=create('button',{type:'button','aria-label':'Toggle heading-up chart','aria-pressed':'false'}),canvas=create('canvas',{width:192,height:192,role:'img','aria-label':'North-up chart showing aircraft, actual terrain and airports'}),caption=create('output',{class:'chart-scale'}),nav=create('output',{class:'chart-scale chart-navigation','aria-label':'Airport bearing and distance'});
 toggle.textContent='MAP';scaleButton.textContent='REGION';body.hidden=true;body.append(scaleButton,orientationButton,canvas,caption,nav);panel.append(toggle,body);document.body.append(panel);
 const ctx=canvas.getContext('2d',{alpha:false}),base=document.createElement('canvas');base.width=base.height=96;const bc=base.getContext('2d',{alpha:false}),W=192;let opened=false,local=true,dirty=true,last=-Infinity,frame=null,state=null,headingUp=false;
 try{headingUp=localStorage.getItem('aster-coast-chart-heading-up')==='true'}catch{}
 const updateOrientation=()=>{orientationButton.textContent=headingUp?'N UP':'HDG UP';orientationButton.setAttribute('aria-pressed',String(headingUp));orientationButton.setAttribute('aria-label',headingUp?'Switch map to north-up':'Switch map to heading-up');canvas.setAttribute('aria-label',(headingUp?'Heading-up':'North-up')+' chart showing aircraft, actual terrain and airports')};updateOrientation();
 const regional={east:455000,north:7560000,range:85000};const key=(p)=>[p.east,p.north,p.range].join('/');
 const sampleCount=()=>local?192:160;
 function backingSize(){
  const cssWidth=Math.max(1,canvas.clientWidth||W),dpr=Math.max(1,Math.min(2,Number(globalThis.devicePixelRatio)||1));
  return{cssWidth,pixels:Math.max(W,Math.min(384,Math.ceil(cssWidth*dpr)))};
 }
 function label(text,x,y,color){
  ctx.save();ctx.strokeStyle='#13252e';ctx.lineWidth=1.6;ctx.lineJoin='round';ctx.strokeText(text,x,y);ctx.fillStyle=color;ctx.fillText(text,x,y);ctx.restore();
 }
 function frameFor(p){if(!local&&!headingUp)return regional;const grid=local?1000:10000;return{east:Math.round(p.east/grid)*grid,north:Math.round(p.north/grid)*grid,range:local?10000:85000}}
 function build(f,samples){const pixels=headingUp?Math.ceil(samples*Math.SQRT2):samples;if(base.width!==pixels)base.width=base.height=pixels;const image=bc.createImageData(pixels,pixels);for(let y=0;y<pixels;y++)for(let x=0;x<pixels;x++){
  const e=f.east+(x+.5-pixels/2)*f.range/samples,n=f.north-(y+.5-pixels/2)*f.range/samples,world=toWorld(e,n),code=view.coastCode(world.x,world.z),i=(y*pixels+x)*4,c=COLORS[code]??COLORS[0];image.data[i]=c[0];image.data[i+1]=c[1];image.data[i+2]=c[2];image.data[i+3]=255;
 }bc.putImageData(image,0,0);frame={...f,pixels,samples};}
 const project=(obj,rotation)=>{const p=toProjected(obj.x,obj.z);return chartPoint(frame,p.east,p.north,W,rotation)};
 function draw(){
  if(!opened||!state)return;
  const p=toProjected(state.x,state.z),next=frameFor(p),samples=sampleCount(),backing=backingSize();
  if(canvas.width!==backing.pixels)canvas.width=canvas.height=backing.pixels;
  ctx.setTransform(backing.pixels/W,0,0,backing.pixels/W,0,0);
  if(!frame||key(next)!==key(frame)||frame.samples!==samples||frame.pixels!==(headingUp?Math.ceil(samples*Math.SQRT2):samples))build(next,samples);
  const azimuth=Number.isFinite(state.heading)?projectionHeading(state.heading):0,rotation=headingUp?azimuth:0;
  ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='medium';const rasterSize=W*frame.pixels/samples;ctx.save();ctx.translate(W/2,W/2);ctx.rotate(-rotation);ctx.drawImage(base,-rasterSize/2,-rasterSize/2,rasterSize,rasterSize);ctx.restore();ctx.font='bold '+Math.max(10,Math.min(16,Math.ceil(8.5*W/backing.cssWidth)))+'px ui-monospace,monospace';ctx.textBaseline='middle';
  ctx.fillStyle=css;label('N',7,9,css);ctx.save();ctx.translate(14,27);ctx.rotate(-rotation);ctx.beginPath();ctx.moveTo(0,-8);ctx.lineTo(4,3);ctx.lineTo(-4,3);ctx.closePath();ctx.fill();ctx.restore();
  const [ax,ay]=project(state,rotation),target=route();
  if(target&&Number.isFinite(target.x)&&Number.isFinite(target.z)){const [tx,ty]=project(target,rotation);ctx.strokeStyle='#f2d68b';ctx.lineWidth=1.2;ctx.setLineDash([4,4]);ctx.beginPath();ctx.moveTo(ax,ay);ctx.lineTo(tx,ty);ctx.stroke();ctx.setLineDash([])}
  const selected=target?.destination?flight.airfields.find(a=>a.id===target.destination):!target?flight.airfields.reduce((best,a)=>!best||Math.hypot(a.x-state.x,a.z-state.z)<Math.hypot(best.x-state.x,best.z-state.z)?a:best,null):null;
  for(const a of flight.airfields){const [x,y]=project(a,rotation);if(x<2||y<2||x>W-2||y>W-2)continue;ctx.strokeStyle=a===selected?'#fff4cf':'#edce84';ctx.lineWidth=2;
   if(local&&Number.isFinite(a.runwayLength)&&a.runwayLength>0){
    const [p,q]=runwayThresholds(a).map(t=>project(t,rotation)),dx=q[0]-p[0],dy=q[1]-p[1],l=Math.hypot(dx,dy);
    const u=dx/l,v=dy/l;
    const ends=runwayEndpoints(a).map(t=>project(t,rotation));
    ctx.beginPath();ctx.moveTo(...ends[0]);ctx.lineTo(...ends[1]);ctx.stroke();
    ctx.lineWidth=1.3;ctx.beginPath();for(const [tx,ty] of [p,q]){ctx.moveTo(tx-v*3,ty+u*3);ctx.lineTo(tx+v*3,ty-u*3)}ctx.stroke();
   }else{ctx.beginPath();ctx.moveTo(x-4,y);ctx.lineTo(x+4,y);ctx.moveTo(x,y-4);ctx.lineTo(x,y+4);ctx.stroke();}
   const airportLabel=a.id==='airport'?'ENSH':'ENLK';label(airportLabel,Math.max(3,Math.min(W-ctx.measureText(airportLabel).width-3,x+7)),Math.max(9,y-10),'#f5dfad');}
  const navData=selected&&Number.isFinite(state.heading)?airportNavigation(state,selected):null;
  if(nav.hidden!==!navData)nav.hidden=!navData;
  const navText=navData?(selected.id==='airport'?'ENSH':'ENLK')+' · '+(Math.round(navData.course)%360).toString().padStart(3,'0')+'° · '+navData.distanceNm.toFixed(1)+' NM':'';
  if(nav.textContent!==navText)nav.textContent=navText;
  const angle=azimuth-rotation;
  ctx.save();ctx.translate(ax,ay);ctx.rotate(angle);ctx.fillStyle='#fff';ctx.strokeStyle='#1b3039';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(0,-6);ctx.lineTo(4,5);ctx.lineTo(0,3);ctx.lineTo(-4,5);ctx.closePath();ctx.fill();ctx.stroke();ctx.restore();
  const km=local?2:20,w=km*1000*W/frame.range;ctx.strokeStyle='#e0f1f5';ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(7,W-9);ctx.lineTo(7+w,W-9);ctx.moveTo(7,W-12);ctx.lineTo(7,W-6);ctx.moveTo(7+w,W-12);ctx.lineTo(7+w,W-6);ctx.stroke();ctx.fillStyle=css;label(km+' km',7,W-18,css);caption.textContent=(local?'LOCAL · 10 KM':'REGION · 85 KM')+' · '+(headingUp?'HDG':'N');
 }
 toggle.addEventListener('click',()=>{opened=!opened;body.hidden=!opened;toggle.setAttribute('aria-expanded',String(opened));toggle.textContent=opened?'HIDE':'MAP';if(opened){dirty=true;draw()}});
 scaleButton.addEventListener('click',()=>{local=!local;scaleButton.textContent=local?'REGION':'LOCAL';dirty=true;draw()});
 orientationButton.addEventListener('click',()=>{headingUp=!headingUp;try{localStorage.setItem('aster-coast-chart-heading-up',String(headingUp))}catch{}updateOrientation();dirty=true;draw()});
 return{update(next,ms){state=next;if(!opened)return;if(dirty||ms-last>500){dirty=false;last=ms;draw()}},dispose(){panel.remove()}};
}
