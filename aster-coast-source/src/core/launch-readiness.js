// The loading overlay advances only on real local terrain work. The global
// coarse world is already resident; distant tiles continue normal streaming.
export function departurePending(terrain){
 if(!terrain||!Number.isFinite(terrain.cx)||!Number.isFinite(terrain.cz))return 0;
 const near=o=>o&&Math.max(Math.abs(o.cx-terrain.cx),Math.abs(o.cz-terrain.cz))<=1;
 const keys=new Set();
 for(const [key,o] of terrain.pending??[])if(near(o))keys.add(key);
 if(near(terrain.job?.o))keys.add(terrain.job.k);
 for(const key of terrain.morphs?.keys()??[])if(near(terrain.want?.get(key)))keys.add(key);
 return keys.size;
}
export function yieldPresentation(){
 return new Promise(resolve=>{
  let done=false,id,timer;
  const finish=()=>{if(done)return;done=true;clearTimeout(timer);if(id!==undefined)globalThis.cancelAnimationFrame?.(id);resolve()};
  // On visible tabs let the progress UI paint; hidden/context-suspended tabs
  // must not leave an unresolved loading promise.
  timer=setTimeout(finish,40);
  if(typeof globalThis.requestAnimationFrame==='function')id=globalThis.requestAnimationFrame(()=>setTimeout(finish,0));
 });
}
export async function warmDepartureTerrain({terrain,step,onProgress=()=>{},canContinue=()=>true,maxMs=5500,now=()=>performance.now(),yieldWork=yieldPresentation}){
 const started=now();let pending=departurePending(terrain),steps=0,changed=false;
 while(pending&&now()-started<maxMs){
  if(!canContinue())throw Error('Flight preparation interrupted');
  onProgress('Preparing nearby terrain · '+pending+' remaining');
  await yieldWork();
  if(!canContinue())throw Error('Flight preparation interrupted');
  if(now()-started>=maxMs)break;
  changed=!!step()||changed;steps++;pending=departurePending(terrain);
 }
 if(!canContinue())throw Error('Flight preparation interrupted');
 return {steps,changed,pending,elapsedMs:Math.max(0,now()-started),budgetReached:pending>0};
}
