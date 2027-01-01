import {registerHooks} from 'node:module';
registerHooks({load(url,context,next){if(/\.(?:webp|png|jpg|jpeg|gz)(?:\?|$)/i.test(url))return {format:'module',source:'export default '+JSON.stringify(url),shortCircuit:true};return next(url,context)}});
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import * as T from '../source-v19/vendor/three.module.min.js';
import {makeFlightRelease} from '../src/adapters/flight-release.js';
import {bindRenderTerrain} from '../src/data/render-terrain-binding.js';
import {compactStaticTree} from '../source-v19/compact-attributes.js';
import {prepareOsmSource} from '../source-v19/lofoten-osm-data.js';
await prepareOsmSource();
const read=name=>fs.readFile(new URL('../public/'+name,import.meta.url));
const f=makeFlightRelease();await f.prepare({manifest:JSON.parse(await read('data/full-terrain-manifest.json')),pack:new Blob([await read('lofoten10m.fdtpack')]),baseURL:'file:///unused/'});
bindRenderTerrain({rawHeight:f.rawHeight,mappedSurface:f.mappedSurface,detailResolution:f.detailResolution});
const {Terrain,installTerrainErrorRows}=await import('../source-v19/terrain-stream.js');installTerrainErrorRows(JSON.parse(await read('data/full-terrain-errors.json')));
globalThis.location={search:'?geoAttributePrune=on&geoSparseBacking=off'};const terrain=Object.assign(Object.create(Terrain.prototype),{scene:new T.Scene(),mat:new T.MeshBasicMaterial(),map:new Map(),baseTiles:new Map(),baseSectors:[],interactiveLite:true});terrain.buildCoverage();
const {terrainHeight,mappedSurface}=await import('../source-v19/world.js');
const {makeN50ShoreQuery}=await import('../source-v19/shore-overlay.js');
const {makeGeographicScenery}=await import('../source-v19/lofoten-scenery.js');
const shore=makeN50ShoreQuery(),scenery=makeGeographicScenery({roadShoreFloor:(x,z)=>shore.isExactLand(x,z)?.18:-Infinity,height:(x,z)=>shore.shoreGroundHeight(x,z,terrainHeight),land:(x,z)=>shore.isExactLand(x,z)||[1,4].includes(mappedSurface(x,z).kind)||(!mappedSurface(x,z).kind&&terrainHeight(x,z)>.1)});
const {syncRoadFollowers}=await import('../source-v19/road-follow.js');
const old=makeGeographicScenery({roadRibbons:false,roadShoreFloor:(x,z)=>shore.isExactLand(x,z)?.18:-Infinity,height:(x,z)=>shore.shoreGroundHeight(x,z,terrainHeight),land:(x,z)=>shore.isExactLand(x,z)||[1,4].includes(mappedSurface(x,z).kind)||(!mappedSurface(x,z).kind&&terrainHeight(x,z)>.1)});
const h=a=>createHash('sha256').update(new Uint8Array(a.buffer,a.byteOffset,a.byteLength)).digest('hex');
// Include non-road triangles even inside mixed road/building/bridge meshes.
function nonRoadHash(g,groups){
 const count=g.attributes.position.count,skip=new Uint8Array(count),rank=new Uint32Array(count),hs=createHash('sha256');
 for(const group of groups??[])for(const i of group.starts)skip.fill(1,i,i+4);
 let k=0;for(let i=0;i<count;i++)if(!skip[i])rank[i]=k++;
 const idx=g.index.array,kept=[];for(let i=0;i<idx.length;i+=3){if(skip[idx[i]]||skip[idx[i+1]]||skip[idx[i+2]])continue;kept.push(rank[idx[i]],rank[idx[i+1]],rank[idx[i+2]])}
 hs.update(new Uint8Array(Uint32Array.from(kept).buffer));
 for(const [name,a]of Object.entries(g.attributes)){
  const values=a.array,bytes=new Uint8Array(values.buffer,values.byteOffset,values.byteLength),step=a.itemSize*values.BYTES_PER_ELEMENT;hs.update(name+':'+a.itemSize+':'+values.constructor.name);
  for(let i=0;i<count;){if(skip[i]){i++;continue}let j=i+1;while(j<count&&!skip[j])j++;hs.update(bytes.subarray(i*step,j*step));i=j}
 }
 return hs.digest('hex');
}
function metrics(root){let r={triangles:0,roadQuads:0,degenerateRoadQuads:0,zeroRoadNormalVertices:0,nonfinite:0,roadBytes:0,roadSync:{},otherMeshHashes:[],roadMeshes:0};root.traverse(o=>{if(!o.isMesh||!o.geometry?.index)return;const g=o.geometry;r.triangles+=g.index.count/3;const groups=o.userData.roadFollowers;r.otherMeshHashes.push(nonRoadHash(g,groups));if(!groups)return;r.roadMeshes++;const p=g.attributes.position,n=g.attributes.normal;r.roadBytes+=p.array.byteLength+n.array.byteLength+g.index.array.byteLength;syncRoadFollowers(o,terrain,{shoreFloor:(x,z)=>shore.isExactLand(x,z)?.18:-Infinity,stats:r.roadSync});for(const k of groups)for(const s of k.starts){r.roadQuads++;const duplicate=[0,1,2,3].some(i=>[0,1,2,3].some(j=>i<j&&p.getX(s+i)===p.getX(s+j)&&p.getY(s+i)===p.getY(s+j)&&p.getZ(s+i)===p.getZ(s+j)));if(duplicate)r.degenerateRoadQuads++;for(let i=s;i<s+4;i++){const q=Math.hypot(n.getX(i),n.getY(i),n.getZ(i));if(!Number.isFinite(q))r.nonfinite++;else if(q<.001)r.zeroRoadNormalVertices++;}}});r.otherMeshHashes.sort();return r;}
const A=metrics(old),B=metrics(scenery),unaffected=JSON.stringify(A.otherMeshHashes)===JSON.stringify(B.otherMeshHashes);delete A.otherMeshHashes;delete B.otherMeshHashes;
const result={base:'0aa7e8f3414571430d7960709c9a4d99c47bedd8',coverage:terrain.coverageStats,old:A,candidate:B,otherMeshHashesIdentical:unaffected};
assert(unaffected);assert.equal(terrain.coverageStats.missingKnown,0);assert.equal(terrain.coverageStats.landTiles,terrain.coverageStats.surveyTiles);assert.equal(A.degenerateRoadQuads,0);assert.equal(B.degenerateRoadQuads,0);assert.equal(B.zeroRoadNormalVertices,0);assert.equal(B.nonfinite,0);assert(B.roadQuads>=A.roadQuads);assert(B.triangles-A.triangles<500);console.log(JSON.stringify(result,null,2));

const {safeRoadRibbonFrames,roadRibbonQuad}=await import('../source-v19/road-ribbon.js');const {LofotenOSM}=await import('../source-v19/lofoten-osm-data.js');const roads=LofotenOSM.roads,height=(x,z)=>shore.shoreGroundHeight(x,z,terrainHeight),land=(x,z)=>shore.isExactLand(x,z)||[1,4].includes(mappedSurface(x,z).kind)||(!mappedSurface(x,z).kind&&terrainHeight(x,z)>.1);const {inAirfield}=await import('../source-v19/world.js');const C=Math.cos(.22313345317671715),S=Math.sin(.22313345317671715),local=p=>[C*p[0]*.1-S*p[1]*.1,-S*p[0]*.1-C*p[1]*.1],widths={motorway:12,trunk:9,primary:8,secondary:7,tertiary:6,minor:5.5,service:3.8,track:2.7,path:1.7,rail:3.2};
let joints={junctions:0,formerlyOpen:0,closedExactly:0,remainingGap:0,maxOldGap:0,maxNewGap:0,near:0,far:0,examples:[],nonShared:0};
function edge(a,b){return Math.max(Math.hypot(a.pts[1][0]-b.pts[0][0],a.pts[1][1]-b.pts[0][1]),Math.hypot(a.pts[2][0]-b.pts[3][0],a.pts[2][1]-b.pts[3][1]));}
for(const [id,cls,sub,bridge,raw] of roads){
 if(bridge==='tunnel'||bridge==='bridge'||cls==='ferry'||cls==='aeroway'||sub==='runway'||sub==='taxiway'||!widths[cls])continue;
 const pts=raw.map(local),width=widths[cls],far=cls!=='path'&&cls!=='track',f=safeRoadRibbonFrames(pts,width,height,land,inAirfield,far).frames;
 for(let i=1;i<pts.length-1;i++){
 const a=pts[i-1],b=pts[i],c=pts[i+1],l=Math.hypot(b[0]-a[0],b[1]-a[1]),r=Math.hypot(c[0]-b[0],c[1]-b[1]);if(l<.25||r<.25)continue; 
 if(f[i].bevel){joints.nonShared++;continue;}
 for(const step of far?[14,32]:[14]){
 const m=Math.ceil(l/step),n=Math.ceil(r/step),left=(e)=>roadRibbonQuad(a,b,width,(m-1)/m,1,e,height,land,inAirfield),right=(e)=>roadRibbonQuad(b,c,width,0,1/n,e,height,land,inAirfield);
 const oldL=left(null),oldR=right(null),newL=left([f[i-1].outgoing,f[i].incoming]),newR=right([f[i].outgoing,f[i+1].incoming]);
 if(oldL.reason||oldR.reason||newL.reason||newR.reason)continue;
 const base=edge(oldL,oldR),next=edge(newL,newR);joints.junctions++;result[step===14?'near':'far']++;if(base>joints.maxOldGap){joints.largestExample={id,cls,i,step,center:b,oldLeft:oldL.pts,oldRight:oldR.pts,newLeft:newL.pts,newRight:newR.pts,oldGap:base,newGap:next};}joints.maxOldGap=Math.max(joints.maxOldGap,base);joints.maxNewGap=Math.max(joints.maxNewGap,next);
 if(base>.001){joints.formerlyOpen++;if(next<1e-7)joints.closedExactly++;else {joints.remainingGap++;if(joints.examples.length<10)joints.examples.push({id,cls,i,step,base,next});}}
 }}}
console.log(JSON.stringify(joints,null,2));assert.equal(joints.remainingGap,0);assert.equal(joints.closedExactly,joints.formerlyOpen);assert(joints.closedExactly>=33000);

let st={lines:0,segments:0,bends:0,bevel:0,shared:0,terrainBevels:0,prepMs:0,baseValidCandidateOmitted:0,baseOmittedCandidateValid:0,clippedQuads:0,clippedEdges:0,airfieldRegressions:0,full:{base:0,candidate:0,total:0},far:{base:0,candidate:0,total:0},regressions:[]};
for(const [id,cls,sub,bridge,raw]of roads){if(bridge==='tunnel'||bridge==='bridge'||cls==='ferry'||cls==='aeroway'||sub==='runway'||sub==='taxiway'||!widths[cls])continue;const pts=raw.map(local),width=widths[cls],far=cls!=='path'&&cls!=='track',start=performance.now(),r=safeRoadRibbonFrames(pts,width,height,land,inAirfield,far),f=r.frames;st.prepMs+=performance.now()-start;st.terrainBevels+=r.terrainBevels;st.lines++;for(let i=1;i<f.length-1;i++)if(f[i].prev&&f[i].next){st.bends++;if(f[i].bevel)st.bevel++;else st.shared++;}for(let i=0;i<pts.length-1;i++){const a=pts[i],b=pts[i+1],l=Math.hypot(b[0]-a[0],b[1]-a[1]);if(l<.25)continue;st.segments++;const e=[f[i].outgoing,f[i+1].incoming];for(const step of far?[14,32]:[14]){const h=step===14?st.full:st.far,n=Math.ceil(l/step);for(let j=0;j<n;j++){const t=j/n,u=(j+1)/n,old=roadRibbonQuad(a,b,width,t,u,null,height,null,inAirfield),c=roadRibbonQuad(a,b,width,t,u,e,height,land,inAirfield);h.total++;if(!old.reason)h.base++;if(!c.reason)h.candidate++;if(c.clipped){st.clippedQuads++;st.clippedEdges+=c.clipped;}if(old.reason==='airfield'&&!c.reason)st.airfieldRegressions++;if(!old.reason&&c.reason){st.baseValidCandidateOmitted++;st.regressions.push({id,cls,i,j,step,reason:c.reason});}if(old.reason&&!c.reason)st.baseOmittedCandidateValid++;}}}}

assert.equal(st.baseValidCandidateOmitted,0);assert.equal(st.airfieldRegressions,0);assert(st.baseOmittedCandidateValid>=0);console.log(JSON.stringify(st));
