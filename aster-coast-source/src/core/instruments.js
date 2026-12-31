const KNOT=1.943844,FT=3.28084;
const ground=new Set(['parked','taxi','takeoff','landed']);
export function instrumentReadout(state,airdata={}){
 const isGround=ground.has(state.phase);
 const kind=isGround?'GS':state.physicsMode==='full'||state.aircraft==='concorde'?'IAS':'TAS';
 const tas=Math.max(0,Number(airdata.tasKnots??(state.tas??state.speed??0)*KNOT));
 const gs=Math.max(0,Number((state.groundSpeed??state.speed??0)*KNOT));
 const ias=Math.max(0,Number(airdata.iasKnots??(state.ias??state.speed??0)*KNOT));
 // Inherited Helle geographic heading correction +12.47°. Not magnetic.
 const hdg=((state.heading*180/Math.PI+12.47)%360+360)%360;
 const trk=Number.isFinite(state.track)?((state.track*180/Math.PI+12.47)%360+360)%360:hdg;
 return Object.freeze({trackDeg:trk,bankDeg:(state.roll||0)*180/Math.PI,pitchDeg:(state.pitch||0)*180/Math.PI,speedKind:kind,speedKnots:kind==='GS'?gs:kind==='IAS'?ias:tas,speedUnit:'kt',iasKnots:ias,tasKnots:tas,groundSpeedKnots:gs,mach:airdata.mach??0,altitudeFeet:state.y*FT,altitudeUnit:'ft',verticalFpm:(state.vertical??0)*FT*60,verticalUnit:'ft/min',headingDeg:hdg,headingUnit:'deg',throttlePercent:state.throttle*100,nearMetres:state.near??null,indicatedApproximate:kind==='IAS'});
}
export function analogNeedle(value,min,max){
 if(!(max>min))throw Error('Invalid gauge span');
 return Math.PI*.75-Math.PI*1.5*Math.max(0,Math.min(1,(value-min)/(max-min)));
}

// The physical airspeed indicator never follows the digital GS/TAS display.
export function analogAirspeedKnots(readout={}){
 for(const value of [readout.iasKnots,readout.speedKnots])if(Number.isFinite(value))return Math.max(0,value);
 return 0;
}
