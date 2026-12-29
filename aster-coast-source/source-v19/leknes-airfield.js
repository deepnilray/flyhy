// Simplified civil game environment, not airport navigation data or training.
// Runway physical endpoints supplied from AIP; threshold elevations approximate surface grade.
// WGS84 to UTM33N central meridian 15°; no new world origin.
import {toWorld} from './lofoten-terrain.js';
const rad=Math.PI/180,a=6378137,e2=.0066943799901413165,k=.9996;
function project(lat,lon){
 const p=lat*rad,t=Math.tan(p),c=Math.cos(p),s=Math.sin(p),ep=e2/(1-e2),C=ep*c*c,A=c*(lon-15)*rad,N=a/Math.sqrt(1-e2*s*s),T=t*t;
 const M=a*((1-e2/4-3*e2**2/64-5*e2**3/256)*p-(3*e2/8+3*e2**2/32+45*e2**3/1024)*Math.sin(2*p)+(15*e2**2/256+45*e2**3/1024)*Math.sin(4*p)-35*e2**3/3072*Math.sin(6*p));
 return toWorld(500000+k*N*(A+(1-T+C)*A**3/6+(5-18*T+T*T+72*C-58*ep)*A**5/120),k*(M+N*t*(A*A/2+(5-T+9*C+4*C*C)*A**4/24+(61-58*T+T*T+600*C-330*ep)*A**6/720)));
}
const p=project(68+8/60+56.21/3600,13+36/60+15.69/3600),q=project(68+9/60+26.85/3600,13+36/60+58.71/3600);
const h=Math.atan2(q.x-p.x,p.z-q.z),length=Math.hypot(q.x-p.x,q.z-p.z);
const heightA=73.1*.3048,heightB=70.8*.3048;
export const LEKNES=Object.freeze({id:'leknes',name:'Leknes Airport',x:(p.x+q.x)/2,z:(p.z+q.z)/2,heading:h,height:(heightA+heightB)/2,slope:(heightA-heightB)/length,runwayWidth:30,runwayLength:length,physicalLength:1071,padHalfWidth:19,padHalfLength:length/2,blend:15,spawnZ:length/2-62,threshold:length/2-45,surfaceOffset:.070,physicalEnds:Object.freeze([Object.freeze(p),Object.freeze(q)])});
export function localRunway(a,x,z){const h=a.heading||0,c=Math.cos(h),s=Math.sin(h),dx=x-a.x,dz=z-a.z;return{x:c*dx+s*dz,z:-s*dx+c*dz};}
export function worldRunway(a,x,z){const h=a.heading||0,c=Math.cos(h),s=Math.sin(h);return{x:a.x+c*x-s*z,z:a.z+s*x+c*z};}
export function gradeRunway(a,z){return a.height+a.slope*Math.max(-a.padHalfLength,Math.min(a.padHalfLength,z));}
