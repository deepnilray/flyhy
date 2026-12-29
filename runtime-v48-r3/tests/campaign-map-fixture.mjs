// Exercise actual Story mission projections and map presentation. Only Canvas
// primitives, UI fields and terrain shading are replaced with recording doubles.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {createRouteChart} from '../mobile-cockpit.js'
import {E as De,G as Ot,a as ve,b as V,p as sr,s as Se,x as lr} from '../chunk-Z7LI7W3I.js'
import * as units from '../world-units.js'

const src=readFileSync(new URL('../app.js',import.meta.url),'utf8')
function code(a,b){
  const i=src.indexOf(a), j=src.indexOf(b,i)
  assert(i>=0&&j>i,'Missing source boundary '+a)
  return src.slice(i,j)
}
const elements={}
function f(id){
  return elements[id]??={dataset:{},setAttribute(k,v){this[k]=v}}
}
const paths=[], labels=[], stack=[]
let transform={x:0,y:0,angle:0}, line=[]
function project(x,y){
  const a=transform.angle
  return [transform.x+Math.cos(a)*x-Math.sin(a)*y,transform.y+Math.sin(a)*x+Math.cos(a)*y]
}
const ctx=new Proxy({
  createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
  save(){stack.push({...transform})},restore(){transform=stack.pop()},
  translate(x,y){transform.x+=x;transform.y+=y},rotate(angle){transform.angle+=angle},
  beginPath(){line=[]},moveTo(x,y){line.push(project(x,y))},lineTo(x,y){line.push(project(x,y))},
  stroke(){paths.push({style:this.strokeStyle,width:this.lineWidth,line})},
  measureText:text=>({width:text.length*8}),
  fillText(text,x,y){labels.push({text,x,y,width:this.measureText(text).width})}
},{get:(o,k)=>o[k]??(()=>{})})
globalThis.document={createElement:()=>({getContext:()=>ctx})}
const chart=createRouteChart(ctx,{sampleHeight:()=>0,sampleSurface:()=>({kind:1})})
const game={...units,De,Ot,ve,V,sr,Se,lr,f,So:f('map'),routeChart35:{
  draw(...args){game.info=chart.draw(...args);return game.info}
}}
runInNewContext(code('var Ta=CAMPAIGN_KEY','var Xr=e=>document')+
                code('function presentRouteChart(','function wi()'),game)
export function* missions(){
  assert.equal(game.qe.length,8)
  for(const leg of game.qe){
    const K={...game.Xt(),day:leg.day,leg:leg.leg}
    const m=game.qr(K)
    const field={airport:lr,leknes:sr}[m.destination]
    function draw(own,near){
      paths.length=labels.length=0
      Object.assign(game,{K,d:{...own,heading:0},nearRoute35:near})
      game._i()
      assert.equal(stack.length,0,'unbalanced canvas state')
      assert(labels.some(l=>l.text===m.to.icao),'must retain primary ICAO')
      assert.equal(game.So.dataset.targetName,game.info.targetName)
      return {...game.info,paths:[...paths],labels:[...labels],aria:game.So['aria-label']}
    }
    yield {K,m,field,draw}
  }
}
