import {f,w,dep} from './native-harness.mjs'
import {createCivilianFdmBridge} from '../../src/fdm/ac07-bridge.js'
import {readFile,writeFile} from 'node:fs/promises'
const bridgeURL=new URL('../../src/fdm/ac07-bridge.js',import.meta.url);
const src=(await readFile(bridgeURL,'utf8')).replace("'../data/world-frame.js'",JSON.stringify(new URL('../data/world-frame.js',bridgeURL).href));
const opposite=(await import('data:text/javascript;base64,'+Buffer.from(src.replace("set('fcs/steer-cmd-norm',-controls.rudder)","set('fcs/steer-cmd-norm',controls.rudder)")).toString('base64'))).createCivilianFdmBridge;
const wrap=v=>Math.atan2(Math.sin(v),Math.cos(v)),D=180/Math.PI;
const a=w.helle,base=f.spawn({departure:'airport',aircraft:'prop',mode:'full'});
let results=[];
for(const [implementation,make] of [['AC07-tailwheel',createCivilianFdmBridge],['FlightGear-reference-sign',opposite]]){
 for(const turn of [-.2,0,.2]){
  const b=await make({...dep,surfaceHeight:w.terrainHeight,controlFrame:'pilot'});
  let s=b.initialize({x:base.x,z:base.z,y:base.y,heading:base.heading,onGround:true,throttle:0});
  const h=s.heading,start={x:s.x,z:s.z};
  for(let k=0;k<60*4;k++)s=b.step({throttleSet:.4,rudder:k<120?0:turn,pitch:0,roll:0,wind:{x:0,y:0,z:0}},1/60);
  const cross=(s.x-start.x)*Math.cos(h)+(s.z-start.z)*Math.sin(h);
  results.push({implementation,turn,headingChange:wrap(s.heading-h)*D,cross,gs:s.groundSpeed,wow:s.wow,phase:s.phase});b.dispose()
 }
}
console.log(JSON.stringify(results,null,2));
await writeFile(new URL('./fg-reference-ground-result.json',import.meta.url),JSON.stringify(results,null,2)+'\n');
