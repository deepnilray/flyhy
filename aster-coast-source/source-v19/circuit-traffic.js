import * as T from './vendor/three.module.min.js';
import {circuitAt} from '../src/core/traffic.js';
export function installTraffic(scene,fields){
 // One shared geometry and material. Local forward is -Z.
 const pos=[],colors=[];
 function fin(points,color){
  const c=new T.Color(color);
  for(let j=1;j<points.length-1;j++)for(const i of [0,j,j+1]){
   pos.push(...points[i]);colors.push(c.r,c.g,c.b);
  }
 }
 for(const s of [-1,1]){
  fin([[0,.1,-3.6],[s*9,.1,.1],[s*8.8,.14,1.4],[0,.12,.6]],0xe0e6e7);
  fin([[0,.55,4],[s*3,.55,5.6],[s*3,.55,6.2],[0,.55,6]],0xc34728);
  fin([[0,0,-7],[s*1,0,-4],[0,1.2,-3]],0x66818c);
  fin([[0,0,-7],[s*1,0,-4],[0,-1,-3]],0xafc2c7);
  for(const d of [-1,1])fin([[s*1,0,-4],[0,d*1.1,-3],[0,d*.35,6],[s*.28,0,6]],d>0?0xe3eced:0x8b999e);
 }
 fin([[0,.2,3],[0,2.8,5.6],[0,2.8,6.1],[0,.2,6]],0xc34728);
 const geometry=new T.BufferGeometry();
 geometry.setAttribute('position',new T.Float32BufferAttribute(pos,3));
 geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));geometry.computeVertexNormals();
 const mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
 const planes=fields.map(()=>{const m=new T.Mesh(geometry,mat);m.visible=false;scene.add(m);return m});
 return {update(f){
  planes.forEach((m,i)=>{
   const a=fields[i];m.visible=!f.groundScene&&Math.hypot(f.x-a.x,f.z-a.z)<13000;
   if(!m.visible)return;
   const p=circuitAt(a,f.time);m.position.set(p.x,p.y,p.z);
   m.rotation.set(0,-p.heading,-p.bank,'YXZ');
  });
 },dispose(){planes.forEach(m=>scene.remove(m));geometry.dispose();mat.dispose()}};
}
