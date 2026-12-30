// Educational study only. The pinned upstream C172P model says not to sell
// it; it is NOT bundled or checkpointed with this game. Supply the original
// three study files in /tmp/flightgear-reference-c172p-study separately.
import {dep} from './native-harness.mjs';
import {readFile,writeFile} from 'node:fs/promises';
const ref='/tmp/flightgear-reference-c172p-study/',paths={'aircraft/c172p/c172p.xml':'c172p.xml','engine/eng_io320.xml':'eng_io320.xml','engine/prop_75in2f.xml':'prop_75in2f.xml'},xml={};
for(const [p,n] of Object.entries(paths))xml[p]=await readFile(ref+n,'utf8');
const DT=1/60,D=180/Math.PI,cl=x=>Math.max(-1,Math.min(1,x)),wrap=x=>Math.atan2(Math.sin(x),Math.cos(x));
async function create(ground=false){
 const sdk=await dep.JSBSimSdk.create({moduleFactory:dep.moduleFactory,log:{console:false}});for(const [p,x] of Object.entries(xml))sdk.writeDataFile(p,x);
 if(!sdk.loadModel('c172p'))throw Error('Pinned C172P load failed');
 sdk.setDt(DT);const set=(k,v)=>sdk.setPropertyValue(k,v),get=k=>sdk.getPropertyValue(k);
 const ic={'ic/lat-geod-deg':68.25,'ic/long-gc-deg':14.6,'ic/psi-true-deg':0,'ic/terrain-elevation-ft':0,'ic/phi-deg':0,'ic/theta-deg':ground?0:3};
 if(ground)Object.assign(ic,{'ic/h-agl-ft':4.5,'ic/u-fps':0,'ic/v-fps':0,'ic/w-fps':0});else Object.assign(ic,{'ic/h-sl-ft':3000,'ic/vc-kts':92,'ic/gamma-deg':0});
 for(const[k,v]of Object.entries(ic))set(k,v);if(!sdk.runIc())throw Error('Reference IC failed');
 set('fcs/mixture-cmd-norm',1);set('propulsion/set-running',-1);set('fcs/throttle-cmd-norm',ground?0:.55);set('fcs/flap-cmd-norm',0);
 let trimCompleted=null;
 if(!ground){
  sdk.doTrim(1);trimCompleted=get('simulation/trim-completed');
  if(trimCompleted===1)for(const[axis,p]of[['pitch','elevator'],['roll','aileron'],['yaw','rudder']]){
   const a='fcs/'+axis+'-trim-cmd-norm',b='fcs/'+p+'-cmd-norm';set(a,cl(get(a)+get(b)));set(b,0)
  }
 }
 const power=get('fcs/throttle-cmd-norm'),r=()=>({time:get('simulation/sim-time-sec'),heading:get('attitude/heading-true-rad'),pitch:get('attitude/pitch-rad'),roll:get('attitude/roll-rad'),wow:get('gear/wow'),speed:get('velocities/vg-fps')*.3048,ias:get('velocities/vc-kts'),y:get('position/h-sl-ft')*.3048,vertical:get('velocities/h-dot-fps')*.3048,weightLb:get('inertia/weight-lbs')});
 function step(c={}){
  const p=cl(Number(c.pitch)||0),b=cl(Number(c.roll)||0),y=cl(Number(c.rudder)||0);set('fcs/elevator-cmd-norm',-p);set('fcs/aileron-cmd-norm',b);set('fcs/rudder-cmd-norm',-y);
  // Documented FlightGear generic steering convention for nosewheel.
  set('fcs/steer-cmd-norm',y);set('fcs/throttle-cmd-norm',Number.isFinite(c.throttleSet)?c.throttleSet:power);
  if(!sdk.run())throw Error('Reference engine stopped');return r();
 }
 return{r,step,trimCompleted,dispose(){const handle=sdk.exec;sdk.destroy();if(handle?.isDeleted?.()===false)handle.delete()}};
}
const cases=[];
for(const [name,c] of [['neutral',{}],['pull',{pitch:.25}],['push',{pitch:-.25}],['left',{roll:-.25}],['right',{roll:.25}],['pedal-left',{rudder:-.2}],['pedal-right',{rudder:.2}]]){
 const b=await create(),initial=b.r();let last;for(let i=0;i<60;i++)last=b.step(c);
 cases.push({name,trimCompleted:b.trimCompleted,initial,final:last,delta:{pitch:(last.pitch-initial.pitch)*D,roll:(last.roll-initial.roll)*D,heading:wrap(last.heading-initial.heading)*D}});b.dispose()
}
for(const turn of [-.2,0,.2]){
 const b=await create(true),initial=b.r();let last;for(let i=0;i<240;i++)last=b.step({throttleSet:.4,rudder:i<120?0:turn});
 cases.push({name:'ground'+turn,initial,final:last,delta:{heading:wrap(last.heading-initial.heading)*D}});b.dispose();
}
console.log(JSON.stringify(cases,null,2));await writeFile(new URL('./jsbsim-c172p-reference-study-result.json',import.meta.url),JSON.stringify(cases,null,2)+'\n');
