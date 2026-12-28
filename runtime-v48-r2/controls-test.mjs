import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'
const src=readFileSync(new URL('./app.js',import.meta.url),'utf8')
const cut=(a,b)=>{let i=src.indexOf(a),j=src.indexOf(b,i);assert(i>=0&&j>i);return src.slice(i,j)}
const els={},handlers={}
function el(id){return els[id]??={id,style:{},setPointerCapture(){},getBoundingClientRect(){return {left:10,top:20,width:100,height:100}},addEventListener(k,cb){this[k]=cb}}}
let pad=[],c={f:el,pe:(v,l,h)=>Math.max(l,Math.min(h,v)),navigator:{getGamepads:()=>pad},window:{addEventListener(k,cb){handlers[k]=cb}},innerWidth:900,innerHeight:500,q:true,Y:false,re:false,xe:{isBlocked:()=>false},Qa(){},z:{controlMode:'keyboard'},yt:new Set,Re:{nose:0,roll:0,pitch:0,rudder:0,brake:0,throttle:0},Xe:new Map,Ze:null}
vm.runInNewContext(cut('function _o(','f("soundToggle").onclick')+cut('var At=f("stick")','function Pt()'),c)
function down(id,pointerId,x=60,y=70){el(id).onpointerdown({pointerId,button:0,clientX:x,clientY:y,preventDefault(){}})}
down('stick',1,60,40);assert.equal(c.bi().pitch,1)
handlers.pointermove({pointerId:1,clientX:60,clientY:100});assert.equal(c.bi().pitch,-1)
down('noseUp',2);down('rudderLeft',3);down('powerUp',4)
assert.deepEqual([c.bi().pitch,c.bi().rudder,c.bi().throttle],[1,-1,1])
el('noseUp').pointercancel({pointerId:2});handlers.pointerup({pointerId:1});el('rudderLeft').lostpointercapture({pointerId:3})
assert.equal(c.bi().pitch,0);assert.equal(c.bi().rudder,0)
c.yt.add('KeyW');assert.equal(c.bi().pitch,1);c.z.pitchDirection='reverse';assert.equal(c.bi().pitch,-1);c.yt.clear()
c.z.controlMode='gamepad';c.z.pitchDirection='standard';pad=[{connected:true,mapping:'standard',axes:[0,0,1,-1]}]
assert(c.bi().pitch>.6&&c.bi().rudder>.6);pad=[];assert.equal(c.bi().pitch,0)
c.z.controlMode='mouse';handlers.pointerdown({pointerType:'mouse',target:el('scene'),pointerId:5,clientX:50,clientY:70,preventDefault(){}})
handlers.pointermove({pointerId:5,clientX:50,clientY:170});assert.equal(c.bi().pitch,-1)
console.log('Control tests passed')