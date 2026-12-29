// Original Flyhy residual-DTM geographical sampler; source: Kartverket NHM WCS.
// Every source tile carries delta from unmodified V18 GLO-30 DEM, not from previous patches.
// The source mask and edge taper are baked in. All raster values at boundaries are zero.
import {DTM_DETAIL_PATCHES as patches} from './dtm-detail-data.js';
export const DTM_DETAIL_REGIONS=Object.freeze(patches.map(({name,width,height,east,north,step})=>Object.freeze({name,width,height,east,north,step,maxE:east+step*(width-1),minN:north-step*(height-1)})));
export function detailDeltaProjected(e,n){
 for(let k=0;k<patches.length;k++){
  const d=patches[k],p=DTM_DETAIL_REGIONS[k];
  if(e<=p.east||e>=p.maxE||n>=p.north||n<=p.minN)continue;
  const u=(e-p.east)/p.step,v=(p.north-n)/p.step,i=Math.min(p.width-2,Math.floor(u)),j=Math.min(p.height-2,Math.floor(v)),s=u-i,t=v-j,b=j*p.width+i,a=d.delta;
  return d.quantum*((a[b]*(1-s)+a[b+1]*s)*(1-t)+(a[b+p.width]*(1-s)+a[b+p.width+1]*s)*t);
 }
 return 0;
}
export function inDetailRegionProjected(e,n,padding=250){
 return DTM_DETAIL_REGIONS.some(p=>e>p.east+padding&&e<p.maxE-padding&&n>p.minN+padding&&n<p.north-padding);
}
// Fully valid, well inland, not blended-boundary sample: all four source vertices
// active (>90% actual 10m DTM weight). This is stricter than patch extent.
export function hasSourceDetailProjected(e,n){
 for(let k=0;k<patches.length;k++){
  const d=patches[k],p=DTM_DETAIL_REGIONS[k];
  if(e<=p.east||e>=p.maxE||n>=p.north||n<=p.minN)continue;
  const u=(e-p.east)/p.step,v=(p.north-n)/p.step,i=Math.min(p.width-2,Math.floor(u)),j=Math.min(p.height-2,Math.floor(v)),b=j*p.width+i;
  const yes=q=>((d.active[q>>3]>>(q&7))&1)!==0;
  return yes(b)&&yes(b+1)&&yes(b+p.width)&&yes(b+p.width+1);
 }
 return false;
}
