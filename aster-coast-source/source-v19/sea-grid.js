// Camera-following, planar indexed marine grid. The world shader is unchanged;
// shared perimeter vertices and a flat y=0 surface prevent cracks between rings.
// Near cells remain fixed even when the outer coverage radius changes.
export function createSeaGrid(T,{segments=16,innerHalf=512,baseHalf=45000}={}){
 const positions=[],indices=[];
 const add=(x,y)=>{positions.push(x,y,0);return positions.length/3-1;};
 for(let j=0;j<=segments;j++)for(let i=0;i<=segments;i++)add(-innerHalf+2*innerHalf*i/segments,-innerHalf+2*innerHalf*j/segments);
 for(let j=0;j<segments;j++)for(let i=0;i<segments;i++){
  const a=j*(segments+1)+i,b=a+1,c=a+segments+2,d=c-1;indices.push(a,b,d,b,c,d);
 }
 const perimeter=[];
 for(let i=0;i<segments;i++)perimeter.push(i);
 for(let j=0;j<segments;j++)perimeter.push(j*(segments+1)+segments);
 for(let i=segments;i>0;i--)perimeter.push(segments*(segments+1)+i);
 for(let j=segments;j>0;j--)perimeter.push(j*(segments+1));
 const ringCoords=[];
 for(let i=0;i<segments;i++)ringCoords.push([-1+2*i/segments,-1]);
 for(let i=0;i<segments;i++)ringCoords.push([1,-1+2*i/segments]);
 for(let i=0;i<segments;i++)ringCoords.push([1-2*i/segments,1]);
 for(let i=0;i<segments;i++)ringCoords.push([-1,1-2*i/segments]);
 let previous=perimeter,outerStart=-1;
 for(const h of [1024,2048,4096,8192,16384,32768,baseHalf,baseHalf]){
  outerStart=positions.length/3;const ring=ringCoords.map(([x,y])=>add(x*h,y*h));
  for(let i=0;i<ring.length;i++){const j=(i+1)%ring.length;indices.push(previous[i],ring[i],ring[j],previous[i],ring[j],previous[j]);}
  previous=ring;
 }
 const geometry=new T.BufferGeometry(),position=new T.Float32BufferAttribute(positions,3).setUsage(T.DynamicDrawUsage);
 geometry.setAttribute('position',position);geometry.setIndex(indices);geometry.boundingSphere=new T.Sphere(new T.Vector3(),Math.SQRT2*baseHalf);geometry.boundingBox=new T.Box3(new T.Vector3(-baseHalf,-baseHalf,0),new T.Vector3(baseHalf,baseHalf,0));
 let lastHalf=baseHalf;
 function updateHalf(requested){
  const h=Math.max(baseHalf,Number.isFinite(requested)?requested:baseHalf);
  if(h===lastHalf)return;
  for(let i=0;i<ringCoords.length;i++){const [x,y]=ringCoords[i];position.setXYZ(outerStart+i,x*h,y*h,0);}
  position.clearUpdateRanges?.();position.addUpdateRange?.(outerStart*3,ringCoords.length*3);position.needsUpdate=true;geometry.boundingSphere.radius=Math.SQRT2*h;
  geometry.boundingBox.min.set(-h,-h,0);geometry.boundingBox.max.set(h,h,0);lastHalf=h;
 }
 return {geometry,updateHalf,get half(){return lastHalf},triangleCount:indices.length/3};
}
