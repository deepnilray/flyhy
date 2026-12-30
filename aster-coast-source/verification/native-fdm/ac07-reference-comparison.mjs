import {dep,w} from './native-harness.mjs';
import {createCivilianFdmBridge} from '../../src/fdm/ac07-bridge.js';
import {writeFile} from 'node:fs/promises';
const D=180/Math.PI,wrap=x=>Math.atan2(Math.sin(x),Math.cos(x)),cases=[];
for(const [name,c] of [['neutral',{}],['pull',{pitch:.25}],['push',{pitch:-.25}],['left',{roll:-.25}],['right',{roll:.25}],['pedal-left',{rudder:-.2}],['pedal-right',{rudder:.2}]]){
 const b=await createCivilianFdmBridge({...dep,surfaceHeight:w.terrainHeight,controlFrame:'pilot'});
 const x=w.helle.x,z=w.helle.z,g=dep.projection.fromWorld(x,z),h=dep.projection.fromTrueHeading(g.lon,g.lat,0);
 const initial=b.initialize({x,z,y:914.4,heading:h,onGround:false,speedKnots:92,levelTrim:true,throttle:.55});
 let last;for(let i=0;i<60;i++)last=b.step({...c,wind:{x:0,y:0,z:0}},1/60);
 const row={name,initial:{ias:initial.iasKnots,y:initial.y,pitch:initial.pitch*D,roll:initial.fdmRoll*D,heading:initial.trueHeadingDeg},final:{ias:last.iasKnots,y:last.y,pitch:last.pitch*D,roll:last.fdmRoll*D,heading:last.trueHeadingDeg},delta:{pitch:(last.pitch-initial.pitch)*D,roll:(last.fdmRoll-initial.fdmRoll)*D,heading:wrap((last.trueHeadingDeg-initial.trueHeadingDeg)/D)*D}};
 cases.push(row);b.dispose()
}
console.log(JSON.stringify(cases,null,2));await writeFile(new URL('./ac07-reference-comparison-result.json',import.meta.url),JSON.stringify(cases,null,2)+'\n');
