// Offline bench only. Pass a JSBSim checkout as argument (tested against
// JSBSim-Team/jsbsim 1a2e114d79af2430db02a4f7a4a85328cdc5d403).
// No third party aircraft is distributed with or installed into the game.
import fs from 'node:fs/promises';
import {join} from 'node:path';
import {JSBSimSdk,loadJSBSimModule} from '../public/fdm/sdk/index.js';
import '../public/fdm/proj4.js';
import {createCivilianFdmBridge,makeProjection} from '../src/fdm/ac07-bridge.js';
import {ac07Manual,createAc07Assist} from '../src/fdm/ac07-assist.js';
const source=process.argv[2];
if(!source)throw Error('Usage: node scripts/compare-native.mjs /path/to/jsbsim');
const base=new URL('../public/fdm/',import.meta.url);
const url=p=>new URL(p,base).href;
const read=p=>fs.readFile(join(source,p),'utf8');
// The WASM build fails to load the optional guidance switch. Remove only
// those systems and their three autopilot inputs in memory. Keep manual
// surface actuators, airframe, mass, engine and aerodynamic tables intact.
const reference=(await read('aircraft/c172x/c172x.xml'))
 .replace(/<system file="GNCUtilities"[\s\S]*?<autopilot file="c172ap"\s*\/>/,'')
 .replace(/<input>ap\/[^<]+<\/input>/g,'')
 .replace('file="eng_io320"','file="ac07_engine"')
 .replace('file="prop_75in2f"','file="ac07_prop"');
if(reference.includes('<input>ap/')||reference.includes('file="Autopilot"'))throw Error('Unexpected reference data');
const files={
 'aircraft/ac07/ac07.xml':reference,
 'engine/ac07_engine.xml':await read('engine/eng_io320.xml'),
 'engine/ac07_prop.xml':await read('engine/prop_75in2f.xml')
};
const moduleUrl=url('sdk/wasm/jsbsim_wasm.mjs'),wasmUrl=url('sdk/wasm/jsbsim_wasm.wasm');
const mod=await loadJSBSimModule({moduleUrl,wasmUrl,log:{console:false}});
const deg=180/Math.PI;
console.log('model,knots,axis,input,seconds,response_deg,peak_abs_sideslip_deg');
for(const model of ['C172x','AC07','Assisted']){
 for(const speedKnots of [75,92,105])for(const axis of ['roll','pitch','rudder'])for(const sign of [-1,1]){
  const assist=createAc07Assist({});
  const b=await createCivilianFdmBridge({projection:makeProjection(globalThis.proj4),
   surfaceHeight:()=>0,JSBSimSdk,moduleFactory:async()=>mod,
   wasmModuleUrl:moduleUrl,wasmBinaryUrl:wasmUrl,
   loadFile:key=>model==='C172x'?files[key]:fs.readFile(new URL('original-ac07/'+key,base),'utf8')});
  try{
   let state=b.initialize({x:0,z:0,y:360,speedKnots,levelTrim:true});
   const start=state.pitch,seconds=axis==='roll'?2:1,amplitude=sign*(axis==='roll'?.35:.15);
   let response=0,slip=0;
   for(let frame=0;frame<300;frame++){
    const command={[axis]:frame<60*seconds?amplitude:0};
    const c=model==='Assisted'?assist(state,command,1/60):model==='AC07'?ac07Manual(state,command):command;
    state=b.step(c);
    slip=Math.max(slip,Math.abs(state.beta)*deg);
    if(frame+1===60*seconds)response=(axis==='roll'?state.roll:axis==='pitch'?state.pitch-start:state.beta)*deg;
   }
   console.log([model,speedKnots,axis,amplitude,seconds,response.toFixed(3),slip.toFixed(3)].join(','));
  }finally{b.dispose()}
 }
}
