(()=>{const layer=document.getElementById('loadingCinema'),status=document.getElementById('loadingRegion');if(!layer||!status)return;const label=layer.querySelector('.loading-status'),retry=layer.querySelector('.loading-retry'),video=layer.querySelector('video');let done=false;
const startupError=()=>{if(!done&&!status.hidden)status.textContent='Could not prepare the region. Please reload to retry.'};
const onStartupError=event=>{if(event instanceof ErrorEvent||event.target?.matches?.('script[type="module"][src]'))startupError()};
window.addEventListener('error',onStartupError,true);window.addEventListener('unhandledrejection',startupError);
function update(){if(done)return;if(status.hidden){done=true;observer.disconnect();window.removeEventListener('error',onStartupError,true);window.removeEventListener('unhandledrejection',startupError);video?.pause();video?.removeAttribute('src');video?.load();layer.classList.add('exiting');setTimeout(()=>layer.remove(),250);return}const text=status.textContent.trim();label.textContent=text||'Preparing Lofoten…';retry.hidden=!/could not|failed|reload/i.test(text);}
const observer=new MutationObserver(update);observer.observe(status,{attributes:true,attributeFilter:['hidden'],childList:true,characterData:true,subtree:true});retry.onclick=()=>location.reload();update();
const reduce=matchMedia('(prefers-reduced-motion: reduce)'),save=!!navigator.connection?.saveData;
function motion(){if(!video||done)return;if(reduce.matches||save){video.pause();video.removeAttribute('src');video.load();return;}if(!video.getAttribute('src')){video.src='loading-loop.webm';video.play().catch(()=>{video.removeAttribute('src');video.load()})}}
if(!save&&!reduce.matches)setTimeout(motion,0);reduce.addEventListener?.('change',motion);
video?.addEventListener('error',()=>{video.removeAttribute('src');video.load()},{once:true});
})();
