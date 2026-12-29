import {strict as assert} from 'node:assert'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'
import {readout as updateReadout,label as updateLabel,caption as updateCaption} from '../hud-readouts.js'

function controller(path){
 const text=readFileSync(new URL(path,import.meta.url),'utf8')
 const program=text.slice(text.indexOf('function To()'),text.indexOf('var Rt=',text.indexOf('function To()')))
 let writes=0
 const nop=()=>{}
 const document={
   createTextNode(value){return {nodeType:3,data:String(value),get textContent(){return this.data}}},
   createElement(tag){return {
     localName:tag,ownerDocument:document,childNodes:[],style:{},classList:{toggle:nop},title:'',
     get firstChild(){return this.childNodes[0]},get lastChild(){return this.childNodes.at(-1)},
     get textContent(){return this.childNodes.map(n=>n.textContent).join('')},
     set textContent(t){this.replaceChildren(document.createTextNode(t??''))},
     set innerHTML(content){
       const parts=content.match(/^(.*?)<sup>(.+)<\/sup>$/)
       const sup=document.createElement('sup')
       sup.textContent=parts[2]
       this.replaceChildren(document.createTextNode(parts[1]),sup)
     },
     replaceChildren(...c){writes++;this.childNodes=c},append(child){writes++;this.childNodes.push(child)}
   }}
 }
 const nodes={},f=id=>nodes[id]??=document.createElement('div')
 const ctx={f,updateReadout,updateLabel,updateCaption,document,Et:()=>ctx.touch,Ut:d=>d.ground,
   pr:()=>({iasKnots:168,tasKnots:171,mach:.452}),gt:null,Xe:new Map(),$a:nop,q:true,Ee:nop,
   hr:1.944,pe:(n,a,b)=>Math.min(b,Math.max(a,n)),je:{},Nt:3.28,V:n=>n,Ht:n=>n,
   Q:{done:false,index:1,precision:85},ze:{seen:[1]},Se:[{name:'Test'}],ua:0,ce:false,K:{},
   journalSaved:true,wi:()=>f('chartCaption').textContent='ROUTE · 4 KM',ge:null,yr:()=>null,
   zt:()=>ctx.goal,tt:()=>({name:'Svolvær'}),z:{pitchDirection:'normal'}}
 vm.runInNewContext(program,ctx)
 return {ctx,run(){
   ctx.fa=ctx.d.phase
   const before=writes
   ctx.To()
   const display={}
   for(const id of ['speed','altitude','throttle','vertical','heading','direction','target','bearing','journeyLabel','warning','discovery','chartCaption','progress','airspeedBar','throttleBar']){
    const e=f(id)
    display[id]=[e.textContent,e.title,e.lastChild?.title,e.lastChild?.localName,e.style.width,e.style.display]
   }
   return {display,writes:writes-before}
 }}
}
const prev=controller('../../runtime-v48-r2/app.js'),next=controller('../app.js')
let cases=0,saved=0
for(const aircraft of ['prop','jet','concorde'])for(const phase of ['parked','taxi','landed','takeoff','airborne','boundary'])for(let k=0;k<16;k++){
 const state={aircraft,phase,x:27,y:210+k,z:15,ground:!['airborne','boundary'].includes(phase),
   physicsMode:k%2?'accessible':'full',throttle:.5,speed:83,heading:k*.42,
   vertical:k-8,discovered:[],warning:k%2?'GEAR':'',boundaryWarning:k%4===0,boundarySeconds:13}
 for(const c of [prev.ctx,next.ctx]){
   c.d=state
   c.Q.done=k%5===0
   c.Q.route=k%3?null:{id:'west',name:'West',checkpoints:[1,2,3]}
   c.goal=k%4===2?null:{name:'Fjord',d:6500+k*59,x:20,y:390,z:-100}
   c.touch=k%3===0
 }
 assert.deepEqual(next.run().display,prev.run().display)
 const after=next.run(),before=prev.run()
 assert.deepEqual(after.display,before.display)
 // The map stub writes its caption once. All the other unchanged fields
 // must retain the same nodes, including the target distance suffix.
 assert.equal(after.writes,1)
 saved+=before.writes-after.writes
 cases++
}
console.log({cases,saved})
