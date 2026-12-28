import assert from "node:assert/strict"
import {createRouteChart} from "./mobile-cockpit.js"
import {s as points,x as airport,p as leknes} from "./chunk-Z7LI7W3I.js"
const noop=()=>{}
const ctx=new Proxy({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),measureText:text=>({width:text.length*8})},{get:(o,k)=>o[k]??noop})
globalThis.document={createElement:()=>({getContext:()=>ctx})}
const chart=createRouteChart(ctx,{sampleHeight:()=>10,sampleSurface:()=>({kind:1})})
let off=0,legs=0
for(const [start,ids] of [[airport,[0,1,2,3]],[leknes,[12,13,14,15,16,17,18,12]]]){
 let own=start
 for(const index of ids){
  const target={...points[index],index,type:'checkpoint'}
  const state={...own,heading:0,discovered:[]}
  for(const near of [true,false]){
   const info=chart.draw(state,{id:String(index),to:target,fields:[airport,leknes],points},{near,target})
   if(near&&info.outside)off++
   if(!near)assert(!info.outside)
   for(const val of [...info.ownship,...info.destination])assert(val>=17.99&&val<=162.01)
  }
  own=target;legs++
 }
}
assert.equal(legs,12);assert(off>=5)
console.log(legs,'legs with both map scales passed')
