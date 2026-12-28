(() => {
 const layer=document.getElementById('loadingCinema'),status=document.getElementById('loadingRegion');
 if(!layer||!status)return;
 const label=layer.querySelector('.loading-status'),stage=layer.querySelector('.load-stage-label'),count=layer.querySelector('.load-count'),bar=layer.querySelector('.loading-line'),retry=layer.querySelector('.loading-retry');
 let done=false;
 const finish=()=>{if(done)return;done=true;observer.disconnect();window.removeEventListener('error',onStartupError,true);window.removeEventListener('unhandledrejection',fail);layer.classList.add('exiting');setTimeout(()=>layer.remove(),matchMedia('(prefers-reduced-motion: reduce)').matches?0:240)};
 function clearProgress(){bar.removeAttribute('aria-valuemin');bar.removeAttribute('aria-valuemax');bar.removeAttribute('aria-valuenow');}
 function fail(){if(done||status.hidden)return;clearProgress();bar.setAttribute('aria-hidden','true');layer.dataset.progress='interrupted';stage.textContent='LOAD INTERRUPTED';const message=status.textContent.trim();label.textContent=/could not|failed|reload/i.test(message)?message:'Could not prepare the region. Reload to try again.';count.textContent='';retry.hidden=false;}
 const onStartupError=event=>{if(event instanceof ErrorEvent||event.target?.matches?.('script[type="module"][src]'))fail()};
 function update(){
   if(done)return;
   if(status.hidden){finish();return}
   const text=status.textContent.trim()||'Preparing Lofoten…'; const tiles=text.match(/(\d+)\s*\/\s*(\d+)\s*tiles/i);
   if(/could not|failed|reload/i.test(text)){stage.textContent='LOAD INTERRUPTED';retry.hidden=false;count.textContent='';label.textContent=text;layer.dataset.progress='interrupted';bar.setAttribute('aria-hidden','true');clearProgress();return}
   retry.hidden=true;bar.removeAttribute('aria-hidden');
   if(tiles){
     const now=Number(tiles[1]),total=Number(tiles[2]);
     if(total>0&&now<total){stage.textContent='VALIDATING TERRAIN';count.textContent=now+' / '+total+' TILES';layer.dataset.progress='determinate';layer.style.setProperty('--load-progress',Math.max(0,Math.min(100,now/total*100))+'%');bar.setAttribute('aria-valuemin','0');bar.setAttribute('aria-valuemax',String(total));bar.setAttribute('aria-valuenow',String(now));label.textContent='Official Lofoten survey data';return}
     stage.textContent='PREPARING FLIGHT DECK';count.textContent='TERRAIN CHECKED';label.textContent='Building the scene and flight controls…';
   }else{stage.textContent='INITIALIZING';count.textContent='';label.textContent=text}
   layer.dataset.progress='indeterminate';clearProgress();
 }
 const observer=new MutationObserver(update);observer.observe(status,{attributes:true,attributeFilter:['hidden'],childList:true,characterData:true,subtree:true});
 retry.onclick=()=>location.reload();
 window.addEventListener('error',onStartupError,true);window.addEventListener('unhandledrejection',fail);
 update();
})();
