// Coordinates in units of viewport height, with gravity towards +y.
// Volume is proportional to radius cubed. A pinned bead can grow until
// gravity or slipstream overcomes contact-line adhesion.
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export function createGlassWater(capacity=240){
 const drops=[],grid=new Int16Array(128*48);
 let seed=7023,credit=0,angle=null,stroke=0;
 const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
 function emit(){
  if(drops.length>=capacity)return;
  const r=.0013+.0047*random()**3;
  drops.push({x:(random()-.5)*1.65,y:random()*.67-.04,r,vx:0,vy:0,pin:.76+.6*random()});
 }
 function reset(){drops.length=0;angle=null;credit=stroke=0;seed=7023}
 function wipe(){if(angle===null){stroke=0;angle=-1.12}}
 function step(dt,rate,speed,bank){
  credit+=dt*rate*(61+Math.min(speed,90)*1.8);
  while(credit>=1){emit();credit--}
  const prior=angle;
  if(angle!==null){
   stroke+=dt;
   angle=-1.12+1.12*(1-Math.cos(Math.min(1,stroke/.94)*2*Math.PI));
  }
  const flow=Math.min(3,(speed/34)**2),side=Math.sin(bank),down=Math.cos(bank),relax=1-Math.exp(-dt*16);
  grid.fill(-1);
  let live=0;
  for(const d of drops){
   const mobility=clamp((d.r*1000-3.7*d.pin+flow*.48)*.43,0,1);
   d.vx+=((flow*d.x*.21-side*.19)*mobility-d.vx)*relax;
   d.vy+=((.13*down-flow*.17)*mobility-d.vy)*relax;
   d.x+=dt*d.vx;d.y+=dt*d.vy;d.r-=dt*(rate>.01?.000031:.00019);
   if(d.y<-.06||d.y>.67||Math.abs(d.x)>.86||d.r<.00075)continue;
   if(angle!==null){
    const a=Math.atan2(d.x,.61-d.y);
    if(a>=Math.min(prior,angle)-.02&&a<=Math.max(prior,angle)+.02&&Math.hypot(d.x,.61-d.y)<.596)continue;
   }
   const cell=Math.floor((d.y+.065)*60)*128+Math.floor((d.x+1)*60);
   const other=grid[cell];
   if(other>=0){
    const b=drops[other];
    if((b.x-d.x)**2+(b.y-d.y)**2<(b.r+d.r)**2){
     const vol=b.r**3+d.r**3,m=d.r**3/vol;
     b.x+=(d.x-b.x)*m;b.y+=(d.y-b.y)*m;b.r=Math.cbrt(vol);
     continue;
    }
   }
   grid[cell]=live;drops[live++]=d;
  }
  drops.length=live;
  if(stroke>=.94)angle=null;
 }
 return {drops,reset,wipe,step,get angle(){return angle}};
}
