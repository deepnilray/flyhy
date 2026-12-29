// Exact normal-bank feel, continuous orientation through inverted flight.
export function cameraBankRoll(bank,mode){
 if(mode==="cockpit")return bank;
 const gain=mode==="chase"?.65:.15,wrapped=Math.abs(bank)<=Math.PI?bank:Math.atan2(Math.sin(bank),Math.cos(bank));
 const magnitude=Math.abs(wrapped),threshold=Math.PI/4;
 if(magnitude<=threshold)return gain*wrapped;
 const t=Math.min(1,(magnitude-threshold)/threshold),blend=t*t*(3-2*t);
 return gain*((1-blend)*wrapped+blend*Math.sin(wrapped));
}
