import json, pathlib, threading, http.server, sys, os
from functools import partial
from playwright.sync_api import sync_playwright
root=pathlib.Path('work/control-preview/aster-coast-source/dist').resolve()
out=pathlib.Path('work/control-preview-independent-qa').resolve();out.mkdir(parents=True,exist_ok=True)
binary=pathlib.Path('work/chromium-geo/root/usr/lib/chromium/chromium-headless-shell').resolve()
class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*args): pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(root)))
threading.Thread(target=server.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{server.server_port}/'
args=['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']
sentinels={k:'QA production sentinel '+k for k in ['flyhy-island-link-campaign-v2-scale100','flyhy-island-link-campaign-v2-scale060','lofoten-pilot-journal-v2-scale100','lofoten-pilot-journal-v2-scale060','aster-coast-last-light-dialogue-v1','aster-coast-stick-v1','aster-coast-cockpit-view','aster-coast-chart-heading-up','aster-coast-traditional-trial-v1','aster-coast-autopilot-test']}
init="""(() => {
 if(!/^https?:$/.test(location.protocol))return; const seeds=__SENTINELS__, proto=Storage.prototype, get=proto.getItem, set=proto.setItem, remove=proto.removeItem, clear=proto.clear;
 if(!get.call(localStorage,'__qa_seeded')){for(const [k,v] of Object.entries(seeds))set.call(localStorage,k,v);set.call(localStorage,'__qa_seeded','true')}
 window.__ops=[];window.__locks=[];
 for(const [name,method] of [['getItem',get],['setItem',set],['removeItem',remove],['clear',clear]]){proto[name]=function(...a){window.__ops.push([name,this===localStorage?'local':'session',a[0]??null]);return method.apply(this,a)}}
 if(navigator.locks){let org=navigator.locks.request.bind(navigator.locks);navigator.locks.request=(...a)=>{window.__locks.push(a[0]);return org(...a)}}
 addEventListener('pagehide',()=>console.log('QA_PAGEHIDE '+JSON.stringify({ops:window.__ops,locks:window.__locks})))
 })()""".replace('__SENTINELS__',json.dumps(sentinels))
def s(p):
 v=p.evaluate('engineRebuildStatus()');a=v['state']
 return dict(tick=v['clock']['tick'],mode=v['playMode'],running=v['running'],paused=v['paused'],film=v['openingFilm']['active'],model=a.get('fdmModel','standard'),pitch=a.get('controlPitch'),roll=a.get('controlRoll'),power=a.get('throttle'),runtime=v['flightRuntime'],campaignStatus=v['campaign']['status'],completed=len(v['campaign']['completed']),history=v['storyHistory'],lock=v['storyLock'])
def wait(p,expr):p.wait_for_function(expr,timeout=120000)
def shot(p,name):p.screenshot(path=str(out/(name+'.png')),animations='disabled',timeout=90000)
def check_storage(p):
 got=p.evaluate('()=>({ops:window.__ops.slice(),locks:window.__locks.slice(),store:Object.fromEntries(Object.entries(localStorage))})')
 assert all(got['store'][k]==v for k,v in sentinels.items()),got
 assert not got['locks'],got
 assert all(op[1]=='local' and op[2] and op[2].startswith('aster-coast-controls-test:') for op in got['ops']),got
 return got
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=str(binary),headless=True,args=args,env={**os.environ,'LD_LIBRARY_PATH':str(binary.parent)})
 try:
  report=json.loads((out/'report.json').read_text());pagehide=[];errors=[]
  for mobile,url in [(True,base+'?play=story&flightInput=instant&controlSettings=0&fdm=standard&quality=low')]:
   name='mobile-forced-story' if mobile else 'desktop-default';viewport={'width':568,'height':320} if mobile else {'width':1280,'height':720}
   ctx=browser.new_context(viewport=viewport,has_touch=mobile,is_mobile=mobile,device_scale_factor=1,reduced_motion='reduce');ctx.add_init_script(init)
   p=ctx.new_page();p.on('pageerror',lambda e:errors.append(str(e)));p.on('console',lambda m:pagehide.append(m.text) if m.text.startswith('QA_PAGEHIDE ') else None)
   p.goto(url,wait_until='domcontentloaded',timeout=120000);wait(p,"typeof engineRebuildStatus==='function'&&!document.querySelector('#start').disabled")
   initial=s(p);assert initial['mode']=='free' and initial['completed']==0 and not initial['film'] and not initial['lock'],initial
   assert 'Controls Test' in p.title() and 'CONTROLS TEST' in p.locator('.eyebrow').text_content()
   assert p.locator('#story-mode').is_hidden() and p.locator('#story-mode').is_disabled()
   p.evaluate("document.querySelector('#story-mode').click()");assert s(p)['mode']=='free'
   assert p.locator('#aircraft').input_value()=='prop' and p.locator('#departure').input_value()=='airport' and p.locator('#flight-mode').input_value()=='full'
   assert p.locator('#fdm-engine').input_value()==('standard' if mobile else 'jsbsim')
   p.locator('.stick-settings>summary').click();assert p.locator('#keyboard-steering').input_value()=='traditional';p.locator('#stick-response').select_option('quick');p.locator('.stick-settings>summary').click()
   shot(p,name+'-menu');print('READY',name,initial,flush=True)
   p.locator('#start').click();wait(p,"engineRebuildStatus().running&&!engineRebuildStatus().failed");p.locator('#pause').click();wait(p,"engineRebuildStatus().paused")
   before=s(p);assert before['mode']=='free' and not before['film'] and before['model']==('standard' if mobile else 'ac07-jsbsim'),before
   p.locator('.flight-secondary summary').click();p.locator('#open-control-settings').click();wait(p,"document.body.dataset.controlSettingsOpen==='true'")
   assert p.locator('#keyboard-steering').input_value()=='traditional';p.locator('#control-background').select_option('quiet');p.locator('#keyboard-steering').select_option('instant');assert p.locator('#keyboard-steering').input_value()=='instant';p.locator('#keyboard-steering').select_option('traditional')
   p.locator('#close-control-settings').click();assert s(p)['tick']==before['tick'];p.locator('#look-view').click()
   p.locator('.flight-chart button[aria-label="Open flight chart"]').click();p.locator('.flight-chart button[aria-label="Switch map to heading-up"]').click()
   p.locator('.flight-chart button[aria-expanded=true]').click()
   shot(p,name+'-flight');p.locator('#pause').click();wait(p,"!engineRebuildStatus().paused")
   p.keyboard.down('s');t=s(p)['tick'];wait(p,f"engineRebuildStatus().clock.tick>={t+8}");held=s(p);p.keyboard.up('s');t=s(p)['tick'];wait(p,f"engineRebuildStatus().clock.tick>={t+18}&&Math.abs(engineRebuildStatus().state.controlPitch)<.001");released=s(p)
   assert held['pitch']>0 and abs(released['pitch'])<.001,(held,released)
   p.locator('#pause').click();wait(p,"engineRebuildStatus().paused")
   p.locator('#story-return').click();wait(p,"!engineRebuildStatus().running")
   returned=s(p);assert returned['mode']=='free' and returned['completed']==0 and not returned['lock'] and returned['runtime']['nativeLive']==0,returned
   store=check_storage(p);report[name]={'initial':initial,'before':before,'held':held,'released':released,'returned':returned,'storage':store,'errors':list(errors)}
   (out/'report.json').write_text(json.dumps(report,indent=2));print('PASS',name,json.dumps(report[name]),flush=True);assert not errors
   p.goto('about:blank');ctx.close()
  (out/'pagehide.json').write_text(json.dumps(pagehide,indent=2));print('PAGEHIDE',pagehide,flush=True)
  assert len(pagehide)>=1
  for msg in pagehide:
   x=json.loads(msg.split(' ',1)[1]);assert not x['locks'] and all(op[1]=='local' and op[2] and op[2].startswith('aster-coast-controls-test:') for op in x['ops']),x
 finally:browser.close();server.shutdown()
