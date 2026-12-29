// Small fixed-source position lamps, original rendering; no extra lights or shadows.
import * as T from './vendor/three.module.min.js';
export function installConcordeLights(plane){
 const a=plane.userData.assetAnchors,group=new T.Group();group.name='Concorde position lamps';plane.add(group);
 const canvas=document.createElement('canvas');canvas.width=canvas.height=64;const c=canvas.getContext('2d'),r=c.createRadialGradient(32,32,0,32,32,32);r.addColorStop(0,'rgba(255,255,255,1)');r.addColorStop(.12,'rgba(255,255,255,.75)');r.addColorStop(.36,'rgba(255,255,255,.20)');r.addColorStop(1,'rgba(255,255,255,0)');c.fillStyle=r;c.fillRect(0,0,64,64);const tex=new T.CanvasTexture(canvas);
 const staticLamps=[],flashLamps=[];
 const geo=new T.SphereGeometry(.092,8,6);
 function add(p,col,flash=false){const lens=new T.Mesh(geo,new T.MeshBasicMaterial({color:col,toneMapped:false}));lens.position.fromArray(p);group.add(lens);const sprite=new T.Sprite(new T.SpriteMaterial({map:tex,color:col,transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false,opacity:.66}));sprite.position.copy(lens.position);sprite.scale.setScalar(flash?2.65:1.25);group.add(sprite);(flash?flashLamps:staticLamps).push({lens,sprite});}
 add(a.navigationleft,0xff3426);add(a.navigationright,0x20e79a);add(a.navigationtail,0xffffff);
 for(const p of a.wingtipStrobe)add(p,0xf1faff,true);
 return{update(f,light){const dark=light==='night'||light==='dusk'||light==='polar',phase=(f.time||0)%1.25;for(const x of staticLamps){x.sprite.material.opacity=dark?.85:.35;}for(const x of flashLamps){const on=phase<.075||phase>.16&&phase<.23;x.lens.visible=x.sprite.visible=on;x.sprite.material.opacity=dark?.88:.6;}}};
}
