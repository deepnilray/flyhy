// Original AC-07 headliner. The existing windshield top is the front boundary;
// curved, closed cabin crown extends aft instead of leaving open air overhead.
// Only the visible interior skin is built. No outside hidden cabin surfaces.
export function makeAC07Headliner(T){
 const p=[],uv=[],ix=[],width=16,depth=4;
 for(let j=0;j<=depth;j++)for(let i=0;i<=width;i++){
  const t=i/width,x=(t-.5)*.82,u=j/depth;
  const y=1.54-.16*Math.pow(Math.abs(x)/.41,1.8)+u*.04;
  const z=-.50+.01*Math.pow(Math.abs(x)/.41,2)+u*1.33;
  p.push(x,y,z);uv.push(t*2,u*3);
 }
 // X cross Z faces downward into the cockpit. Keep the real roof boundary
 // behind the existing upper windshield, never a screen-space mask.
 for(let j=0;j<depth;j++)for(let i=0;i<width;i++){const a=j*(width+1)+i,b=a+width+1;ix.push(a,a+1,b,a+1,b+1,b);}
 const front=p.length/3;
 // Thin front-facing padded lip closes the crown-to-glass seam.
 for(let i=0;i<=width;i++){const k=i*3,x=p[k],y=p[k+1],z=p[k+2];p.push(x,y-.026,z+.003,x,y,z+.003);uv.push(i/width,0,i/width,1);}
 for(let i=0;i<width;i++){const a=front+i*2;ix.push(a,a+2,a+1,a+2,a+3,a+1);}
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(p,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(ix);geo.computeVertexNormals();geo.computeBoundingBox();geo.computeBoundingSphere();return geo;
}
// Original working structural frame, not copied from a simulator asset.
// Sections are narrow and stay outside the existing protected runway rays.
export const AC07_CABIN_RAILS=Object.freeze([-1,1].flatMap(s=>[
 {a:[s*.43,.81,-1.10],b:[s*.41,1.38,-.49],width:.040,depth:.052},
 {a:[s*.41,1.38,-.49],b:[s*.41,1.42,.83],width:.048,depth:.040},
 {a:[s*.45,.80,-1.10],b:[s*.53,.765,.77],width:.045,depth:.047},
 {a:[s*.41,1.42,.83],b:[s*.53,.765,.77],width:.035,depth:.040}
]));
