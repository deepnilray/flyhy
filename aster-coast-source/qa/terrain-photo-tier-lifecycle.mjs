// Deterministic source-level lifecycle test; no browser or GPU claim.
// Pulls the actual size selector and updatePhoto function from production source.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const source=readFileSync(new URL('../src/data/coastal-render-contract.js',import.meta.url),'utf8');
const size=source.slice(source.indexOf('export function localPhotoSize('),source.indexOf('async function loadLocalPhoto(')).replace('export ','');
const lifecycle=source.slice(source.indexOf(' function updatePhoto(position,quality){'),source.indexOf('\n const land='));
assert(size&&lifecycle);
const prefix="const LOCAL_PHOTOS={leknes:{native:2400},reine:{native:1600}};\n__SIZE_FUNCTION__\nlet photoKey='leknes',photoSize=800,photoBlob={region:'leknes'},photo={anisotropy:1,dispose(){disposed++}},photoBitmap={close(){closed++}},photoPending=null,photoRetryBlob=null,photoRetryAt=0,photoDisposed=false,photoSwitches=0,photoTierSwitches=0,disposed=0,closed=0,fetches=0,now=0,failTexture=false;\nconst performance={now:()=>now},currentSpec=()=>({minE:0,maxN:0,span:1,kind:0}),FRAME={east:0,north:0},photoUniform={uLeknesActualPhoto:{},uLeknesPhotoOrigin:{value:{set(){}}},uActualPhotoSpan:{},uActualPhotoKind:{}};\nconst photoAnisotropy=(k,s)=>k==='reine'&&s>=1600?4:1;\nconst chooseLocalPhoto=(p,k)=>p?.region||k;\nconst makePhotoTexture=(b,k,s)=>{if(failTexture){failTexture=false;throw Error('injected construction failure');}return {anisotropy:photoAnisotropy(k,s),dispose(){disposed++}};};\nlet resolveLoad,rejectLoad;\nfunction loadLocalPhoto(k,q,blob){if(!blob)fetches++;return new Promise((resolve,reject)=>{resolveLoad=()=>resolve({bitmap:{close(){closed++}},size:localPhotoSize(k,q),photoKey:k,photoBlob:blob||{region:k}});rejectLoad=()=>reject(Error('mock'));});}\n";
const suffix="return {update(k,q){lastPhotoPosition={region:k};lastPhotoQuality=q;updatePhoto(lastPhotoPosition,q)},resolve(){resolveLoad()},reject(){rejectLoad()},failTexture(){failTexture=true},wait:async()=>{if(photoPending)await photoPending},tick(){now+=21000},close(){photoDisposed=true;photo.dispose();photoBitmap.close();photoBlob=photoRetryBlob=null},state:()=>({photoKey,photoSize,photoSwitches,photoTierSwitches,disposed,closed,fetches,pending:!!photoPending,anisotropy:photo.anisotropy,blob:photoBlob?.region})};";
const h=Function(prefix.replace('__SIZE_FUNCTION__',size)+lifecycle+'\n'+suffix)();
const rows=[];
function expect(key,size,label,extra={}){const a=h.state();assert.equal(a.photoKey,key,label);assert.equal(a.photoSize,size,label);for(const [k,v] of Object.entries(extra))assert.equal(a[k],v,label+' '+k);rows.push({label,...a});}
for(const [q,n] of [['medium',1200],['high',2400],['low',800]]){h.update('leknes',q);h.resolve();await h.wait();expect('leknes',n,q,{fetches:0});}
h.update('reine','high');h.update('reine','low');h.resolve();await h.wait();expect('leknes',800,'stale tier discarded',{fetches:1});h.update('reine','low');h.resolve();await h.wait();expect('reine',800,'region loaded, reusing stale decode source',{fetches:1});
h.update('reine','high');h.update('leknes','high');h.resolve();await h.wait();expect('reine',800,'stale region discarded',{fetches:1});
h.update('leknes','high');h.reject();await h.wait();expect('reine',800,'failed load retains prior',{fetches:2});h.update('leknes','high');expect('reine',800,'backoff',{pending:false});h.tick();h.update('leknes','high');h.resolve();await h.wait();expect('leknes',2400,'retry',{fetches:3});
h.failTexture();h.update('leknes','medium');h.resolve();await h.wait();expect('leknes',2400,'texture failure: new bitmap closed, active prior untouched',{fetches:3,closed:8,disposed:5});
h.update('leknes','medium');expect('leknes',2400,'texture failure backoff',{pending:false,closed:8,disposed:5});
h.tick();h.update('leknes','medium');h.resolve();await h.wait();expect('leknes',1200,'texture construction retry succeeds',{fetches:3,closed:9,disposed:6});
h.update('reine','high');h.close();h.resolve();await h.wait();expect('leknes',1200,'disposed pending closes',{fetches:4,pending:false,closed:11,disposed:7});
console.log(JSON.stringify({pass:true,cases:rows},null,2));
