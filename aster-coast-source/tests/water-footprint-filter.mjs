import assert from 'node:assert/strict';
import fs from 'node:fs';
import {applyWaterFootprintFilter} from '../source-v19/water-footprint-filter.js';
const s=fs.readFileSync(new URL('../source-v19/atmosphere.js',import.meta.url),'utf8'),start=s.indexOf('const waterFragBase=`'),end=s.indexOf('}`;',start)+1;
assert(start>=0&&end>start);const base=s.slice(start,end),improved=applyWaterFootprintFilter(base,true);
assert.equal(applyWaterFootprintFilter(base,false),base);assert(base.includes('fwidth(r)'));assert(!improved.includes('fwidth(r)'));assert(improved.includes('pixelDx=dFdx(p),pixelDy=dFdy(p)'));assert(improved.includes('rot*pixelDx,rot*pixelDy'));assert.equal((base.match(/uniform sampler/g)||[]).length,(improved.match(/uniform sampler/g)||[]).length);
const fract=x=>x-Math.floor(x),mix=(a,b,t)=>a+(b-a)*t,clamp=x=>Math.min(1,Math.max(0,x)),sm=(a,b,x)=>{let t=clamp((x-a)/(b-a));return t*t*(3-2*t)};
function hash(x,y){x=fract(x*123.34);y=fract(y*456.21);let d=x*(x+45.32)+y*(y+45.32);return fract((x+d)*(y+d))}
function noise(x,y){let i=Math.floor(x),j=Math.floor(y),u=sm(0,1,fract(x)),v=sm(0,1,fract(y));return mix(mix(hash(i,j),hash(i+1,j),u),mix(hash(i,j+1),hash(i+1,j+1),u),v)}
const shapes=[x=>x,x=>sm(.73,.96,x),x=>sm(.52,.83,x),x=>sm(.22,.78,x)],means=[.5,.0613,.2409,.5],coverage=(v,c,m)=>mix(v,m,sm(.5,2.5,c));let seed=123,r=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const meanMeasured=[0,0,0,0];for(let i=0;i<30000;i++){const v=noise(r()*8000-4000,r()*8000-4000);for(let k=0;k<4;k++)meanMeasured[k]+=shapes[k](v)/30000;}for(let k=0;k<4;k++)assert(Math.abs(meanMeasured[k]-means[k])<.009);
let results=[],nearExact=0;
seed=123;for(let aspect of [1,.25])for(let w of [.25,.5,1,2,4,8]){let old=[0,0,0,0],ne=[0,0,0,0];const n=400;for(let i=0;i<n;i++){let x=r()*1000,y=r()*1000,center=noise(x,y),ref=[0,0,0,0];for(let a=0;a<16;a++)for(let b=0;b<16;b++){let q=noise(x+((a+.5)/16-.5)*w,y+((b+.5)/16-.5)*w*aspect);for(let k=0;k<4;k++)ref[k]+=shapes[k](q)/256;}for(let k=0;k<4;k++){let v=shapes[k](center),m=coverage(v,w*Math.sqrt(aspect),means[k]);if(w*Math.sqrt(aspect)<=.5){assert.equal(m,v);nearExact++;}old[k]+=(v-ref[k])**2;ne[k]+=(m-ref[k])**2;}}
 for(let k=0;k<4;k++)assert(ne[k]<=old[k]+1e-12,'candidate coverage must improve shape MSE');
 results.push({aspect,w,old:old.map(x=>x/n),candidate:ne.map(x=>x/n)});}
const integral=(x,a,b)=>{const t=clamp((x-a)/(b-a));return (b-a)*(t*t*t-.5*t*t*t*t)+Math.max(0,x-b)},edge=(d,a,b,foot)=>{const raw=1-sm(a,b,d),h=Math.min(12,Math.max(0,foot*.5));if(h<=.5)return raw;return mix(raw,clamp(1-(integral(d+h,a,b)-integral(d-h,a,b))/(2*h)),sm(.5,2,h));};let shore=[];
for(const footprint of [.25,1,2,4,8,16,24]){let old=0,ne=0,N=0;for(let run=-1.8;run<=1.8001;run+=.3)for(let d=0;d<=32;d+=.2){const a=2+run,b=10.5+run,h=footprint*.5,raw=1-sm(a,b,d),v=edge(d,a,b,footprint);let ref=0;for(let i=0;i<256;i++)ref+=(1-sm(a,b,d+(2*(i+.5)/256-1)*h))/256;old+=(raw-ref)**2;ne+=(v-ref)**2;N++;if(footprint<=1)assert.equal(v,raw);assert(v>=0&&v<=1);}
 assert(ne<=old+1e-10);for(const d of [32,64,72])assert(edge(d,.2,12.3,footprint)<1e-12);shore.push({footprint,oldMSE:old/N,candidateMSE:ne/N,cases:N});}
let radialTests=0,radialMaxError=0;
for(let i=0;i<2000;i++){const dx=r()*.8-.4,dy=r()*.8-.4,rr=Math.hypot(dx,dy);if(rr<.04)continue;const px=(r()-.5)*1e-4,py=(r()-.5)*1e-4,qx=(r()-.5)*1e-4,qy=(r()-.5)*1e-4;
 const analytic=(Math.abs((dx*px+dy*py)/rr)+Math.abs((dx*qx+dy*qy)/rr)),finite=Math.abs(Math.hypot(dx+px,dy+py)-rr)+Math.abs(Math.hypot(dx+qx,dy+qy)-rr);radialMaxError=Math.max(radialMaxError,Math.abs(analytic-finite));radialTests++;}
assert(radialMaxError<1e-6);for(let i=0;i<2000;i++){const w=i/2000*.25,old=1-sm(.055,.23,w),v=old*(1-sm(.28,1.85,85*w));assert(v<=old&&v>=0);if(85*w<=.28)assert.equal(v,old);}
console.log(JSON.stringify({pass:true,scope:'CPU numerical proxy using original GLSL value-noise equations and 16x16 sample reference. Not actual GPU/raster/performance; visual candidate only.',offShaderByteExact:true,nearExact,meanMeasured,means,shapes:['linear grain','far cap coverage','foam grain coverage','ragged shoreline coverage'],noise:results,shore,radialTests,radialMaxError},null,2));
