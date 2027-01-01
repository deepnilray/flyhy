import {createFreeFlightAssist} from './free-flight-assist.js';
import {createJetCruiseAssist} from './jet-cruise-assist.js';
// Preserve the existing one-shot AC-07 demonstration; J-12 is a separate,
// reversible airborne cruise hold. Neither is ever authorized in Story.
export function createFreeFlightAutopilot(flight){
 const demo=createFreeFlightAssist(flight),cruise=createJetCruiseAssist();
 let selected=null,active=null;
 const select=s=>selected=s?.aircraft==='jet'?cruise:s?.aircraft==='prop'?demo:null;
 return {kind(s){select(s);return selected===cruise?'cruise':selected===demo?'demo':null},
  get enabled(){return !!active?.enabled},get used(){return !!selected?.used},get phase(){return selected?.phase??null},get target(){return selected===cruise?cruise.target:null},
  available(s,e){return !!select(s)?.available(s,e)},
  toggle(s,e){if(active?.enabled){active.cancel();return false}active=select(s);return active?.toggle(s,e)===true},
  cancel(){active?.cancel()},reset(){demo.reset();cruise.reset();active=selected=null},
  command(s,m){if(!active?.enabled)return m;if(active!==select(s)){active.cancel();return m}return active.command(s,m)}
 };
}
