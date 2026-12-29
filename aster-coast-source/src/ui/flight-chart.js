import {toWorld,toProjected} from '../data/world-frame.js';
import './flight-chart.css';
const COLORS={0:[36,49,57],32:[53,78,76],64:[44,85,114],128:[69,96,68],255:[30,61,83]};
const css='#d4e9ef';
const create=(tag,attrs={})=>{let e=document.createElement(tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);return e};
export function createFlightChart({view,flight,route=()=>null}){
 if(typeof view.coastCode!=='function')throw Error('Chart needs shared coastline classification');
 const panel=create('aside',{class:'flight-chart','aria-label':'Flight chart'}),toggle=create('button',{type:'button','aria-expanded':'false','aria-label':'Open flight chart'}),body=create('div',{class:'chart-body'}),scaleButton=create('button',{type:'button','aria-label':'Change map range'}),canvas=create('canvas',{width:192,height:192,role:'img','aria-label':'North-up chart showing aircraft, actual terrain and airports'}),caption=create('output',{class:'chart-scale'});
 toggle.textContent='MAP';scaleButton.textContent='REGION';body.hidden=true;body.append(scaleButton,canvas,caption);panel.append(toggle,body);document.body.append(panel);
 const ctx=canvas.getContext('2d',{alpha:false}),base=document.createElement('canvas');base.width=base.height=96;const bc=base.getContext('2d',{alpha:false}),W=canvas.width;let opened=false,local=true,dirty=true,last=-Infinity,frame=null,state=null;
 const regional={east:455000,north:7560000,range:85000};const key=(p)=>[p.east,p.north,p.range].join('/');
 const pixels=base.width;
 function frameFor(p){if(!local)return regional;const grid=1000;return{east:Math.round(p.east/grid)*grid,north:Math.round(p.north/grid)*grid,range:10000}}
 function build(f){const image=bc.createImageData(pixels,pixels);for(let y=0;y<pixels;y++)for(let x=0;x<pixels;x++){
  const e=f.east+(x+.5-pixels/2)*f.range/pixels,n=f.north-(y+.5-pixels/2)*f.range/pixels,world=toWorld(e,n),code=view.coastCode(world.x,world.z),i=(y*pixels+x)*4,c=COLORS[code]??COLORS[0];image.data.set([...c,255],i);
 }bc.putImageData(image,0,0);frame=f;}
 const xy=(e,n)=>[(e-frame.east)*W/frame.range+W/2,(frame.north-n)*W/frame.range+W/2];
 const project=(obj)=>{const p=toProjected(obj.x,obj.z);return xy(p.east,p.north)};
 function draw(){
  if(!opened||!state)return;
  const p=toProjected(state.x,state.z),next=frameFor(p);if(!frame||key(next)!==key(frame))build(next);
  ctx.imageSmoothingEnabled=false;ctx.drawImage(base,0,0,W,W);ctx.font='bold 10px ui-monospace,monospace';ctx.textBaseline='middle';
  ctx.fillStyle=css;ctx.fillText('N',7,9);ctx.beginPath();ctx.moveTo(8,15);ctx.lineTo(12,21);ctx.lineTo(4,21);ctx.closePath();ctx.fill();
  const [ax,ay]=project(state),target=route();
  if(target&&Number.isFinite(target.x)&&Number.isFinite(target.z)){const [tx,ty]=project(target);ctx.strokeStyle='#f2d68b';ctx.lineWidth=1.2;ctx.setLineDash([4,4]);ctx.beginPath();ctx.moveTo(ax,ay);ctx.lineTo(tx,ty);ctx.stroke();ctx.setLineDash([])}
  const beacon=target?.optionalWaypoint;
  canvas.setAttribute('aria-label','North-up chart with airports'+(beacon?' and optional checkpoint '+beacon.name:''));
  if(beacon){
   const [x,y]=project(beacon);
   if(x>=0&&x<W&&y>=0&&y<W){
    ctx.save();ctx.translate(x,y);ctx.rotate(Math.PI/4);
    ctx.strokeStyle='#a4f3dd';ctx.lineWidth=1.6;ctx.strokeRect(-3,-3,6,6);ctx.restore();
    ctx.fillStyle='#a4f3dd';const label=beacon.name+' (opt)';
    ctx.fillText(label,Math.max(3,Math.min(W-ctx.measureText(label).width-3,x+6)),Math.min(W-9,y+11));
   }
  }
  for(const a of flight.airfields){const [x,y]=project(a);if(x<2||y<2||x>W-2||y>W-2)continue;ctx.strokeStyle='#edce84';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x-4,y);ctx.lineTo(x+4,y);ctx.moveTo(x,y-4);ctx.lineTo(x,y+4);ctx.stroke();ctx.fillStyle='#f5dfad';ctx.fillText(a.id==='airport'?'ENSH':'ENLK',Math.min(W-27,x+7),Math.max(7,y-8));}
  const angle=(state.heading*180/Math.PI+12.47)*Math.PI/180;
  ctx.save();ctx.translate(ax,ay);ctx.rotate(angle);ctx.fillStyle='#fff';ctx.strokeStyle='#1b3039';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(0,-6);ctx.lineTo(4,5);ctx.lineTo(0,3);ctx.lineTo(-4,5);ctx.closePath();ctx.fill();ctx.stroke();ctx.restore();
  const km=local?2:20,w=km*1000*W/frame.range;ctx.strokeStyle='#e0f1f5';ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(7,W-9);ctx.lineTo(7+w,W-9);ctx.moveTo(7,W-12);ctx.lineTo(7,W-6);ctx.moveTo(7+w,W-12);ctx.lineTo(7+w,W-6);ctx.stroke();ctx.fillStyle=css;ctx.fillText(km+' km',7,W-18);caption.textContent=local?'LOCAL · 10 KM':'REGION · 85 KM';
 }
 toggle.addEventListener('click',()=>{opened=!opened;body.hidden=!opened;toggle.setAttribute('aria-expanded',String(opened));toggle.textContent=opened?'HIDE':'MAP';toggle.setAttribute('aria-label',opened?'Close flight chart':'Open flight chart');if(opened){dirty=true;draw()}});
 scaleButton.addEventListener('click',()=>{local=!local;scaleButton.textContent=local?'REGION':'LOCAL';dirty=true;draw()});
 return{update(next,ms){state=next;if(!opened)return;if(dirty||ms-last>500){dirty=false;last=ms;draw()}},dispose(){panel.remove()}};
}
