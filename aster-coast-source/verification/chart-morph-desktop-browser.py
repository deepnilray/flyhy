import json, threading, functools, os, traceback
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parent.parent
path=root/'chart-review-proof';path.mkdir(exist_ok=True)
class H(SimpleHTTPRequestHandler):
 def log_message(self,*a): pass
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=str(root/'dist')));threading.Thread(target=server.serve_forever,daemon=True).start()
report={'checks':[],'errors':[]}
url=f'http://127.0.0.1:{server.server_port}/?quality=low'
try:
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=os.environ['CHROMIUM_BINARY'],args=['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage','--num-raster-threads=1'])
  ctx=browser.new_context(viewport={'width':1280,'height':720},reduced_motion='reduce',device_scale_factor=1)
  p=ctx.new_page();p.on('pageerror',lambda e:report['errors'].append(str(e)))
  wait=lambda fn,ms=180000:p.wait_for_function(fn,timeout=ms,polling=100)
  status=lambda:p.evaluate('engineRebuildStatus()')
  p.goto(url,wait_until='domcontentloaded',timeout=90000);wait('()=>typeof engineRebuildStatus===\'function\'');s=status();assert s['presentationSuspended'];assert not s['running'];print('BOOT',s['clock']['tick'],flush=True)
  p.locator('#start').click(timeout=60000);wait('()=>engineRebuildStatus().openingFilm.active')
  if p.locator('.aster-film:not([hidden]) .aster-film-start').is_visible(): p.locator('.aster-film-start').click()
  wait('()=>engineRebuildStatus().openingFilm.time>0.1',60000);a=status();p.wait_for_timeout(400);b=status();assert a['clock']['tick']==b['clock']['tick'] and a['presentationFrames']==b['presentationFrames'];assert b['openingFilm']['time']>a['openingFilm']['time'] and not b['openingFilm']['muted'];report['checks'].append('actual approved film unmuted, frozen simulation');print('FILM PASS',b['openingFilm']['duration'],flush=True)
  p.locator('.aster-film:not([hidden]) .aster-film-skip').click();wait('()=>engineRebuildStatus().storyScene.phase===\'opening\'');assert status()['storyScene']['choice']=='d1-father';p.locator('.offline-story:not([hidden]) .offline-choice:first-child').click()
  for i in range(15):
   if status()['storyScene']['phase']=='idle': break
   p.locator('.offline-story:not([hidden]) .offline-next').click(timeout=60000)
  wait('()=>engineRebuildStatus().running&&engineRebuildStatus().clock.tick>0');s=status();assert s['mission']['id']=='letters-1';assert s['state']['fdmModel']=='ac07-jsbsim';p.locator('#pause').click();wait('()=>engineRebuildStatus().paused');report['checks'].append('approved Day1 choice and native flight')
  p.locator('.flight-chart button[aria-label="Open flight chart"]').click();p.wait_for_timeout(250)
  scale=p.locator('.flight-chart .chart-body:not(.afis-panel) button').first
  cap=p.locator('.flight-chart .chart-scale:not(.chart-navigation)');nav=p.locator('.flight-chart .chart-navigation')
  modes=[cap.inner_text()]
  for i in range(3):
   scale.click();p.wait_for_timeout(100);modes.append(cap.inner_text())
  assert modes[0].startswith('LOCAL') and modes[1].startswith('ROUTE') and modes[2].startswith('REGION') and modes[3].startswith('FINAL'), modes
  assert 'ENLK' in nav.inner_text(),nav.inner_text();report['checks'].append({'actual chart modes':modes,'navigation':nav.inner_text()});print('CHART PASS',modes,nav.inner_text(),flush=True)
  p.screenshot(path=str(path/'desktop-final.png'),timeout=90000)
  assert not report['errors'],report['errors'];report['pass']=True;browser.close()
except Exception:
 report['errors'].append(traceback.format_exc());print(traceback.format_exc(),flush=True);raise
finally:
 server.shutdown();(path/'desktop-report.json').write_text(json.dumps(report,indent=2))
