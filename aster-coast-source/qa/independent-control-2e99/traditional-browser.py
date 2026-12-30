import json, pathlib, threading, http.server, sys, os
from functools import partial
from playwright.sync_api import sync_playwright
root=pathlib.Path('work/control-integrated/aster-coast-source').resolve();out=pathlib.Path('work/control-independent-qa/traditional').resolve();out.mkdir(parents=True,exist_ok=True)
class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*args): pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(root/'dist')))
threading.Thread(target=server.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{server.server_port}/'
binary=pathlib.Path('work/chromium-geo/root/usr/lib/chromium/chromium-headless-shell').resolve()
args=['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage','--enable-precise-memory-info']
def s(p):
 v=p.evaluate('engineRebuildStatus()');a=v['state']
 return dict(tick=v['clock']['tick'],phase=a.get('phase'),power=a.get('throttle'),model=a.get('fdmModel','standard'),pitch=a.get('controlPitch'),roll=a.get('controlRoll'),rudder=a.get('controlRudder'),paused=v['paused'],failed=v['failed'],position=[a.get('x'),a.get('y'),a.get('z')])
def screen(p,name):p.screenshot(path=str(out/(name+'.png')),animations='disabled',timeout=90000);print('SCREEN',name,flush=True)
width=sys.argv[1] if len(sys.argv)>1 else 'desktop';mobile=width=='mobile';model='standard' if mobile else 'jsbsim';viewport={'width':568,'height':320} if mobile else {'width':1280,'height':720}
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=str(binary),headless=True,args=args,env={**os.environ,'LD_LIBRARY_PATH':str(binary.parent)})
 try:
  ctx=browser.new_context(viewport=viewport,device_scale_factor=1,has_touch=mobile,is_mobile=mobile,reduced_motion='reduce')
  if not mobile:ctx.add_init_script("""window.qaPad={id:'QA standard pad',index:0,connected:true,mapping:'standard',axes:[0,0,0,0],buttons:Array.from({length:16},()=>({value:0,pressed:false}))};Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[window.qaPad]});""")
  p=ctx.new_page();errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
  q=f'?play=free&departure=airport&aircraft=prop&mode=full&fdm={model}&quality=low&flightInput=traditional&controlSettings=1&weather=clear&light=day'
  p.goto(base+q,wait_until='domcontentloaded',timeout=120000)
  p.wait_for_function("typeof engineRebuildStatus==='function' && !document.querySelector('#start').disabled",timeout=240000);print('READY',width,s(p),flush=True)
  p.locator('.stick-settings > summary').click();screen(p,width+'-setup');p.locator('.stick-settings > summary').click()
  p.locator('#start').click(timeout=120000);p.wait_for_function("engineRebuildStatus().running && !engineRebuildStatus().failed",timeout=240000);print('RUNNING',width,s(p),flush=True)
  p.locator('#pause').click();p.wait_for_function("engineRebuildStatus().paused")
  if not mobile:p.locator('label.control-visibility').click()
  p.wait_for_timeout(100);screen(p,width+'-standard');before=s(p)
  hud=p.evaluate("""()=>{let a=document.querySelector('.instruments').getBoundingClientRect(),b=document.querySelector('.flight-chart').getBoundingClientRect();return {primary:a.toJSON(),chart:b.toJSON(),overlap:a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top}} """)
  assert not hud['overlap'],hud
  p.locator('.flight-secondary summary').click();p.locator('#open-control-settings').click();p.wait_for_function("document.body.dataset.controlSettingsOpen==='true'")
  screen(p,width+'-settings')
  sizes=p.locator('.stick-settings').evaluate('(e)=>({width:e.clientWidth,height:e.clientHeight,scrollHeight:e.scrollHeight,rect:e.getBoundingClientRect().toJSON()})')
  assert sizes['rect']['left']>=0 and sizes['rect']['top']>=-1 and sizes['rect']['right']<=viewport['width']+1 and sizes['rect']['bottom']<=viewport['height']+1,sizes
  if not mobile:
   p.locator('.control-reference summary').click()
   p.wait_for_function("document.querySelector('#axis-device').options.length===2");p.locator('#axis-device').select_option('0|QA standard pad');p.locator('#axis-mode').select_option('independent');p.locator('#axis-rudder-pad').select_option('right-stick')
   p.evaluate("qaPad.axes=[.09,-.08,.12,0]")
   p.wait_for_function("document.querySelector('#axis-monitor').textContent.includes('RAW -8 / 9 / 12')")
   screen(p,width+'-advanced')
   p.locator('#axis-calibrate').click();p.wait_for_function("document.querySelector('#axis-monitor').textContent.includes('OUTPUT 0 / 0 / 0')")
   p.evaluate("qaPad.axes=[.09,-.08,.55,0]");p.wait_for_function("document.querySelector('#axis-monitor').textContent.includes('RAW -8 / 9 / 55')")
   monitor=p.locator('#axis-monitor').text_content();assert 'OUTPUT 0 / 0 / 0' not in monitor,monitor
   p.evaluate("qaPad.axes=[0,0,0,0]");p.locator('#axis-reset').click();p.locator('#axis-mode').select_option('linked');p.locator('#axis-rudder-pad').select_option('bumpers');p.locator('.control-reference summary').click()
  else:
   p.locator('.control-reference summary').tap();screen(p,width+'-advanced');p.locator('#axis-grid').scroll_into_view_if_needed();screen(p,width+'-axis-values');p.locator('.control-reference summary').tap()
  p.locator('#control-background').select_option('quiet')
  if mobile:p.locator('#close-control-settings').tap()
  else:p.locator('#close-control-settings').click()
  assert p.evaluate("!document.body.dataset.controlSettingsOpen")
  screen(p,width+'-quiet');after=s(p)
  assert before['position']==after['position'] and before['tick']==after['tick'],(before,after)
  p.locator('.flight-secondary summary').click();p.locator('#open-control-settings').click();p.locator('#control-background').select_option('strong')
  if mobile:p.touchscreen.tap(2,2)
  else:p.mouse.click(2,2)
  assert p.evaluate("!document.body.dataset.controlSettingsOpen")
  screen(p,width+'-strong')
  p.locator('.flight-secondary summary').click();p.locator('#open-control-settings').click()
  p.keyboard.press('Shift+Tab');assert p.evaluate("document.activeElement.id==='close-control-settings'")
  p.keyboard.press('Tab');assert p.evaluate("document.activeElement.id==='keyboard-steering'")
  p.keyboard.press('Escape');assert p.evaluate("!document.body.dataset.controlSettingsOpen && document.activeElement.matches('.flight-secondary summary')")
  assert s(p)['tick']==before['tick']
  p.locator('#pause').click();p.wait_for_function("!engineRebuildStatus().paused")
  p.keyboard.down('s')
  try:
   t=s(p)['tick'];p.wait_for_function(f"engineRebuildStatus().clock.tick>={t+8}",timeout=90000);held=s(p);print('HELD',width,held,flush=True)
  finally:p.keyboard.up('s')
  t=s(p)['tick'];p.wait_for_function(f"engineRebuildStatus().clock.tick>={t+18}&&Math.abs(engineRebuildStatus().state.controlPitch)<.0005",timeout=90000);released=s(p);print('RELEASED',width,released,flush=True)
  p.keyboard.down('x')
  try:
   t=s(p)['tick'];p.wait_for_function(f"engineRebuildStatus().clock.tick>={t+15}",timeout=90000);powered=s(p);print('POWERED',width,powered,flush=True)
  finally:p.keyboard.up('x')
  touch=None
  if mobile:
   cdp=ctx.new_cdp_session(p);joystick=p.locator('[data-joystick]').bounding_box();lever=p.locator('[data-throttle]').bounding_box()
   sp={'x':joystick['x']+joystick['width']*.70,'y':joystick['y']+joystick['height']*.70,'id':12}
   tp={'x':lever['x']+lever['width']*.5,'y':lever['y']+lever['height']*.20,'id':13}
   cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[sp]});cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[sp,tp]})
   t=s(p)['tick'];p.wait_for_function(f"engineRebuildStatus().clock.tick>={t+10}",timeout=90000);touch=s(p);print('TOUCH',touch,flush=True)
   cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]});assert touch['pitch']>0 and abs(touch['roll'])>0 and touch['power']>powered['power'],touch
  p.evaluate("document.querySelector('#pause').click()");p.wait_for_function("engineRebuildStatus().paused")
  report={'width':width,'engine':model,'initial':before,'samePausedPose':before['position']==after['position'],'settingsRect':sizes,'hudBounds':hud,'held':held,'released':released,'powered':powered,'touch':touch,'errors':errors}
  (out/(width+'-report.json')).write_text(json.dumps(report,indent=2));print('RESULT',json.dumps(report),flush=True)
  assert held['pitch'] is not None and held['pitch']>0,(width,held)
  assert released['pitch'] is not None and abs(released['pitch'])<.001,(width,released)
  assert powered['power']>released['power'] and not powered['failed'] and not errors
  screen(p,width+'-live-keyboard')
 finally:browser.close();server.shutdown()
