import {renderTerrain} from '../src/data/render-terrain-binding.js';
// Real Copernicus GLO-30 raster adapter. No synthetic terrain outside source coverage.
import {DEM_WIDE,DEM_NEAR,DEM_REGION} from './lofoten-data.js';
import {detailDeltaProjected,hasSourceDetailProjected} from './dtm-detail.js';
export const AIRPORT_ORIGIN=Object.freeze({east:486288.521882,north:7569949.741299,angle:.22313345317671715,trueHeading:12.47});
const C=Math.cos(AIRPORT_ORIGIN.angle),S=Math.sin(AIRPORT_ORIGIN.angle);
export function toWorld(e,n){const a=e-AIRPORT_ORIGIN.east,b=n-AIRPORT_ORIGIN.north;return{x:C*a-S*b,z:-S*a-C*b};}
export function toProjected(x,z){return{east:AIRPORT_ORIGIN.east+C*x-S*z,north:AIRPORT_ORIGIN.north-S*x-C*z};}
function decode(d){const n=d.width*d.height*2,raw=d.raw;if(raw.length!==n+Math.ceil(d.width*d.height/8))throw Error('DEM dimensions mismatch');const count=n/2,mask=d.n50?.subarray(0,count),lakeBytes=d.n50?.subarray(count);let lakes=null;if(lakeBytes){const a=new Uint8Array(lakeBytes.length);a.set(lakeBytes);lakes=new Int16Array(a.buffer);}return{...d,h:new Int16Array(raw.buffer,raw.byteOffset,n/2),s:raw.subarray(n),mask,lakes};}
const wide=decode(DEM_WIDE),near=decode(DEM_NEAR),region=decode(DEM_REGION),mix=(a,b,t)=>a+(b-a)*t;
function sample(d,e,n){const u=(e-d.east)/d.step,v=(d.north-n)/d.step;if(u<0||v<0||u>d.width-1||v>d.height-1)return null;const i=Math.min(d.width-2,Math.floor(u)),j=Math.min(d.height-2,Math.floor(v)),t=u-i,q=v-j,base=j*d.width+i;let value=0,total=0,land=0;for(let k=0;k<4;k++){let a=k&1,b=k>>1,p=base+b*d.width+a,w=(a?t:1-t)*(b?q:1-q),h=d.h[p],m=d.mask?.[p]||0,sea=m===2||(m===0&&((d.s[p>>3]>>(p&7))&1));if(h===-32768&&m!==2)continue;let lake=m===3?d.lakes?.[p]:null;if(lake!==null&&lake!==undefined&&lake!==-32768)h=lake-.35;total+=w;land+=sea?0:w;value+=w*(sea?-1.4:Math.max(-.35,h));}return total<.2?null:land<1e-6?-1.4:value/total;}
export function baseLofotenHeight(x,z){const e=AIRPORT_ORIGIN.east+C*x-S*z,n=AIRPORT_ORIGIN.north-S*x-C*z,u=(e-near.east)/near.step,v=(near.north-n)/near.step,d=Math.min(u,v,near.width-1-u,near.height-1-v);if(d>=3){let h=sample(near,e,n);if(h!==null)return h;}const h=sample(near,e,n),l=sample(wide,e,n),r=sample(region,e,n);const wu=(e-wide.east)/wide.step,wv=(wide.north-n)/wide.step,wd=Math.min(wu,wv,wide.width-1-wu,wide.height-1-wv);let base=l??r??-1.4;if(l!==null&&r!==null&&wd<3){const f=Math.max(0,Math.min(1,wd/3));base=mix(r,l,f*f*(3-2*f));}if(h===null)return base;const t=Math.max(0,Math.min(1,d/3));return mix(base,h,t*t*(3-2*t));}
export function lofotenHeight(x,z){const provider=renderTerrain();if(provider)return provider.rawHeight(x,z);const base=baseLofotenHeight(x,z),e=AIRPORT_ORIGIN.east+C*x-S*z,n=AIRPORT_ORIGIN.north-S*x-C*z;return base+detailDeltaProjected(e,n);}
export function hasDetailTerrain(x,z){const provider=renderTerrain();if(provider)return provider.detailResolution(x,z)<=10;const e=AIRPORT_ORIGIN.east+C*x-S*z,n=AIRPORT_ORIGIN.north-S*x-C*z;return hasSourceDetailProjected(e,n);}
export function detailResolutionAt(x,z){const provider=renderTerrain();return provider?provider.detailResolution(x,z):hasDetailTerrain(x,z)?10:30;}
export function insideLofoten(x,z,margin=0){const {east:e,north:n}=toProjected(x,z);return e>=region.east+margin&&e<=region.east+region.step*(region.width-1)-margin&&n<=region.north-margin&&n>=region.north-region.step*(region.height-1)+margin;}

export function mappedSurface(x,z){const provider=renderTerrain();if(provider)return provider.mappedSurface(x,z);const e=AIRPORT_ORIGIN.east+C*x-S*z,n=AIRPORT_ORIGIN.north-S*x-C*z;for(const d of [near,wide,region]){let i=Math.round((e-d.east)/d.step),j=Math.round((d.north-n)/d.step);if(i<0||i>=d.width||j<0||j>=d.height)continue;let k=j*d.width+i,m=d.mask?.[k]||0;if(m){const h=d.lakes?.[k];return{kind:m,lake:m===3&&h!==undefined&&h!==-32768?h:null}}}return{kind:0,lake:null};}

export function clampToLofoten(x,z,margin=1400){const {east,north}=toProjected(x,z),e=Math.max(region.east+margin,Math.min(region.east+region.step*(region.width-1)-margin,east)),n=Math.max(region.north-region.step*(region.height-1)+margin,Math.min(region.north-margin,north));return toWorld(e,n)}

export const REGION_BOUNDS=Object.freeze({minE:region.east,maxE:region.east+region.step*(region.width-1),minN:region.north-region.step*(region.height-1),maxN:region.north});
