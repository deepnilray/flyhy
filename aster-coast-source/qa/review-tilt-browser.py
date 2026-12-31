import json,threading,functools,os
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1];out=root/'tilt-browser-proof';out.mkdir(exist_ok=True)
class H(SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=str(root)));threading.Thread(target=server.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{server.server_port}/tests/tilt-browser-fixture.html'
report={}
try:
 with sync_playwright() as pw:
  b=pw.chromium.launch(executable_path=os.environ['CHROMIUM_BINARY'],args=['--no-sandbox','--disable-gpu','--disable-dev-shm-usage'])
  ctx=b.new_context(viewport={'width':390,'height':844},is_mobile=True,has_touch=True)
  p=ctx.new_page();errors=[];p.on('pageerror',lambda e:errors.append(str(e)));p.goto(url);p.wait_for_function('()=>window.testInput')
  cdp=ctx.new_cdp_session(p)
  origin=url.split('/tests/')[0];info=cdp.send('Target.getTargetInfo')['targetInfo'];cdp.send('Browser.grantPermissions',{'permissions':['sensors'],'origin':origin,'browserContextId':info['browserContextId']})
  emit=lambda b,g:cdp.send('DeviceOrientation.setDeviceOrientationOverride',{'alpha':0,'beta':b,'gamma':g})
  read=lambda:p.evaluate('()=>testInput.read()')
  for i in range(10):emit(60+(i%2)*.5,0);p.wait_for_timeout(30)
  assert read()['roll']==0 and read()['pitch']==0
  p.locator('[data-tilt-toggle]').tap()
  for i in range(10):emit(60+(i%2)*.5,0);p.wait_for_timeout(30)
  # CDP produces real browser event dispatch. Require trusted sensor events.
  assert p.evaluate('()=>samples.some(a=>a[2]===true)'),p.evaluate('()=>samples')
  assert p.locator('[data-tilt-status]').inner_text()=='Tilt active',(p.locator('[data-tilt-status]').inner_text(),p.evaluate('()=>samples'))
  for i in range(12):emit(72+(i%2)*.5,45);p.wait_for_timeout(30)
  motion=read();assert motion['roll']>.15 and motion['pitch']>.2,motion
  assert motion['throttle']==0 and motion['rudder']==0
  p.keyboard.down('KeyA');p.keyboard.down('KeyD');opposed=read();assert opposed['roll']==0 and opposed['pitch']==0,opposed
  p.keyboard.up('KeyD');manual=read();assert manual['roll']==-1 and manual['pitch']==0,manual
  p.keyboard.up('KeyA');assert read()['roll']==0
  for i in range(10):emit(60+(i%2)*.5,0);p.wait_for_timeout(30)
  for i in range(12):emit(72+(i%2)*.5,45);p.wait_for_timeout(30)
  assert read()['roll']>.15
  # Synthetic motion sequence isolates the actual stale heartbeat condition:
  # orientation was trusted CDP sensor data; the gyro fault is simulated.
  p.evaluate("()=>{const fire=(a)=>window.dispatchEvent(new DeviceMotionEvent('devicemotion',{rotationRate:{alpha:a,beta:0,gamma:0}}));fire(15);window.qaGyro=setInterval(()=>fire(0),100)}")
  p.wait_for_timeout(700);assert read()['roll']==0 and read()['pitch']==0
  p.evaluate("clearInterval(window.qaGyro)");report['staleAfterMotionBlocked']=True;report['opposedManualNeutral']=opposed
  p.evaluate("window.dispatchEvent(new Event('blur'))");assert read()['roll']==0
  p.evaluate("window.dispatchEvent(new Event('focus'))")
  for i in range(10):emit(72+(i%2)*.5,45);p.wait_for_timeout(30)
  assert read()['roll']==0
  p.locator('[data-tilt-toggle]').tap();assert read()['roll']==0
  assert p.locator('[data-tilt-toggle]').get_attribute('aria-pressed')=='false'
  assert not errors,errors
  report['trustedOrientationEvents']=p.evaluate('()=>samples.filter(a=>a[2]).length')
  report['motion']=motion;report['manualOverride']=manual;report['neutralOnFocusDisable']=True
  # Exercise Safari-style permission API in a real browser document (stub only;
  # this is not a physical iPhone Safari verification).
  p2=ctx.new_page();p2.add_init_script("window.permissionClicks=0;Object.defineProperty(DeviceOrientationEvent,'requestPermission',{configurable:true,value:function(){window.permissionClicks++;return Promise.resolve('denied')}})")
  p2.goto(url);p2.wait_for_function('()=>window.testInput');p2.locator('[data-tilt-toggle]').tap();p2.wait_for_function("()=>document.querySelector('[data-tilt-status]').textContent.includes('denied')")
  assert p2.evaluate('()=>permissionClicks')==1;assert p2.evaluate('()=>testInput.read().roll')==0
  report['safariPermissionAPIMockDenied']=True;report['errors']=errors;b.close()
finally:
 server.shutdown();(out/'actual-tilt-report.json').write_text(json.dumps(report,indent=2));print(json.dumps(report),flush=True)
