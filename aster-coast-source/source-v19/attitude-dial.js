import * as T from './vendor/three.module.min.js';

const rad=Math.PI/180;
// Canvas Y points down. A positive roll in our renderer raises the right wing,
// so the horizon must descend to the right. The aircraft index stays fixed.
export function dialPose(pitch,roll){
 return {rotation:roll,drop:Math.max(-80,Math.min(80,pitch/rad*1.72))};
}
export function makeAttitudeDial(){
 const image=document.createElement('canvas');image.width=image.height=192;
 const ctx=image.getContext('2d'),map=new T.CanvasTexture(image);
 map.colorSpace=T.SRGBColorSpace;
 ctx.scale(1.5,1.5);ctx.translate(64,64);
 let prior='';
 function line(x,y,x2,y2,width,color){
  ctx.strokeStyle=color;ctx.lineWidth=width;
  ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x2,y2);ctx.stroke();
 }
 function update(pitch,roll){
  const pose=dialPose(pitch,roll),key=Math.round(pose.drop*3)+'/'+Math.round(roll*260);
  if(prior===key)return;
  prior=key;
  ctx.save();ctx.rotate(pose.rotation);ctx.translate(0,pose.drop);
  ctx.fillStyle='#2586be';ctx.fillRect(-100,-180,200,180);
  ctx.fillStyle='#98532e';ctx.fillRect(-100,0,200,180);
  line(-72,0,72,0,2.5,'#fff');
  for(let i=-6;i<=6;i++)if(i){
   const y=-i*8.6,x=i%2?9:18;
   line(-x,y,x,y,1.6,'#f8fbff');
   if(!(i%2)){
    ctx.fillStyle='#fff';ctx.font='bold 9px Arial';ctx.textAlign='center';
    ctx.fillText(String(Math.abs(i)*5),x+9,y+3);
   }
  }
  ctx.restore();
  ctx.save();ctx.rotate(roll);
  ctx.fillStyle='#fff';ctx.beginPath();ctx.moveTo(-5,-43);ctx.lineTo(0,-54);ctx.lineTo(5,-43);ctx.fill();
  ctx.restore();
  for(const angle of [-60,-45,-30,-20,-10,0,10,20,30,45,60]){
   ctx.save();ctx.rotate(angle*rad);line(0,-62,0,angle%30?-57:-53,angle%30?2:3,'white');ctx.restore();
  }
  for(const side of [-1,1])for(const [width,color] of [[8,'#181c20'],[4,'#ffcf45']]){
   line(side*50,0,side*18,0,width,color);
   line(side*18,-2,side*18,8,width,color);
  }
  ctx.fillStyle='#131920';ctx.fillRect(-5,-4,10,8);
  ctx.fillStyle='#ffcf45';ctx.fillRect(-3,-2,6,4);
  map.needsUpdate=true;
 }
 update(0,0);
 return {map,update};
}
