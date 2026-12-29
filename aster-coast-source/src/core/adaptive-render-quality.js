// Local-only quality policy. No hardware identifiers are transmitted or stored.
// Known low-resource systems start Low. Unknown systems begin Medium; High is
// earned from sustained measured render cadence, never from a guessed GPU name.
const TIERS=['low','medium','high'];
const index=q=>TIERS.indexOf(q);
export function deviceQualityPolicy({memory=0,cores=0,coarse=false,minViewport=Infinity,software=false}={}){
 const knownWeak=software||(memory>0&&memory<=4)||(cores>0&&cores<=2);
 const smallTouch=coarse&&minViewport<740;
 const maximum=knownWeak?'low':smallTouch?'medium':'high';
 return {initial:knownWeak?'low':'medium',maximum,reason:software?'software WebGL':memory>0&&memory<=4?'limited memory':cores>0&&cores<=2?'limited CPU':smallTouch?'small touch display':'measured adaptive quality'};
}
export function createAdaptiveQuality(policy,{windowSize=75,upgradeWindows=3,downgradeWindows=2}={}){
 let tier=policy.initial,fast=0,slow=0,samples=[],changes=0,last=null;
 const percentile=(arr,q)=>arr.slice().sort((a,b)=>a-b)[Math.min(arr.length-1,Math.floor(arr.length*q))];
 function reset(){samples=[];fast=slow=0;last=null;}
 function observe(interval,cost){
  if(!Number.isFinite(interval)||!Number.isFinite(cost)||interval<=0||cost<0)return null;
  // Real frame intervals include rendering, CPU contention and GPU stalls.
  // CPU submit time adds evidence; a fast submit alone never promotes quality.
  samples.push([Math.min(interval,1000),Math.min(cost,1000)]);
  if(samples.length<windowSize)return null;
  const p75=percentile(samples.map(x=>x[0]),.75),p90=percentile(samples.map(x=>x[0]),.90),cpu=percentile(samples.map(x=>x[1]),.75);samples=[];
  const good=p90<=40&&cpu<=11,bad=p75>55||cpu>27;
  fast=good?fast+1:0;slow=bad?slow+1:0;last={frameP75:p75,frameP90:p90,submitP75:cpu,fast,slow};
  let next=tier;if(slow>=downgradeWindows&&index(tier)>0)next=TIERS[index(tier)-1];else if(fast>=upgradeWindows&&index(tier)<index(policy.maximum))next=TIERS[index(tier)+1];
  if(next===tier)return null;tier=next;changes++;reset();return tier;
 }
 return {observe,reset,info:()=>({tier,maximum:policy.maximum,reason:policy.reason,changes,last,sampleCount:samples.length})};
}
export function readLocalQualitySignals(){const n=globalThis.navigator??{};return {memory:Number(n.deviceMemory)||0,cores:Number(n.hardwareConcurrency)||0,coarse:!!globalThis.matchMedia?.('(pointer: coarse)').matches||Number(n.maxTouchPoints)>1,minViewport:Math.min(globalThis.innerWidth||Infinity,globalThis.innerHeight||Infinity)}}
