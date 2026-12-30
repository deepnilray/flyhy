import assert from 'node:assert/strict';
import {createFlightAudio} from '../source-v19/flight-audio.js';
let count=0,ctx;
const param=()=>({value:0,setTargetAtTime(v){this.value=v;count++},
 setValueAtTime(v){this.value=v},exponentialRampToValueAtTime(v){this.value=v},linearRampToValueAtTime(v){this.value=v}});
const node=()=>({gain:param(),frequency:param(),detune:param(),Q:param(),threshold:param(),knee:param(),ratio:param(),attack:param(),release:param(),connect(){},disconnect(){},start(){},stop(){}});
class MockContext {
 constructor(){this.state='suspended';this.sampleRate=1000;this.currentTime=0;this.destination=node();ctx=this}
 createGain(){return node()} createBiquadFilter(){return node()} createDynamicsCompressor(){return node()}
 createOscillator(){return node()} createBufferSource(){return node()}
 createBuffer(ch,n,sr){return {duration:n/sr,getChannelData:()=>new Float32Array(n)}}
 resume(){this.state='running';return Promise.resolve()}
 suspend(){this.state='suspended';return Promise.resolve()}
 close(){this.state='closed';return Promise.resolve()}
}
const a=createFlightAudio({AudioContextClass:MockContext});
let f={time:0,aircraft:'prop',phase:'airborne',speed:50,throttle:.5,rpm:1400};
assert(await a.unlock());
function tick(o={}){f.time+=.016;return a.update(f,{dt:.016,active:true,...o})}
tick();tick();
assert.equal(ctx.state,'running');
a.pause(true);
assert.equal(ctx.state,'suspended');
let before=count;
for(let i=0;i<600;i++){f.throttle=.25+Math.sin(i)*.1;tick({active:false})}
console.log('600 suspended updates: '+(count-before)+' AudioParam automation calls');
assert.equal(count-before,0);
assert.equal(a.info().graph.last.master,0);
assert.equal(a.info().graph.last.active,false);
f.warning='PULL UP';let v=tick();assert.equal(ctx.state,'running');
assert.equal(v.events.filter(e=>e.type==='terrain').length,1);assert(v.master>0);
f.phase='landed';f.warning='';v=tick();
assert.equal(v.events.filter(e=>e.type==='touchdown').length,1);
assert(count>before);assert.equal(a.info().graph.last,v);
a.dispose();console.log('PASS immediate resumed alert and touchdown with current sound state');
