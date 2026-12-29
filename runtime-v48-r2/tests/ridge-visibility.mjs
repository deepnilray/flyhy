// Independently check whole-ray coverage and holes in both grid directions.
import assert from 'node:assert/strict'
import {makeRidge,blockedByRidge} from '../ridge-visibility.js'
import {ka as Attribute,W as Point,ia as Box} from '../chunk-XXI635QI.js'
import {E as height} from '../chunk-Z7LI7W3I.js'
const n=16, o=new Point(5100,310,5300)
function grid(x,z,y){
 const vertices=[]
 for(let j=0;j<=n;j++) for(let i=0;i<=n;i++)vertices.push(x+100*i,y(i,j),z+100*j)
 return new Attribute(new Float32Array(vertices),3)
}
let checks=0
for(const alongZ of [true,false])for(const sign of [1,-1]){
 const vector=(d,w,h)=>new Point(o.x+(alongZ?w:d*sign),h,o.z+(alongZ?d*sign:w))
 const p=vector(sign===1?1400:3000,-800,0)
 const target=new Box().setFromPoints([vector(7000,-540,-340),vector(8300,540,455)])
 const project=(h,eye=o)=>blockedByRidge(target,makeRidge(grid(p.x,p.z,h),0,n,eye))
 const ridge=(i,j)=>(alongZ?j:i)===8?810:0
 assert(project(ridge))
 assert(!project((i,j)=>(alongZ?i:j)===8?0:ridge(i,j)),'narrow pass must remain open')
 assert(!project(()=>830),'camera ray may start below the surface')
 assert(!project(()=>0))
 assert(!project(ridge,new Point(o.x,1880,o.z)),'crest visible from above')
 const top=target.max.y
 target.max.y=4200;assert(!project(ridge));target.max.y=top
 target.translate(vector(0,5000,0).sub(new Point(o.x,0,o.z)))
 assert(!project(ridge),'partial coverage')
 checks+=7
}
assert(!makeRidge(grid(-800,-800,()=>300),0,n,o),'airport cutouts')
assert(!makeRidge(grid(4350,4475,()=>800),0,n,o),'camera inside tile')
let hidden=0,visible=0,tests=0
// Independent dense segment/triangle intersection on actual game DEM heights.
for(const [x,y,z] of [[-1100,360,3000],[0,200,0],[-22000,630,8000]]){
 const eye=new Point(x,y,z)
 for(let u=-6;u<=6;u++)for(let v=-6;v<=6;v++){
   const startX=u*1600+x,startZ=v*1600+z
   const attr=grid(startX,startZ,(i,j)=>height(startX+i*100,startZ+j*100))
   const ridge=makeRidge(attr,0,n,eye)
   if(!ridge)continue
   for(let lateral of [-1100,0,1100]){
     const cx=x+4*(startX+800-x)+lateral, cz=z+4*(startZ+800-z)-lateral
     const b=new Box(new Point(cx-500,-340,cz-500),new Point(cx+500,400,cz+500))
     if(!blockedByRidge(b,ridge)){visible++;continue}
     hidden++
     for(const a of [0,.33,.66,1])for(const f of [0,.5,1])for(const g of [0,.5,1]){
       const x1=b.min.x+a*1000,y1=-340+740*f,z1=b.min.z+1000*g
       let above=false,hit=false
       for(let k=1;k<=1800;k++){
         const t=k/1800
         const X=(x+t*(x1-x)-startX)/100,Z=(z+t*(z1-z)-startZ)/100
         if(X<0||Z<0||X>=n||Z>=n)continue
         const i=Math.floor(X),j=Math.floor(Z), base=i+(n+1)*j
         const s=X-i,w=Z-j,h=id=>attr.getY(base+id)
         const H=s+w<=1?h(0)*(1-s-w)+s*h(1)+w*h(n+1):h(n+2)*(s+w-1)+h(1)*(1-w)+h(n+1)*(1-s)
         if(y+(y1-y)*t>H)above=true
         else if(above){hit=true;break}
       }
       assert(hit,'visible sample incorrectly hidden');tests++
     }
   }
 }
}
console.log({checks:checks+2,hidden,visible,tests})
assert(hidden>0&&visible>hidden)
