import {registerHooks} from 'node:module';
registerHooks({load(url,context,next){if (/\.(?:webp|png|jpg|jpeg|gz)(?:\?|$)/i.test(url))return {format:'module',source:'export default '+JSON.stringify(url),shortCircuit:true};return next(url,context)}});
import assert from 'node:assert/strict';
const {Terrain}=await import('../source-v19/terrain-stream.js');
const outcomes=[];
for(const n of [8,128,256]){
 const side=n+1,count=side*side,positions=new Float32Array(3*count);
 for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){const id=j*side+i;positions[3*id]=i;positions[3*id+1]=2;positions[3*id+2]=j;}
 const mesh={userData:{terrain:{n}},geometry:{attributes:{position:{array:positions}}}};
 const t=Object.assign(Object.create(Terrain.prototype),{morphs:new Map(),morphed:0,sampleMesh(){return 1},flushCoverage(){}});
 assert(t.morph(mesh,{},'up','fixture',null));
 const m=t.morphs.get('fixture'),expected=[];
 for(let j=1;j<n;j++)for(let i=1;i<n;i++)expected.push(j*side+i);
 assert.equal(m.ids.constructor,n===256?Uint32Array:Uint16Array);
 assert.deepEqual([...m.ids],expected,'all interior indices retained in order');
 const boundary=(i,j)=>i===0||j===0||i===n||j===n;
 for(let j=0;j<=n;j++)for(let i=0;i<=n;i++)assert.equal(positions[3*(j*side+i)+1],boundary(i,j)?2:1);
 for(let k=0;k<4;k++)t.advanceMorphs(.1);
 assert.equal(t.morphs.size,0);
 for(let id=0;id<count;id++)assert.equal(positions[3*id+1],2,'no wrapped write to boundary or incorrect interior');
 // Cancellation restores exactly, too.
 assert(t.morph(mesh,{},'up','fixture',null));t.cancelMorph('fixture');
 for(let id=0;id<count;id++)assert.equal(positions[3*id+1],2);
 outcomes.push({n,interior:expected.length,finalInterior:expected.at(-1),type:m.ids.constructor.name});
}
console.log('PASS Terrain.morph actual method all interior indices, advance/cancel and boundaries',JSON.stringify(outcomes));
