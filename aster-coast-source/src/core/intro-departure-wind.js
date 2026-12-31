// Fictional introductory departure forecast: a sheltered Helle departure
// with a gentle crosswind, fading to the original maritime weather spatially.
// Only campaign leg letters-1 is affected. Never alters the stored weather,
// rendering, later legs, free flight, airborne control authority or positions.
const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t)};
export function introDepartureWind(state,environment,wind,helle){
 if(environment?.missionId!=='letters-1'||environment?.weather!=='maritime'||!wind||!helle||
 ![state.x,state.z,state.y,wind.x,wind.y,wind.z].every(Number.isFinite))return wind;
 const distance=Math.hypot(state.x-helle.x,state.z-helle.z);
 const height=Math.max(0,state.y-helle.height);
 const influence=(1-smooth((distance-1000)/3000))*(1-smooth((height-75)/225));
 if(!influence)return wind;
 const c=Math.cos(helle.heading),s=Math.sin(helle.heading),cross=wind.x*c+wind.z*s;
 // Preserve the entire along-runway and vertical wind. Five percent of the
 // actual crosswind remains in the departure area; no force or pose override.
 return {...wind,x:wind.x-.95*influence*cross*c,z:wind.z-.95*influence*cross*s};
}
export const isIntroGroundSteering=(state,environment,onRunway)=>environment?.missionId==='letters-1'&&environment.weather==='maritime'&&state.aircraft==='prop'&&!state.departed&&['parked','taxi','takeoff'].includes(state.phase)&&onRunway(state.x,state.z,0);
