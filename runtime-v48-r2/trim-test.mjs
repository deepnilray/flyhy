// Replay a trim click at every possible frame phase in one second, with real flight integration.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'
import {N as spawn,P as step} from './chunk-Z7LI7W3I.js'
const src=readFileSync(new URL('./app.js',import.meta.url),'utf8')
function cut(a,b){
  const i=src.indexOf(a),j=src.indexOf(b,i)
  assert(i>=0&&j>i,a)
  return src.slice(i,j)
}
const buttons={},yt=new Set(),d=spawn('airport','jet','full')
const base={...d},click=Math.PI/180
const c={d,yt,z:{weather:'clear'},A:{},po:{frame(){}},bi:()=>({}),Ut:()=>true,xi:()=>null,ce:false,
  gr:step,document:{getElementById:id=>buttons[id]??={dataset:{},setAttribute(){}}}}
// Use the actual controller, fixed rate, accumulator, and substep loop. No display needed.
vm.runInNewContext(cut('function Br(','var Ta=')+
  'var gt=Br({getFlight:()=>d,getState:()=>({started:true})});'+
  cut('var Me=0,be=null',',Mo=[')+';function frame(t,e=0,a=t){'+
  cut('t>.25&&(er=!0),Me=', 'let b=uo(Q,d,ze)')+'}',c)
const reset=()=>{Object.assign(d,base);c.gt.reset();c.Me=0;yt.clear()}
let misses=0
for(const rate of [15,24,30,45,60,90,120,144]){
  let lost=0
  for(let f=0;f<rate;f++){
    reset()
    c.Me=(f*Math.round(1/c.la)%rate)*c.la/rate
    buttons.fullTrimUp.onclick()
    for(let n=0;n<Math.ceil(rate*c.la);n++)c.frame(1/rate)
    if(Math.abs(d.trimAlpha-base.trimAlpha-click)>1e-10)lost++
  }
  console.log(rate+' Hz: '+lost+'/'+rate+' lost clicks')
  misses+=lost
}
assert.equal(misses,0,'Every click should reach the next physics tick')
reset()
buttons.fullTrimDown.onclick()
buttons.fullTrimDown.onclick()
yt.add('KeyT')
c.frame(4*c.la)
assert(Math.abs(d.trimAlpha-(base.trimAlpha-2*click+3*.035*c.la))<1e-10)
reset()
buttons.fullTrimDown.onclick()
buttons.fullFlapDown.onclick()
c.frame(c.la/2)
c.gt.reset()
c.frame(c.la/2)
assert.equal(d.trimAlpha,base.trimAlpha)
assert.equal(d.flapTarget,base.flapTarget)
buttons.fullFlapDown.onclick()
c.frame(c.la)
assert.equal(d.flapTarget,base.flapTarget+.25)
yt.add('KeyY')
c.frame(c.la)
assert(d.trimAlpha<base.trimAlpha)
console.log('Trim queue, key holds, reset and flap tests passed')
