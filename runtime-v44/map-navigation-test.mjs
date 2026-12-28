import assert from 'node:assert/strict';
import {createRouteChart} from './mobile-cockpit.js';
import {s as points,x as airport,p as leknes} from './chunk-Z7LI7W3I.js';
const labels=[],arcs=[];
const noop=()=>{};
const ctx=new Proxy({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),measureText:text=>({width:text.length*8}),fillText:text=>labels.push(text),arc:(x,y,r)=>arcs.push([x,y,r])}, {get:(o,k)=>o[k]??noop});
globalThis.document={createElement:()=>({getContext:()=>ctx})};
const deps={sampleHeight:()=>10,sampleSurface:()=>({kind:1})};
const chart=createRouteChart(ctx,deps);
let routeCases=0,localCases=0,off=0,largestGain=0,shortCases=0,exactNames=0;
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
for(const [index,point] of points.entries()){
 const target={...point,index,type:'checkpoint'};
 const mission={id:String(index),to:target,fields:[airport,leknes],points};
 for(const offset of [0,40,250,600,1200,3000,10000,50000]){
  const state={x:point.x+offset,z:point.z-offset*.6,heading:.7,discovered:[]};
  for(const near of [false,true]){
   labels.length=0;arcs.length=0;
   const info=chart.draw(state,mission,{near,target});
   assert(info.targetName===point.name);
   assert(labels.includes(point.name),[point.name,labels]);
   assert(labels.includes(info.scaleMeters<1000?info.scaleMeters+'m':info.scaleMeters/1000+'km'));
   assert(Math.abs(info.distanceMeters-Math.hypot(offset,offset*.6)*.6)<1e-7);
   assert(info.scaleMeters<=info.spanMeters*.27+1e-8);
   for(const x of [...info.ownship,...info.destination])assert(x>=17.99&&x<=162.01);
   if(near){localCases++;assert.equal(info.spanMeters,6000);if(info.outside)off++;continue}
   routeCases++;exactNames++;
   assert(!info.outside);assert.deepEqual(info.destination,info.projectedDestination);
   if(distance(info.ownship,info.destination)<18)assert(arcs.some(a=>a[2]===10&&a[0]===info.destination[0]&&a[1]===info.destination[1]));
   assert(Math.abs(distance(info.ownship,info.destination)-Math.hypot(offset,offset*.6)*180/(info.spanMeters/.6))<1e-6);
   if(offset>0&&offset<3000){
    // Previous released overview used a fixed 10,000-source-metre minimum.
    const previousSpan=Math.max(10000,Math.abs(offset)*180/124,Math.abs(offset*.6)*180/124);
    const previousSeparation=Math.hypot(offset,offset*.6)*180/previousSpan;
    const gain=distance(info.ownship,info.destination)/previousSeparation;
    assert(gain>1);largestGain=Math.max(gain,largestGain);shortCases++;
   }
  }
 }
}
for(const [field,icao] of [[airport,'ENSH'],[leknes,'ENLK']]){
 const target={...field,icao,type:'airport'};
 const mission={id:icao,to:target,destination:field.id};
 for(const offset of [0,300,1000,40000]){
  const state={...field,x:field.x+offset,z:field.z-offset*.5,heading:field.heading,discovered:[]};
  const info=chart.draw(state,mission,{near:false,target});
  assert(info.spanMeters>=field.runwayLength*1.6*.6);assert(!info.outside);
  assert.deepEqual(info.destination,info.projectedDestination);routeCases++;
 }
}
assert(off>0);
console.log(JSON.stringify({routeCases,localCases,offChartLocal:off,shortLegCases:shortCases,exactNamedCheckpoints:exactNames,maxMarkerSeparationGain:largestGain,unit:'source coordinate projection, physical distance'}));
