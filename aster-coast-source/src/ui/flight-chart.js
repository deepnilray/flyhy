import {toWorld,toProjected,projectionHeading,FRAME} from '../data/world-frame.js';
import './flight-chart.css';
// N50 code 32 is mixed/uncertain coastline, never a confirmed island.
// Preserve that distinction, but show measured above-water terrain within
// the mixed cell so genuine small skerries agree with the rendered DEM.
const COLORS={0:[36,49,57],32:[34,65,87],64:[44,85,114],128:[69,96,68],255:[30,61,83]};
const MEASURED_SKERRY=[78,109,85];
export function chartTerrainColor(code,height,exactLand=false){
 if(code===32&&(exactLand||(Number.isFinite(height)&&height>.001)))return MEASURED_SKERRY;
 return COLORS[code]??COLORS[0];
}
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
const waypointLabel=p=>Number.isInteger(p?.index)?'WP'+p.index:'WPT';
const validPoint=p=>Number.isFinite(p?.x)&&Number.isFinite(p?.z);
// Use the diagonal distance so turning in heading-up never crops either end.
// Discrete scales avoid re-sampling the coastline on every position change.
export function legFrame(p,target){
 const dest=toProjected(target.x,target.z);
 const span=Math.hypot(dest.east-p.east,dest.north-p.north)*1.46;
 const range=[10000,15000,20000,30000,45000,55000,70000,85000].find(v=>v>=span)??Math.ceil(span/10000)*10000;
 return {east:(p.east+dest.east)/2,north:(p.north+dest.north)/2,range};
}
// Straight-line projection from ground velocity, independent of nose heading.
export function trackPrediction(state,seconds){
 const {track,groundSpeed}=state;
 if(!Number.isFinite(track)||!Number.isFinite(groundSpeed)||groundSpeed<3)return null;
 const distance=seconds*groundSpeed;
 return {x:state.x+distance*Math.sin(track),z:state.z-distance*Math.cos(track)};
}
export function createFlightChart({view,flight,route=()=>null}){
 if(typeof view.coastCode!=='function')throw Error('Chart needs shared coastline classification');
 const panel=create('aside',{class:'flight-chart','aria-label':'Flight chart'}),toggle=create('button',{type:'button','aria-expanded':'false','aria-label':'Open flight chart'}),body=create('div',{class:'chart-body'}),scaleButton=create('button',{type:'button','aria-label':'Change map range'}),orientationButton=create('button',{type:'button','aria-label':'Toggle heading-up chart','aria-pressed':'false'}),canvas=create('canvas',{width:192,height:192,role:'img','aria-label':'North-up flight chart showing aircraft, terrain and airports'}),caption=create('output',{class:'chart-scale'}),nav=create('output',{class:'chart-scale chart-navigation','aria-label':'Active waypoint or airport bearing and distance'});
 toggle.textContent='MAP';scaleButton.textContent='REGION';body.hidden=true;body.append(scaleButton,orientationButton,canvas,caption,nav);panel.append(toggle,body);document.body.append(panel);
 const ctx=canvas.getContext('2d',{alpha:false}),base=document.createElement('canvas');base.width=base.height=96;const bc=base.getContext('2d',{alpha:false}),W=192;let opened=false,mode='LOCAL',dirty=true,last=-Infinity,frame=null,state=null,headingUp=false;
 try{headingUp=localStorage.getItem('aster-coast-chart-heading-up')==='true'}catch{}
 const updateOrientation=()=>{orientationButton.textContent=headingUp?'N UP':'HDG UP';orientationButton.setAttribute('aria-pressed',String(headingUp));orientationButton.setAttribute('aria-label',headingUp?'Switch map to north-up':'Switch map to heading-up');canvas.setAttribute('aria-label',(headingUp?'Heading-up':'North-up')+' chart showing aircraft, terrain and airports. Green: confirmed land. Blue-grey: uncertain shoreline.');canvas.setAttribute('title','Green: confirmed land. Blue-grey: uncertain shoreline.')};updateOrientation();
 const regional={east:455000,north:7560000,range:85000};let raster=null;
 const detailed=()=>mode==='LOCAL'||mode==='FINAL';
 const sampleCount=()=>detailed()?192:160;
 function nextMode(target){
  if(mode==='LOCAL'&&validPoint(target))return 'ROUTE';
  if(mode==='REGION')return 'FINAL';
  return mode==='FINAL'?'LOCAL':'REGION';
 }
 function backingSize(){
  const cssWidth=Math.max(1,canvas.clientWidth||W),dpr=Math.max(1,Math.min(2,Number(globalThis.devicePixelRatio)||1));
  return{cssWidth,pixels:Math.max(W,Math.min(384,Math.ceil(cssWidth*dpr)))};
 }
 function label(text,x,y,color){
  ctx.save();ctx.strokeStyle='#13252e';ctx.lineWidth=1.6;ctx.lineJoin='round';ctx.strokeText(text,x,y);ctx.fillStyle=color;ctx.fillText(text,x,y);ctx.restore();
 }
 function frameFor(p,target){
  if(mode==='FINAL')return {...p,range:3000};
  if(mode==='ROUTE')return legFrame(p,target);
  if(mode==='REGION'&&!headingUp)return regional;
  return {...p,range:mode==='LOCAL'?10000:85000};
 }
 // Only snap the cached coastline to its sampling grid. The chart itself
 // follows the aircraft continuously, even across a cache boundary.
 function prepareRaster(frame,samples){
  const margin=12,step=frame.range/samples;
  const pixels=Math.ceil(samples*(headingUp?Math.SQRT2:1))+2*margin;
  if(raster&&raster.pixels===pixels&&raster.range===frame.range&&
     Math.max(Math.abs(frame.east-raster.east),Math.abs(frame.north-raster.north))<=(margin-1)*step)return;
  const f={east:Math.round(frame.east/step)*step,north:Math.round(frame.north/step)*step,range:frame.range};
  if(base.width!==pixels)base.width=base.height=pixels;const image=bc.createImageData(pixels,pixels);for(let y=0;y<pixels;y++)for(let x=0;x<pixels;x++){
  const e=f.east+(x+.5-pixels/2)*f.range/samples,n=f.north-(y+.5-pixels/2)*f.range/samples,world=toWorld(e,n),code=view.coastCode(world.x,world.z),i=(y*pixels+x)*4,c=chartTerrainColor(code,code===32?flight.rawHeight?.(world.x,world.z):undefined,code===32&&view.chartExactLand?.(world.x,world.z));image.data[i]=c[0];image.data[i+1]=c[1];image.data[i+2]=c[2];image.data[i+3]=255;
 }bc.putImageData(image,0,0);raster={...f,pixels};}
 const project=(obj,rotation)=>{const p=toProjected(obj.x,obj.z);return chartPoint(frame,p.east,p.north,W,rotation)};
 function draw(){
  if(!opened||!state)return;
  const target=route();
  if(mode==='ROUTE'&&!validPoint(target))mode='REGION';
  const nextRange=nextMode(target);
  if(scaleButton.textContent!==nextRange)scaleButton.textContent=nextRange;
  scaleButton.setAttribute('aria-label','Switch chart to '+nextRange.toLowerCase()+' view');
  const p=toProjected(state.x,state.z),next=frameFor(p,target),samples=sampleCount(),backing=backingSize();
  if(canvas.width!==backing.pixels)canvas.width=canvas.height=backing.pixels;
  ctx.setTransform(backing.pixels/W,0,0,backing.pixels/W,0,0);
  frame=next;prepareRaster(frame,samples);
  const azimuth=Number.isFinite(state.heading)?projectionHeading(state.heading):0,rotation=headingUp?azimuth:0;
  ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='medium';
  const rasterSize=W*raster.pixels/samples;
  const [cx,cy]=chartPoint(frame,raster.east,raster.north,W,rotation);
  ctx.save();ctx.translate(cx,cy);ctx.rotate(-rotation);
  ctx.drawImage(base,-rasterSize/2,-rasterSize/2,rasterSize,rasterSize);ctx.restore();
  ctx.font='bold '+Math.max(10,Math.min(16,Math.ceil(8.5*W/backing.cssWidth)))+'px ui-monospace,monospace';ctx.textBaseline='middle';
  ctx.fillStyle=css;label('N',7,9,css);ctx.save();ctx.translate(14,27);ctx.rotate(-rotation);ctx.beginPath();ctx.moveTo(0,-8);ctx.lineTo(4,3);ctx.lineTo(-4,3);ctx.closePath();ctx.fill();ctx.restore();
  const [ax,ay]=project(state,rotation);
  if(target&&Number.isFinite(target.x)&&Number.isFinite(target.z)){const [tx,ty]=project(target,rotation);ctx.strokeStyle='#f2d68b';ctx.lineWidth=1.2;ctx.setLineDash([4,4]);ctx.beginPath();ctx.moveTo(ax,ay);ctx.lineTo(tx,ty);ctx.stroke();ctx.setLineDash([])}
  const selected=target?.destination?flight.airfields.find(a=>a.id===target.destination):!target?flight.airfields.reduce((best,a)=>!best||Math.hypot(a.x-state.x,a.z-state.z)<Math.hypot(best.x-state.x,best.z-state.z)?a:best,null):null;
  for(const a of flight.airfields){const [x,y]=project(a,rotation);const margin=detailed()?(a.runwayLength||0)*W/(2*frame.range):0;
   if(x<-margin||y<-margin||x>W+margin||y>W+margin)continue;ctx.strokeStyle=a===selected?'#fff4cf':'#edce84';ctx.lineWidth=2;
   if(detailed()&&Number.isFinite(a.runwayLength)&&a.runwayLength>0){
    const [p,q]=runwayThresholds(a).map(t=>project(t,rotation)),dx=q[0]-p[0],dy=q[1]-p[1],l=Math.hypot(dx,dy);
    const u=dx/l,v=dy/l;
    const ends=runwayEndpoints(a).map(t=>project(t,rotation));
    if(mode==='FINAL'){
     // Geometric runway extensions only. Don't suggest a cleared approach.
     ctx.save();ctx.strokeStyle='#c2e6f1';ctx.lineWidth=1;ctx.setLineDash([5,4]);
     ctx.beginPath();
     for(const [i,sign] of [[0,-1],[1,1]]){
      const [ex,ey]=ends[i];ctx.moveTo(ex,ey);ctx.lineTo(ex+sign*u*W,ey+sign*v*W);
     }
     ctx.stroke();ctx.restore();
     ctx.strokeStyle='#182c36';ctx.lineWidth=7;ctx.beginPath();ctx.moveTo(...ends[0]);ctx.lineTo(...ends[1]);ctx.stroke();
     ctx.strokeStyle='#fff4cf';ctx.lineWidth=3;
    }
    ctx.beginPath();ctx.moveTo(...ends[0]);ctx.lineTo(...ends[1]);ctx.stroke();
    const tick=mode==='FINAL'?5:3;ctx.lineWidth=1.3;ctx.beginPath();for(const [tx,ty] of [p,q]){ctx.moveTo(tx-v*tick,ty+u*tick);ctx.lineTo(tx+v*tick,ty-u*tick)}ctx.stroke();
   }else{ctx.beginPath();ctx.moveTo(x-4,y);ctx.lineTo(x+4,y);ctx.moveTo(x,y-4);ctx.lineTo(x,y+4);ctx.stroke();}
   if(x<2||y<2||x>W-2||y>W-2)continue;
   const airportLabel=a.id==='airport'?'ENSH':'ENLK';label(airportLabel,Math.max(3,Math.min(W-ctx.measureText(airportLabel).width-3,x+7)),Math.max(9,y-10),'#f5dfad');}
  const checkpoint=target?.type==='checkpoint'&&validPoint(target)?target:null;
  const waypoint=checkpoint??target?.optionalWaypoint;
  if(validPoint(waypoint)){
   const [x,y]=project(waypoint,rotation);
   if(x>5&&y>5&&x<W-5&&y<W-5&&Math.hypot(x-ax,y-ay)>10){
    const color=checkpoint?'#ffdc82':'#b7cddd';
    ctx.save();ctx.strokeStyle=color;ctx.lineWidth=1.5;ctx.fillStyle='#142736';
    ctx.beginPath();ctx.moveTo(x,y-4);ctx.lineTo(x+4,y);ctx.lineTo(x,y+4);ctx.lineTo(x-4,y);ctx.closePath();ctx.fill();ctx.stroke();ctx.restore();
    const text=checkpoint?waypointLabel(waypoint):'OPT',width=ctx.measureText(text).width;
    const right=x+width+9<W&&(x>ax||x-width<9);
    label(text,right?x+7:x-width-7,Math.min(W-9,Math.max(9,y+1)),color);
   }
  }
  const active=checkpoint??selected;
  const navData=active&&Number.isFinite(state.heading)?airportNavigation(state,active):null;
  const ident=checkpoint?waypointLabel(checkpoint):selected?.id==='airport'?'ENSH':'ENLK';
  nav.setAttribute('aria-label',checkpoint?'Bearing and distance to '+(checkpoint.name||ident):'Airport bearing and distance');
  if(nav.hidden!==!navData)nav.hidden=!navData;
  const navText=navData?ident+' · '+(Math.round(navData.course)%360).toString().padStart(3,'0')+'° · '+navData.distanceNm.toFixed(1)+' NM':'';
  if(nav.textContent!==navText)nav.textContent=navText;
  const seconds=mode==='FINAL'?10:30;
  const prediction=detailed()&&trackPrediction(state,seconds);
  if(prediction){
   const [tx,ty]=project(prediction,rotation);
   const length=Math.hypot(tx-ax,ty-ay);
   if(length>9){
    const u=(tx-ax)/length,v=(ty-ay)/length;
    ctx.save();ctx.beginPath();ctx.moveTo(ax,ay);ctx.lineTo(tx,ty);
    ctx.moveTo(tx-v*3,ty+u*3);ctx.lineTo(tx+v*3,ty-u*3);
    ctx.strokeStyle='#143440';ctx.lineWidth=3;ctx.stroke();
    ctx.strokeStyle='#72e4ff';ctx.lineWidth=1.6;ctx.stroke();
    const text='TRK +'+seconds+'s';
    label(text,W-ctx.measureText(text).width-5,W-11,'#93edff');
    ctx.restore();
   }
  }
  const angle=azimuth-rotation;
  ctx.save();ctx.translate(ax,ay);ctx.rotate(angle);ctx.fillStyle='#fff';ctx.strokeStyle='#1b3039';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(0,-6);ctx.lineTo(4,5);ctx.lineTo(0,3);ctx.lineTo(-4,5);ctx.closePath();ctx.fill();ctx.stroke();ctx.restore();
  const km=mode==='FINAL'?0.5:frame.range<=15000?2:frame.range<=30000?5:frame.range<=70000?10:20,w=km*1000*W/frame.range;ctx.strokeStyle='#e0f1f5';ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(7,W-9);ctx.lineTo(7+w,W-9);ctx.moveTo(7,W-12);ctx.lineTo(7,W-6);ctx.moveTo(7+w,W-12);ctx.lineTo(7+w,W-6);ctx.stroke();ctx.fillStyle=css;label(km<1?'500 m':km+' km',7,W-18,css);caption.textContent=mode+' · '+(frame.range/1000)+' KM'+' · '+(headingUp?'HDG':'N');
 }
 // The utility tray, chart and radio share screen space. Close through
 // the existing toggles so map state and radio playback stay in sync.
 const utilities=document.querySelector?.('.flight-secondary');
 const summary=utilities?.querySelector('summary');
 const closePanels=()=>{
  if(!utilities.open)panel.querySelector('button[aria-expanded="true"]')?.click();
 };
 if(utilities){
  summary?.addEventListener('click',closePanels);
  panel.addEventListener('click',event=>{
   if(event.target.closest('button[aria-expanded]'))utilities.open=false;
  },true);
 }
 toggle.addEventListener('click',()=>{opened=!opened;body.hidden=!opened;toggle.setAttribute('aria-expanded',String(opened));toggle.textContent=opened?'HIDE':'MAP';if(opened){dirty=true;draw()}});
 scaleButton.addEventListener('click',()=>{mode=nextMode(route());dirty=true;draw()});
 orientationButton.addEventListener('click',()=>{headingUp=!headingUp;try{localStorage.setItem('aster-coast-chart-heading-up',String(headingUp))}catch{}updateOrientation();dirty=true;draw()});
 return{reset(){state=null;dirty=true;last=-Infinity;mode='LOCAL';opened=false;body.hidden=true;toggle.setAttribute('aria-expanded','false');toggle.textContent='MAP'},update(next,ms,activity){state=next;if(!opened)return;if(activity?.refresh||dirty||ms-last>500){dirty=false;last=ms;draw()}},dispose(){summary?.removeEventListener('click',closePanels);panel.remove()}};
}
