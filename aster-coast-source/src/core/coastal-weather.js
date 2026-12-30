// Fixed game locations only. Never request the player's location.
// Open-Meteo free endpoint for non-commercial use. CC BY 4.0 attribution
// is shown next to the selector. Snapshot stays fixed for a whole sortie.
const fields='wind_speed_10m,wind_direction_10m,wind_gusts_10m,cloud_cover,precipitation';
const endpoint='https://api.open-meteo.com/v1/forecast?latitude=68.243,68.153&longitude=14.669,13.609&wind_speed_unit=ms&timeformat=unixtime&current='+fields;
let cache=null;
export function decodeCoast(rows,now){
 if(!Array.isArray(rows)||rows.length!==2)throw Error('Expected both stations');
 return rows.map(({current:c,current_units:u})=>{
  if(!c||u?.wind_speed_10m!=='m/s'||u?.wind_gusts_10m!=='m/s'||u?.precipitation!=='mm'||
     ![c.time,...fields.split(',').map(k=>c[k])].every(Number.isFinite)||
     Math.abs(now/1000-c.time)>3600||c.wind_speed_10m<0||c.wind_speed_10m>60||
     c.wind_direction_10m<0||c.wind_direction_10m>360||c.wind_gusts_10m<0||c.wind_gusts_10m>100||
     c.cloud_cover<0||c.cloud_cover>100||c.precipitation<0)throw Error('Weather unavailable');
  const a=(c.wind_direction_10m-12.47)*Math.PI/180;
  return {time:c.time,x:-Math.sin(a)*c.wind_speed_10m,z:Math.cos(a)*c.wind_speed_10m,
   gust:Math.min(10,Math.max(0,c.wind_gusts_10m-c.wind_speed_10m)),wet:c.precipitation>0,cloud:c.cloud_cover};
 });
}
export async function coastalSnapshot(state,request=fetch){
 try{
  if(!cache||Date.now()>=cache.expires){
   const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),3800);
   try{
    const response=await request(endpoint,{credentials:'omit',referrerPolicy:'no-referrer',signal:abort.signal});
    if(!response.ok)throw Error('Weather service unavailable');
    const stations=decodeCoast(await response.json(),Date.now());
    cache={stations,expires:Math.min(Date.now()+600000,...stations.map(s=>s.time*1000+3600000))};
   }finally{clearTimeout(timer)}
  }
  const stations=cache.stations,s=stations[coastFraction(state)>.5?1:0];
  return {stations,weather:s.wet?'rain':s.cloud>=65?'overcast':'clear',source:'Open-Meteo '+new Date(s.time*1000).toISOString().slice(11,16)+' UTC'};
 }catch{return {weather:'maritime',source:'Offline coastal fallback'}}
}
// Orthogonal projection onto the Helle–Leknes segment. Interpolate wind
// vectors, never angles (e.g. 359° and 1°). Gusts are procedural, in m/s.
function coastFraction({x,z}){
 const dx=-40834.08626,dz=18858.4849;
 return Math.max(0,Math.min(1,(x*dx+z*dz)/(dx*dx+dz*dz)));
}
export function coastalWind(state,stations){
 const [a,b]=stations,u=coastFraction(state),t=state.time||0;
 const x=a.x+(b.x-a.x)*u,z=a.z+(b.z-a.z)*u,h=Math.hypot(x,z);
 const phase=state.x*.0009+state.z*.0013;
 const gust=(a.gust+(b.gust-a.gust)*u)*(.5+.3*Math.sin(.38*t+phase)+.2*Math.sin(.91*t-phase));
 const along=gust/Math.max(h,1),across=along*.23*Math.sin(t*.71+phase);
 return {x:x*(1+along)-z*across,z:z*(1+along)+x*across,y:Math.min(1.2,gust*.17)*Math.sin(.83*t+phase)};
}
