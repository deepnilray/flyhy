// Exact fixed-radius query for two nearest static street lamps. Grid prunes
// only in X/Z; original 3D squared distance and original insertion-order ties
// are preserved. No approximate proximity, lighting changes, or allocations
// in the hot query when the caller reuses its result object.
export function createNearbyLampIndex(lights,radius=90){
 if(!Number.isFinite(radius)||radius<=0)throw new RangeError('Lamp radius must be finite and positive');
 const grid=new Map(),limit=radius*radius;let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity;
 for(let i=0;i<lights.length;i++){
  const p=lights[i],x=Math.floor(p.x/radius),z=Math.floor(p.z/radius);
  minX=Math.min(minX,x);maxX=Math.max(maxX,x);minZ=Math.min(minZ,z);maxZ=Math.max(maxZ,z);
  let row=grid.get(x);if(!row)grid.set(x,row=new Map());
  let cell=row.get(z);if(!cell)row.set(z,cell=[]);cell.push(i);
 }
 return {query(position,out={}){
  let ia=-1,ib=-1,da=limit,db=limit,checked=0;
  const {x:px,y:py,z:pz}=position;
  if(Number.isFinite(px)&&Number.isFinite(py)&&Number.isFinite(pz))for(let x=Math.max(minX,Math.floor((px-radius)/radius)),ex=Math.min(maxX,Math.floor((px+radius)/radius));x<=ex;x++){
   const row=grid.get(x);if(!row)continue;
   for(let z=Math.max(minZ,Math.floor((pz-radius)/radius)),ez=Math.min(maxZ,Math.floor((pz+radius)/radius));z<=ez;z++){
    const cell=row.get(z);if(!cell)continue;
    for(const i of cell){
     const p=lights[i],dx=p.x-px,dy=p.y+6-py,dz=p.z-pz,q=dx*dx+dy*dy+dz*dz;checked++;
     if(q<da||(q===da&&ia>=0&&i<ia)){ib=ia;db=da;ia=i;da=q;}
     else if(q<db||(q===db&&ib>=0&&i<ib)){ib=i;db=q;}
    }
   }
  }
  out.a=ia<0?null:lights[ia];out.b=ib<0?null:lights[ib];out.checked=checked;return out;
 }};
}
