import {createCivilianFdmBridge,makeProjection} from './ac07-bridge.js';
const base=new URL('fdm/',document.baseURI),url=p=>new URL(p,base).href;
let deps=null;
async function load(){
 const [sdk]=await Promise.all([import(/* @vite-ignore */ url('sdk/index.js')),import(/* @vite-ignore */ url('proj4.js'))]);
 const xml=new Map(await Promise.all(['aircraft/ac07/ac07.xml','engine/ac07_engine.xml','engine/ac07_prop.xml'].map(async name=>{const r=await fetch(url('original-ac07/'+name));if(!r.ok)throw Error('AC-07 asset unavailable: '+name);return [name,await r.text()]})));
 // Reuse a single compiled module/memory. Each flight still gets its own
 // FGFDMExec and command/terrain state; the aircraft files are immutable.
 const moduleUrl=url('sdk/wasm/jsbsim_wasm.mjs'),wasmUrl=url('sdk/wasm/jsbsim_wasm.wasm');
 const module=await sdk.loadJSBSimModule({moduleUrl,wasmUrl,log:{console:false}});
 const moduleFactory=async()=>module;
 return {JSBSimSdk:sdk.JSBSimSdk,moduleFactory,wasmModuleUrl:url('sdk/wasm/jsbsim_wasm.mjs'),wasmBinaryUrl:url('sdk/wasm/jsbsim_wasm.wasm'),projection:makeProjection(globalThis.proj4),loadFile:name=>xml.get(name),controlFrame:'core-solver'};
}
const winds={overcast:[3,0,-1.5,.5],rain:[5,.1,-3,1],maritime:[6,0,-4,1.8],clear:[0,0,0,0]};
export async function createRuntime(s,surfaceHeight){
 const dep=await(deps??=load().catch(e=>{deps=null;throw e})),bridge=await createCivilianFdmBridge({...dep,surfaceHeight});let disposed=false;
 try{const ground=['parked','taxi','takeoff','landed'].includes(s.phase),app=s.approachStart;
 const init=bridge.initialize({x:s.x,z:s.z,y:s.y,heading:s.heading,onGround:ground,speedKnots:ground?0:app?82:92,levelTrim:!ground&&!app,throttle:ground?0:app?.3:Math.max(.4,Math.min(.8,s.throttle)),pitchDeg:ground?10.9:app?5:3,gammaDeg:app?-3:0,flaps:app?.5:0});
 Object.assign(s,init,{fdmModel:'ac07-jsbsim',physicsMode:'full',aircraft:'prop',pause:false,warning:'',departed:!ground,gear:1,gearTarget:1,flapTarget:app?.5:0,landings:0,cam:'cockpit'});
 return {step(s,cmd,dt){if(disposed)throw Error('Released flight engine');if(s.phase==='crashed')return s;
 const [wx,wy,wz,am]=winds[cmd.weather]??winds.clear,t=s.time,wind=cmd.wind??{x:wx+am*Math.sin(.37*t+s.x*.0009),y:wy+.25*am*Math.sin(.71*t+s.z*.0013),z:wz+.7*am*Math.sin(.53*t+s.z*.0006)};
 const before=s.phase,rot=s.propPhase||0,q=bridge.step({...cmd,wind},dt);Object.assign(s,q);s.propPhase=(rot+q.rpm*Math.PI*2/60*dt)%(Math.PI*2);s.gearTarget=1;s.departed ||=q.phase==='airborne';s.landings+=(q.phase==='landed'&&before==='airborne'?1:0);s.maxAlt=Math.max(s.maxAlt||0,s.y);
 const roof=cmd.obstacleTop?.(s.x,s.z)??-Infinity,ground=surfaceHeight(s.x,s.z);if((roof>ground+1&&s.y-.2<roof)||(s.wow&&ground<.05)){s.phase='crashed';s.warning='SORTIE ENDED · '+(roof>ground+1?'OBSTACLE CONTACT':'WATER CONTACT')}return s;},dispose(){if(!disposed){disposed=true;bridge.dispose()}}};
 }catch(e){bridge.dispose();throw e}
}
