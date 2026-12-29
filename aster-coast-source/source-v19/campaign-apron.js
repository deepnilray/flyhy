import * as T from './vendor/three.module.min.js';
import {makeAirportCast} from './airport_cast.js';
// The ground scene uses the surveyed apron, not an independently fabricated
// landscape. It exists only during a story walk and is hidden during flight.
const CAST=[
 ['instructor',-98.45,-266.60,1.3],
 ['mechanic',-98.50,-259.00,1.1]
];
const CRATE=[-95.30,-263.80];
const START=[-95.40,-267.30];
export function createCampaignApron({scene,apron,valid,airfield}) {
 let cast=null,props=null,propsKind=null,active=false,currentFov=56,previousElapsed=0,failed=false;
 const safe=(x,z)=>valid(x,z)&&Number.isFinite(apron.at(x,z));
 const available=[START,CRATE,...CAST.map(([,x,z])=>[x,z])].every(([x,z])=>safe(x,z));
 const materials={card:new T.MeshStandardMaterial({color:0x8b6947,roughness:.96}),tape:new T.MeshStandardMaterial({color:0xbb935a,roughness:.91}),label:new T.MeshStandardMaterial({color:0xe9e1dc,roughness:.94}),cart:new T.MeshStandardMaterial({color:0x4b5358,roughness:.84})};
 const makeProps=(kind)=>{
  const g=new T.Group();g.name='Campaign parcels and handover manifest';
  const box=(w,h,d,x,y,z,mat)=>{const o=new T.Mesh(new T.BoxGeometry(w,h,d),materials[mat]);o.position.set(x,y,z);g.add(o);return o;};
  box(.82,.10,.58,0,.09,0,'cart');
  const pieces=kind==='letters'?[[ -.19,.24,-.13,.34,.20,.23],[.19,.24,-.13,.34,.20,.23],[-.19,.24,.13,.34,.20,.23],[.19,.24,.13,.34,.20,.23],[-.20,.43,-.12,.31,.18,.23],[.18,.45,-.10,.34,.22,.25],[-.04,.43,.14,.34,.18,.23],[-.08,.61,-.08,.34,.16,.27]]:kind==='passengers'?[[-.19,.30,.02,.35,.32,.38],[.19,.27,-.04,.34,.26,.37]]:[[-.18,.28,.05,.36,.28,.40],[.18,.25,.04,.34,.22,.39],[-.12,.51,0,.32,.18,.31]];
  for(const [x,y,z,w,h,d] of pieces){
   box(w,h,d,x,y,z,'card');box(.055,.006,d,x,y+h/2+.003,z,'tape');box(.13,.007,.10,x+.08,y+h/2+.005,z,'label');
  }
  box(.23,.012,.14,kind==='letters'?-.08:.18,kind==='letters'?.701:kind==='passengers'?.406:.378,-.02,'label');
  const h=apron.at(...CRATE);g.position.set(CRATE[0],h+.005,CRATE[1]);scene.add(g);g.visible=false;return g;
 };
 const hide=()=>{if(cast)cast.root.visible=false;if(props)props.visible=false;active=false};
 function update(p,camera,quality){
  if(!p||!available||failed){hide();return false;}
  try {
  if(!cast){cast=makeAirportCast(airfield,{apron,places:CAST,valid:safe});scene.add(cast.root);cast.root.name='Campaign: Ingrid and Eirik';cast.cast[0].root.name='Ingrid · operations';cast.cast[1].root.name='Eirik · airport crew';}
  const kind=p.mission==='letters-1'?'letters':p.passengers?'passengers':'cargo';
  if(!props||propsKind!==kind){if(props){scene.remove(props);props.traverse(o=>{if(o.geometry)o.geometry.dispose()});}props=makeProps(kind);propsKind=kind;}
  const baseFov=camera.aspect<.8?64:56;if(!active){currentFov=baseFov;previousElapsed=p.elapsed}
  active=true;cast.root.visible=true;props.visible=!p.collected;
  const y=apron.at(p.x,p.z);if(!Number.isFinite(y)){hide();return false;}
  camera.position.set(p.x,y+1.64+(p.bob||0),p.z);
  camera.up.set(0,1,0);camera.lookAt(p.x+Math.sin(p.yaw)*Math.cos(p.pitch)*12,y+1.64+(p.bob||0)+Math.sin(p.pitch)*12,p.z+Math.cos(p.yaw)*Math.cos(p.pitch)*12);
  const wantedFov=p.character==='cargo'?50:p.character?44:baseFov,delta=Math.max(0,p.elapsed-previousElapsed);previousElapsed=p.elapsed;currentFov=(p.reducedMotion||globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches)?wantedFov:currentFov+(wantedFov-currentFov)*(1-Math.exp(-delta*7));camera.fov=currentFov;camera.zoom=1;camera.near=.12;camera.updateProjectionMatrix();
  cast.update(p.elapsed,camera.position,quality,true,{speaker:p.character});
  return true;
  }catch(e){failed=true;hide();console.warn('Optional ground story unavailable:',e.message);return false;}
 }
 return {get available(){return available&&!failed},valid:safe,update,hide,info:()=>({available:available&&!failed,active,loaded:!!cast,characters:cast?.cast.length||0,cargoVisible:!!props?.visible,propsKind})};
}
