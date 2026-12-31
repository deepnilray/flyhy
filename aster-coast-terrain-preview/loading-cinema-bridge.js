// Retain the established V38 cinema and connect it to the rebuilt engine's
// real startup status. No video decode, simulated progress or artificial wait.
(()=>{
 const wrapper=document.getElementById('loading'),layer=document.getElementById('loadingCinema'),status=document.getElementById('loading-text'),retry=document.getElementById('retry');
 if(!wrapper||!layer||!status||!retry)return;
 const stage=layer.querySelector('.load-stage-label'),count=layer.querySelector('.load-count'),bar=layer.querySelector('.loading-line');
 const clear=()=>{bar.removeAttribute('aria-valuemin');bar.removeAttribute('aria-valuemax');bar.removeAttribute('aria-valuenow')};
 function interrupted(message){if(wrapper.hidden)return;layer.dataset.progress='interrupted';stage.textContent='LOAD INTERRUPTED';count.textContent='';bar.setAttribute('aria-hidden','true');clear();if(message&&status.textContent!==message)status.textContent=message;retry.hidden=false;}
 function update(){if(wrapper.hidden)return;const message=status.textContent.trim(),now=Number(status.dataset.progressNow),total=Number(status.dataset.progressTotal);
  if(!retry.hidden){interrupted();return}bar.removeAttribute('aria-hidden');
  if(Number.isFinite(now)&&total>0&&now<total){stage.textContent='PREPARING LOFOTEN';count.textContent='';layer.dataset.progress='determinate';layer.style.setProperty('--load-progress',Math.max(0,Math.min(100,now/total*100))+'%');bar.setAttribute('aria-valuemin','0');bar.setAttribute('aria-valuemax',String(total));bar.setAttribute('aria-valuenow',String(now));return}
  stage.textContent=/initializ|scene|assets|flight deck/i.test(message)?'PREPARING FLIGHT DECK':'INITIALIZING';count.textContent='';layer.dataset.progress='indeterminate';clear();
 }
 const observer=new MutationObserver(update);observer.observe(status,{childList:true,characterData:true,subtree:true,attributes:true,attributeFilter:['data-progress-now','data-progress-total']});observer.observe(wrapper,{attributes:true,attributeFilter:['hidden']});observer.observe(retry,{attributes:true,attributeFilter:['hidden']});
 retry.addEventListener('click',()=>location.reload());
 addEventListener('error',event=>{if(!wrapper.hidden&&(event instanceof ErrorEvent||event.target?.matches?.('script[type="module"][src]')))interrupted('Could not prepare the region. Reload to try again.')},true);
 addEventListener('unhandledrejection',()=>interrupted('Could not prepare the region. Reload to try again.'));
 update();
})();
