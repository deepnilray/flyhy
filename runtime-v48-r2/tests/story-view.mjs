import fs from 'node:fs'
import vm from 'node:vm'
import assert from 'node:assert/strict'
const src=fs.readFileSync(new URL('../app.js',import.meta.url),'utf8')
function cut(start,end){
 const i=src.indexOf(start),j=src.indexOf(end,i)
 assert(i>=0&&j>i,start)
 return src.slice(i,j)
}
const program=new vm.Script(cut('function It()', 'function pi()')+cut('function launchCampaign()', 'function Ti('))
let launches=0
for(const aircraft of ['prop','jet'])for(const status of ['ready','active','failed','leg-complete','day-complete']){
 const noop=()=>{},controls={},dataset={},f=id=>controls[id]??={style:{},focus:noop,setAttribute(k,v){this[k]=v},querySelector:()=>f(id+'-span')}
 const c={f,d:{aircraft,zoom:1.34,cam:'intro'},q:false,Y:false,re:false,ce:false,se:false,Be:{active:false},Eo:[],Ye:null,
  z:{aircraft},K:{status,attemptsThisLeg:1},pa:()=>true,Wr:noop,Vr:noop,St:noop,qr:()=>({aircraft}),Si:noop,Ae:()=>({title:'Leg'}),$r:noop,
  xe:{isBlocked:()=>false},me:{pause:noop},ge:{isResultOpen:()=>false,aircraft:()=>aircraft,hideResult:noop,renderMenu:noop,updateHUD:noop},
  campaignReturn:noop,campaignConflict:false,bt:noop,nt:noop,Le:noop,Ee:noop,Ao:noop,Pt:noop,A:{applySettings:noop},ma:noop,
  yo(movie,done){assert.equal(c.d.cam,'cockpit');done()},
  document:{body:{dataset,classList:{add:noop,remove:noop,toggle:noop}}}}
 program.runInNewContext(c)
 const check=(view,locked)=>{
   assert.equal(c.d.cam,view);assert.equal(dataset.camera,view);assert.equal(f('camera').disabled,locked)
   assert.equal(f('camera-span').textContent.toLowerCase(),view==='intro'?'chase':view)
   assert.match(f('camera')['aria-label'],locked?/locked/:/Change/);assert.equal(c.d.zoom,1)
 }
 c.launchCampaign();check('cockpit',true)
 c.bo();c.ha();c.bo();c.ha();c.vt();c.vt();check('cockpit',true)
 c.or();check('intro',false);c.It();check('chase',false)
 for(const view of ['cockpit','cinema','chase']){c.bo();check(view,false)}
 c.d.aircraft='concorde';c.bo();check('cinema',false)
 launches++
}
console.log({launches})
