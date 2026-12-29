import{LEKNES,localRunway,worldRunway,gradeRunway}from './leknes-airfield.js';
export{LEKNES,localRunway,worldRunway};
import{lofotenHeight,toWorld,insideLofoten,AIRPORT_ORIGIN,mappedSurface,clampToLofoten}from './lofoten-terrain.js';
export {insideLofoten,AIRPORT_ORIGIN,mappedSurface,clampToLofoten};
// The visual landscape uses the actual Copernicus DEM. Geographic feature coordinates are
// provided in the same rotated UTM33N world grid. No fabricated island or land-use shapes.
export const ISLANDS=[];
export const BEACONS=[['Svinøya',-3435.2,1806.0,240],['Svolvær',-4062.2,1734.8,240],['Kabelvåg',-7039.2,5192.5,240],['Henningsvær',-16821.3,13890.1,260],['Ørsvågvær',-8911.3,6121.3,240],['Festvågtinden',-16410.3,10929.3,760],['Skrova',2676.4,8231.7,320],['Austnesfjorden',708.5,-6275.5,320],['Fløya',-2857.7,-23.1,800],['Svolværgeita',-3323.9,315.8,540],['Kongstindan',-7209.7,969.7,770],['Gimsøystraumen',-17735.9,-6033.0,350]].map(([name,x,z,y])=>({name,x,z,y}));
// Appended only: legacy indices 0–11 remain stable for the pilot journal.
// Exact OpenStreetMap places from pinned LofotenOSM.places; projected e/n metres.
// Peak chosen from mountain_peak layer, all towns/villages from place layer.
const westernPlaces=[['Leknes',442328.95,7559954.11,420,'312641041'],['Gravdal',439834.18,7556746.47,550,'13818517331'],['Nusfjord',431038.50,7547735.76,1000,'2491621991'],['Ramberg',426295.17,7553943.95,1000,'13842743121'],['Hamnøya',421761.80,7538034.97,880,'2491622131'],['Reine',419879.14,7536573.63,880,'2491622021'],['Reinebringen',419135.30,7536080.49,880,'8866506791']];
for(const [name,e,n,y,osmId] of westernPlaces){const p=toWorld(e,n);BEACONS.push({name,...p,y,osmId});}

export const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),lerp=(a,b,t)=>a+(b-a)*t;
export const smooth=(a,b,x)=>{let t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)};
const hash=(i,j)=>{let n=Math.imul(i,1597334677)^Math.imul(j,3812015801)^0x5f3759df;n=Math.imul(n^(n>>>16),0x45d9f3b);n=Math.imul(n^(n>>>16),0x45d9f3b);return((n^(n>>>16))>>>0)/4294967295};
export function noise(x,z){let i=Math.floor(x),j=Math.floor(z),u=x-i,v=z-j;u=u*u*(3-2*u);v=v*v*(3-2*v);return lerp(lerp(hash(i,j),hash(i+1,j),u),lerp(hash(i,j+1),hash(i+1,j+1),u),v)}
export function fbm(x,z,n=4){let h=0,w=.533;for(let i=0;i<n;i++){h+=noise(x,z)*w;x=x*2.07+23.1;z=z*2.07+11.7;w*=.49;}return h}
export const AIRFIELD=Object.freeze({id:'airport',name:'Svolvær Airport',heading:0,x:0,z:0,height:6.2484,slope:.00567,threshold:403.147,padHalfWidth:19,padHalfLength:474.5,blend:15,runwayWidth:30,runwayLength:949,spawnZ:410,surfaceOffset:.070,hangar:Object.freeze({x:-112,z:0,w:0,l:0,h:0})});
export const AIRFIELDS=Object.freeze([AIRFIELD,LEKNES]);
export function runwayGrade(z){return gradeRunway(AIRFIELD,z)}
export function nearestAirfield(x,z){const dx=x-LEKNES.x,dz=z-LEKNES.z;return dx*dx+dz*dz<x*x+z*z?LEKNES:AIRFIELD;}
export function airfieldBlend(x,z){const a=nearestAirfield(x,z),p=localRunway(a,x,z),dx=Math.max(0,Math.abs(p.x)-a.padHalfWidth),dz=Math.max(0,Math.abs(p.z)-a.padHalfLength);return 1-smooth(0,a.blend,Math.hypot(dx,dz));}
export function inAirfield(x,z,margin=0){const a=nearestAirfield(x,z),p=localRunway(a,x,z);const eps=a.id==="leknes"?1e-7:0;return Math.abs(p.x)<=a.padHalfWidth-margin+eps&&Math.abs(p.z)<=a.padHalfLength-margin+eps;}
export function onRunway(x,z,margin=0){const a=nearestAirfield(x,z),p=localRunway(a,x,z);const eps=a.id==="leknes"?1e-7:0;return Math.abs(p.x)<=a.runwayWidth/2-margin+eps&&Math.abs(p.z)<=a.runwayLength/2-margin+eps;}
export function airfieldSurface(x,z){const a=nearestAirfield(x,z);return inAirfield(x,z)?gradeRunway(a,localRunway(a,x,z).z)+a.surfaceOffset:Math.max(0,terrainHeight(x,z));}
export function airfieldObstacle(x,z){return 0;}
export function terrainHeight(x,z){let w=airfieldBlend(x,z),h=lofotenHeight(x,z);if(w<=0)return h;const a=nearestAirfield(x,z);return lerp(h,gradeRunway(a,localRunway(a,x,z).z),w);}
export function terrainColor(x,z,h,slope=0){if(inAirfield(x,z))return[.22+.028*noise(x*.021,z*.021),.28+.035*noise(x*.021,z*.021),.19+.026*noise(x*.021,z*.021)];if(h<2)return[.23,.28,.27];const n=fbm(x*.0045+112,z*.0045,3),rock=smooth(.30,.95,slope),scree=smooth(450,1000,h+80*(n-.5)),snow=smooth(700,1200,h+220*(n-.5))*(1-.63*rock),beach=1-smooth(.3,5,h),moss=smooth(24,180,h)*(1-scree)*(1-rock)*(.65+.35*noise(x*.003,z*.003)),bands=noise(x*.0025+h*.012,z*.0035+h*.009),stripe=smooth(.51,.88,bands)*.5;
 const base=[.13+.12*n,.17+.12*n,.17+.10*n],green=[.055+.07*n,.13+.13*n,.076+.08*n],basalt=[.115+.145*n+.07*bands,.135+.115*n+.025*bands,.155+.115*n],rust=[.24+.09*n,.155+.08*n,.11+.06*n],stone=basalt.map((v,j)=>lerp(v,rust[j],stripe)),ice=[.73+.17*n,.78+.16*n,.80+.16*n],sand=[.17+.06*n,.18+.06*n,.17+.06*n];
 return base.map((v,j)=>lerp(lerp(lerp(lerp(v,green[j],moss),stone[j],Math.max(rock,scree)),ice[j],snow),sand[j],beach))}
export function safeBeacon(b){return{...b,y:Math.max(b.y,terrainHeight(b.x,b.z)+135)}}
