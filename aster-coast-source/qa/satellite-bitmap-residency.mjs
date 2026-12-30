import assert from 'node:assert/strict';
import {createSatelliteTextureResidency} from '../source-v19/satellite-texture-residency.js';
let clock=0,requests=[],textures=[],swapped=null,placeholderDisposes=0,failConstruction=false;
const placeholder={dispose(){placeholderDisposes++}};
const bitmaps=[];
function bitmap(w=2036,h=1806){const b={width:w,height:h,closes:0,close(){assert.equal(this.closes,0);this.closes++;this.width=0;this.height=0;}};bitmaps.push(b);return {image:b,bitmap:true};}
function plain(){return {image:{width:2760,height:2000},bitmap:false};}
const decode=()=>new Promise((resolve,reject)=>requests.push({resolve,reject}));
function makeTexture(image,anisotropy){if(failConstruction){failConstruction=false;throw Error('texture fail');}const t={source:{data:image,dataReady:true},anisotropy,updates:1,disposes:0,onUpdate:null,get image(){return this.source.data},set image(v){this.source.data=v},set needsUpdate(v){if(v)this.updates++},dispose(){this.disposes++}};textures.push(t);return t;}
const c=createSatelliteTextureResidency({placeholder,decode,makeTexture,onSwap:t=>{swapped=t},now:()=>clock});
const begin=async()=>{await Promise.resolve();return requests.at(-1)};
c.start();const a=await begin();assert.equal(requests.length,1);
c.setAnisotropy(2);c.setAnisotropy(8);const p=bitmap();a.resolve(p);await c.wait();assert.equal(textures.length,1);assert.equal(swapped.anisotropy,8);assert.equal(placeholderDisposes,1);assert.equal(p.image.closes,0);
const first=swapped,firstUpdate=first.updates;first.onUpdate();assert.equal(p.image.closes,1);assert.equal(first.source.dataReady,false);assert.deepEqual(first.image,{width:2036,height:1806});assert.equal(first.updates,firstUpdate,'retirement must not set needsUpdate');assert.equal(c.info().releasedActiveRGBABytes,2036*1806*4);assert.equal(c.info().released,true);
c.setAnisotropy(8);assert.equal(requests.length,1);
c.setAnisotropy(16);const b=await begin();assert.equal(swapped,first);assert.equal(first.disposes,0);assert.equal(first.updates,firstUpdate);
c.setAnisotropy(8);const stale=bitmap();b.resolve(stale);await c.wait();assert.equal(stale.image.closes,1);assert.equal(swapped,first);assert.equal(first.disposes,0);
c.setAnisotropy(2);const d=await begin();d.reject(Error('decode failure'));await c.wait();assert.equal(c.info().failures,1);assert.equal(swapped,first);c.setAnisotropy(2);await Promise.resolve();assert.equal(requests.length,3);
clock+=21000;c.setAnisotropy(2);const e=await begin();const newer=bitmap();e.resolve(newer);await c.wait();assert.equal(first.disposes,1);assert.equal(swapped.anisotropy,2);assert.equal(newer.image.closes,0);
const second=swapped;c.setAnisotropy(4);assert.equal(swapped,second);assert.equal(second.anisotropy,4);assert.equal(requests.length,4);second.onUpdate();assert.equal(newer.image.closes,1);
c.restore();const r=await begin();failConstruction=true;const failed=bitmap();r.resolve(failed);await c.wait();assert.equal(failed.image.closes,1);assert.equal(second.disposes,0);assert.equal(swapped,second);assert.equal(c.info().failures,2);
clock+=21000;c.restore();const f=await begin();f.resolve(plain());await c.wait();const html=swapped;assert.equal(second.disposes,1);assert.equal(c.info().released,false);assert.equal(html.source.dataReady,true);c.setAnisotropy(16);assert.equal(html.anisotropy,16);assert.equal(requests.length,6);c.restore();assert.equal(html.source.dataReady,true);
c.dispose();assert.equal(html.disposes,1);assert.equal(placeholderDisposes,1);assert.equal(c.info().disposed,true);
c.setAnisotropy(2);await Promise.resolve();assert.equal(requests.length,6);
let delayed,lateSwaps=0,latePlaceholderDisposed=0;const x=createSatelliteTextureResidency({placeholder:{dispose(){latePlaceholderDisposed++}},decode:()=>new Promise(resolve=>{delayed=resolve}),makeTexture,onSwap(){lateSwaps++}});x.start();await Promise.resolve();x.dispose();const late=bitmap();delayed(late);await x.wait();assert.equal(late.image.closes,1);assert.equal(lateSwaps,0);assert.equal(latePlaceholderDisposed,1);
let pendingDecode;const y=createSatelliteTextureResidency({placeholder:{dispose(){}},decode:()=>new Promise(resolve=>{pendingDecode=resolve}),makeTexture,onSwap:t=>{swapped=t}});y.start();await Promise.resolve();const notUploaded=bitmap();pendingDecode(notUploaded);await y.wait();const pendingTexture=swapped;y.dispose();assert.equal(notUploaded.image.closes,1);assert.equal(pendingTexture.disposes,1);
assert(bitmaps.every(b=>b.closes===1));console.log(JSON.stringify({pass:true,bitmaps:bitmaps.length,allBitmapCloseExactlyOnce:true,textureCount:textures.length,controller:c.info(),late:x.info()}));
