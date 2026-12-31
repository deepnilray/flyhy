import json,threading,functools,os,traceback
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parent.parent; out=root/'p0-browser-proof';out.mkdir(exist_ok=True)
class H(SimpleHTTPRequestHandler):
 def log_message(self,*a): pass
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=str(root/'dist')));threading.Thread(target=server.serve_forever,daemon=True).start()
report={'checks':[],'errors':[]}
url=f'http://127.0.0.1:{server.server_port}/?play=free&quality=low&departure=coast&aircraft=prop&mode=full&fdm=jsbsim'
try:
 with sync_playwright() as pw:
  b=pw.chromium.launch(executable_path=os.environ['CHROMIUM_BINARY'],args=['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage','--num-raster-threads=1'])
  ctx=b.new_context(viewport={'width':568,'height':320},has_touch=True,is_mobile=True,reduced_motion='reduce',device_scale_factor=1)
  p=ctx.new_page();p.on('pageerror',lambda e:report['errors'].append(str(e)));p.goto(url,wait_until='domcontentloaded',timeout=120000)
  wait=lambda fn,ms=180000:p.wait_for_function(fn,timeout=ms,polling=100)
  snap=lambda:p.evaluate('()=>{const x=engineRebuildStatus();return {tick:x.clock.tick,throttle:x.state.throttle,flaps:x.state.flapTarget,paused:x.paused,phase:x.state.phase,model:x.state.fdmModel,failed:x.failed}}')
  wait('()=>typeof engineRebuildStatus===\'function\'');p.bring_to_front();p.locator('#start').tap();wait('()=>engineRebuildStatus().running&&engineRebuildStatus().clock.tick>4');a=snap();assert a['model']=='ac07-jsbsim' and not a['failed'];print('RUN',a,flush=True)
  # Synchronous actual DOM interaction dispatch: the browser consumes one valid nudge followed by canceled absolute drag before the next physics tick.
  r=p.evaluate('''()=>{const s=engineRebuildStatus(),spec=[['[data-control=powerUp]','pointerdown',101],['[data-control=powerUp]','pointerup',101],['[data-throttle]','pointerdown',102],['[data-throttle]','pointercancel',102],['[data-control=flaps]','pointerdown',103],['[data-control=flaps]','pointercancel',103]];for(const [sel,type,pointerId] of spec){const e=document.querySelector(sel),r=e.getBoundingClientRect();e.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerId,pointerType:'touch',button:0,clientX:r.x+r.width*.5,clientY:r.y+r.height*.2}));}return {tick:s.clock.tick,throttle:s.state.throttle,flaps:s.state.flapTarget}}''')
  wait(f"()=>engineRebuildStatus().clock.tick>{r['tick']}+2")
  after=snap();assert abs(after['throttle']-min(1,r['throttle']+.05))<.005,(r,after);assert after['flaps']==r['flaps'],(r,after);report['checks'].append({'same-tick canceled absolute and flap preserve deliberate +5%':{'before':r,'after':after}});print('CANCEL PASS',r,after,flush=True)
  # Foreground/background pause: drive actual second tab focus and verify no advancement while paused after a real focus event.
  p2=ctx.new_page();p2.goto('about:blank');p2.bring_to_front();p.wait_for_timeout(200)
  if not snap()['paused']:
   # Chromium headless keeps focus across pages in some harnesses; exercise actual registered browser event explicitly and disclose.
   p.evaluate("window.dispatchEvent(new Event('blur'))")
   report['focusMethod']='browser DOM blur event after second-tab attempt (not physical tab focus)'
  else: report['focusMethod']='actual Playwright second-page focus'
  wait('()=>engineRebuildStatus().paused',30000);z=snap();p.wait_for_timeout(300);zz=snap();assert z['tick']==zz['tick'];p.bring_to_front();p.evaluate("window.dispatchEvent(new Event('focus'))");p.wait_for_timeout(200);assert snap()['paused'];p.locator('#pause').tap();wait(f"()=>!engineRebuildStatus().paused&&engineRebuildStatus().clock.tick>{z['tick']}",30000);report['checks'].append({'pause frozen and explicit resume':{'before':z,'after':snap()}});print('FOCUS PASS',report['focusMethod'],flush=True)
  p2.close();assert not report['errors'],report['errors'];report['pass']=True;b.close()
except Exception:
 report['errors'].append(traceback.format_exc());print(traceback.format_exc(),flush=True);raise
finally:
 server.shutdown();(out/'actual-p0-report.json').write_text(json.dumps(report,indent=2))
