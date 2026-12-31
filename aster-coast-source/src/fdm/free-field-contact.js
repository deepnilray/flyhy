// Fictional AC-07 game contact gate, independent of aircraft forces. The
// bridge has scalar terrain elevation, not per-wheel mesh collision. Accept
// only positively mapped, detailed, smooth land where that approximation is
// justified. Never convert terrain or water into an artificial runway.
const D=Math.PI/180,wrap=v=>Math.atan2(Math.sin(v),Math.cos(v)),finite=Number.isFinite;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function assessFieldPatch(world,cmd,state,{corridor=false}={}){
 const land=world.fieldSurface,detail=world.fieldDetail,height=world.fieldHeight;
 if(![land,detail,height,cmd.obstacleTop].every(f=>typeof f==='function'))return {ok:false,reason:'UNVERIFIED FIELD'};
 const {x,z,heading}=state;if(![x,z,heading].every(finite))return {ok:false,reason:'UNVERIFIED FIELD'};
 const gs=finite(state.groundSpeed)?state.groundSpeed:0;
 const dir=finite(state.track)&&gs>3?state.track:heading,sh=Math.sin(dir),ch=Math.cos(dir);
 const forward=corridor?Math.ceil(clamp(gs*gs/8+40,70,300)/10)*10:10,back=10,step=10,width=10;
 const parts=[];let min=Infinity,max=-Infinity,center;
 for(let along=-back;along<=forward;along+=step){const row=[];
  for(const side of [-width,0,width]){const px=x+along*sh+side*ch,pz=z-along*ch+side*sh;
   if(world.inAirfield(px,pz,5))return {ok:false,reason:'NOT A FIELD'};
   const mapped=land(px,pz),res=detail(px,pz),h=height(px,pz),ob=cmd.obstacleTop(px,pz);
   if(mapped?.kind!==1||mapped?.lake||!finite(h)||h<.1)return {ok:false,reason:'WATER OR UNKNOWN SURFACE'};
   if(!finite(res)||res>10)return {ok:false,reason:'UNVERIFIED FIELD DETAIL'};
   if(!(finite(ob)||ob===-Infinity)||ob>h+.10)return {ok:false,reason:'FIELD OBSTACLE'};
   row.push(h);min=Math.min(min,h);max=Math.max(max,h);if(along===0&&side===0)center=h;
  }parts.push(row);
 }
 // Bound measured grade on every sampled neighbor, and residual from a
 // measured planar surface. A narrow ridge or divot is not a flat field.
 let grade=0;for(let j=0;j<parts.length;j++)for(let i=0;i<3;i++){
  if(i)grade=Math.max(grade,Math.abs(parts[j][i]-parts[j][i-1])/step);
  if(j)grade=Math.max(grade,Math.abs(parts[j][i]-parts[j-1][i])/step);
 }
 const y0=parts[0][1],y1=parts.at(-1)[1],alongSlope=(y1-y0)/(forward+back),crossSlope=(parts[1][2]-parts[1][0])/(width*2);
 let roughness=0;for(let j=0;j<parts.length;j++)for(let i=0;i<3;i++)roughness=Math.max(roughness,Math.abs(parts[j][i]-(y0+j*step*alongSlope+(i-1)*width*crossSlope)));
 if(grade>.045||Math.hypot(alongSlope,crossSlope)>.025)return {ok:false,reason:'FIELD TOO STEEP',grade,roughness};
 if(roughness>(corridor?.7:.30))return {ok:false,reason:'FIELD TOO ROUGH',grade,roughness};
 return {ok:true,grade,roughness,forward,center,min,max};
}
export function assessFieldTouchdown(world,cmd,state,sink){
 if(state.aircraft!=='prop'||state.fdmModel!=='ac07-jsbsim'||!finite(sink)||sink>2.8||sink<0||!finite(state.groundSpeed)||state.groundSpeed>46||state.groundSpeed<8||![state.pitch,state.roll,state.track,state.heading,state.gear].every(finite)||state.pitch< -5*D||state.pitch>18*D||Math.abs(state.roll)>8*D||Math.abs(wrap(state.track-state.heading))>15*D||state.gear<.99)return {ok:false,reason:'UNSAFE FIELD CONTACT'};
 return assessFieldPatch(world,cmd,state,{corridor:true});
}
