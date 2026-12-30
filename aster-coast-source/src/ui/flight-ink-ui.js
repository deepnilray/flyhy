import {toProjected} from '../data/world-frame.js';
const OUTCOME={delivered:'DELIVERED · accepted receipt',failed:'FAILED · no delivery credit',interrupted:'INTERRUPTED',landed:'FREE FLIGHT · landed',crashed:'FREE FLIGHT · crashed'};
const el=(tag,text='',attrs={})=>{const n=document.createElement(tag);if(text)n.textContent=text;for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);return n};
const svg=(tag,attrs={})=>{const n=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));return n};
const secs=t=>{const n=Math.max(0,Math.floor(t));return [Math.floor(n/3600),Math.floor(n/60)%60,n%60].map(v=>String(v).padStart(2,'0')).join(':')};
export function createFlightInkUI({logs,pause}){
 const css=el('style');css.textContent=`
 .ink-button{min-height:44px;touch-action:manipulation}.ink-menu{width:100%;margin-top:6px}body[data-running=true] .ink-menu{display:none}.ink-dialog [hidden]{display:none!important}.ink-dialog{box-sizing:border-box;width:min(660px,calc(100% - 24px));max-height:90dvh;overflow:auto;padding:18px;color:#e3e8e5;border:1px solid #8e8467;border-radius:10px;background:#10232a;box-shadow:0 24px 80px #000a;font:14px/1.5 system-ui,sans-serif}.ink-dialog::backdrop{background:#071013b0}
 .ink-dialog h2{margin:0;color:#dec086;font-size:1.5rem;font-weight:650;letter-spacing:.04em}.ink-head{display:flex;align-items:center;justify-content:space-between;gap:12px}.ink-dialog button,.ink-dialog select{box-sizing:border-box;min-height:44px;color:#e3e8e5;background:#1c333c;border:1px solid #80909a;border-radius:6px;font:inherit;padding:7px 12px}.ink-dialog button{cursor:pointer}.ink-dialog select{width:100%;margin:12px 0}.ink-dialog svg{display:block;width:100%;height:auto;border:1px solid #405b63;border-radius:6px;background:#132a33}.ink-dialog input{width:100%;min-height:44px;accent-color:#eac47e}.ink-dialog label{display:block}.ink-dialog p{margin:8px 0}.ink-note{color:#b5c6ca}.ink-route-key{display:flex;gap:14px;flex-wrap:wrap;margin:8px 0;color:#eac47e}.ink-route-key span+span{color:#adc7d7}
 @media(max-height:500px){.ink-dialog{padding:10px;max-height:94dvh}.ink-dialog h2{font-size:1.05rem}.ink-dialog svg{max-height:180px}}
 `;document.head.append(css);
 const d=el('dialog','',{class:'ink-dialog','aria-labelledby':'ink-title'}),head=el('div','',{class:'ink-head'}),title=el('h2','FLIGHT LOG IN INK',{id:'ink-title'}),close=el('button','CLOSE',{type:'button'}),intro=el('p','Actual flight traces and receipts recorded on this device. Only accepted deliveries earn a receipt.',{class:'ink-note'}),select=el('select','',{'aria-label':'Choose recorded sortie'}),summary=el('p','',{role:'status'}),route=svg('svg',{viewBox:'0 0 480 240',role:'img','aria-label':'North-up route diagram, recorded and planned path'}),key=el('div','',{class:'ink-route-key'}),alt=svg('svg',{viewBox:'0 0 480 100',role:'img','aria-label':'Recorded altitude over committed simulation time'}),label=el('label','Scrub recorded flight',{for:'ink-scrub'}),range=el('input','',{id:'ink-scrub',type:'range',min:'0',step:'1'}),detail=el('output','',{for:'ink-scrub'}),note=el('p','',{class:'ink-note'});
 key.append(el('span','━━ Actual'),el('span','┄┄ Planned (if available)'));head.append(title,close);d.append(head,intro,select,summary,route,key,alt,label,range,detail,note);document.body.append(d);
 let list=[],current=null,project=null,altProject=null,marker=null,altMarker=null;
 function draw(){
  current=list[Number(select.value)]??null;const available=!!current;
  for(const n of [select,route,key,alt,label,range,detail,note])n.hidden=!available;
  if(!current){summary.textContent='No recorded sorties yet. Complete or leave a flight to see its trace.';return}
  const r=current,points=r.points,first=points[0],last=points.at(-1),dt=last[0]-first[0];summary.textContent=(r.mode==='story'?'STORY · '+r.mission.toUpperCase():'FREE FLIGHT')+' · '+r.aircraft.toUpperCase()+' · '+(OUTCOME[r.outcome]||r.outcome)+' · '+secs(dt);
  note.textContent=r.receipt?'Verified campaign receipt: '+r.receipt.id+' · day '+r.receipt.day : r.reason||'No campaign receipt attached.';
  const projected=points.map(p=>toProjected(p[1],p[2])),planned=r.plan.map(p=>toProjected(p.x,p.z)),all=[...projected,...planned],e=all.map(p=>p.east),n=all.map(p=>p.north),emin=Math.min(...e),emax=Math.max(...e),nmin=Math.min(...n),nmax=Math.max(...n),scale=Math.min(420/Math.max(100,emax-emin),180/Math.max(100,nmax-nmin)),ec=(emin+emax)/2,nc=(nmin+nmax)/2;
  project=p=>[240+(p.east-ec)*scale,120-(p.north-nc)*scale];route.replaceChildren();
  for(let x=40;x<480;x+=40)route.append(svg('path',{d:'M'+x+' 12V228',stroke:'#25434b','stroke-width':'.5'}));for(let y=40;y<240;y+=40)route.append(svg('path',{d:'M12 '+y+'H468',stroke:'#25434b','stroke-width':'.5'}));
  const line=pts=>pts.map(p=>project(p).map(v=>v.toFixed(2)).join(',')).join(' ');
  if(planned.length>1)route.append(svg('polyline',{points:line(planned),fill:'none',stroke:'#a5c9df','stroke-width':2,'stroke-dasharray':'6 5'}));
  route.append(svg('polyline',{points:line(projected),fill:'none',stroke:'#ebc779','stroke-width':2.6,'stroke-linecap':'round','stroke-linejoin':'round'}));
  const [sx,sy]=project(projected[0]),[ex,ey]=project(projected.at(-1));route.append(svg('circle',{cx:sx,cy:sy,r:4,fill:'#eac47e'}),svg('rect',{x:ex-3,y:ey-3,width:6,height:6,fill:'#eac47e'}));marker=svg('circle',{cx:sx,cy:sy,r:5,fill:'#fff',stroke:'#172830','stroke-width':2});route.append(marker);
  const north=svg('text',{x:16,y:22,fill:'#e1e8e8','font-size':12});north.textContent='N ↑';route.append(north);
  const ma=Math.max(...points.map(p=>p[3])),mi=Math.min(...points.map(p=>p[3]));altProject=p=>[20+(p[0]-first[0])*440/Math.max(.01,dt),80-(p[3]-mi)*60/Math.max(1,ma-mi)];alt.replaceChildren(svg('path',{d:'M20 80H460M20 20H460',stroke:'#42616d','stroke-width':1}),svg('polyline',{points:points.map(p=>altProject(p).join(',')).join(' '),fill:'none',stroke:'#ebc779','stroke-width':2}));altMarker=svg('circle',{r:4,fill:'#fff'});alt.append(altMarker);
  range.max=String(points.length-1);range.value=range.max;scrub();
 }
 function scrub(){if(!current)return;const p=current.points[Number(range.value)],q=project(toProjected(p[1],p[2])),a=altProject(p);marker.setAttribute('cx',q[0]);marker.setAttribute('cy',q[1]);altMarker.setAttribute('cx',a[0]);altMarker.setAttribute('cy',a[1]);detail.textContent=secs(p[0]-current.points[0][0])+' · '+Math.round(p[3]*3.28084).toLocaleString()+' ft MSL · sample '+(Number(range.value)+1)+' / '+current.points.length}
 function open(){pause();list=logs();select.replaceChildren(...list.map((r,i)=>el('option',(r.mode==='story'?r.mission:'Free flight')+' · '+(OUTCOME[r.outcome]||r.outcome)+' · '+new Date(r.created).toLocaleString(),{value:String(i)})));draw();d.showModal();close.focus()}
 close.addEventListener('click',()=>d.close());select.addEventListener('change',draw);range.addEventListener('input',scrub);
 const menu=el('button','FLIGHT LOG',{class:'ink-button ink-menu',type:'button'}),flight=el('button','LOG',{class:'ink-button',type:'button','aria-label':'Open Flight Log in Ink'});
 document.getElementById('start').after(menu);document.querySelector('.flight-extra').append(flight);for(const b of [menu,flight])b.addEventListener('click',open);
 return {open};
}
