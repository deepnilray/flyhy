import json,os,threading,re,traceback
from pathlib import Path
from playwright.sync_api import sync_playwright
from http.server import ThreadingHTTPServer,BaseHTTPRequestHandler
p=Path(__file__).resolve().parent.parent;out=p/'android-controls-proof';out.mkdir(exist_ok=True);css=(p/'src/style.css').read_text();html=(p/'index.html').read_text();html=re.sub(r'<script[^>]*>.*?</script>','',html,flags=re.S);html=html.replace('<link rel="stylesheet" href="./loading-v38.css">','');html=html.replace('</head>',f'<style>{css}</style></head>').replace('</body>',"<script type=module>import {createInput} from '/input.js';document.body.dataset.running='true';document.body.dataset.manualConfig='true';document.getElementById('loading').hidden=true;document.querySelector('.launch').hidden=true;window.input=createInput();window.events=[];for(const t of ['pointerdown','pointermove','pointerup','pointercancel','lostpointercapture'])window.addEventListener(t,e=>events.push({type:t,id:e.pointerId,target:e.target?.closest?.('[data-control],[data-throttle],[data-rudder],[data-joystick]')?.outerHTML?.slice(0,100)}),true);</script></body>")
class H(BaseHTTPRequestHandler):
 def log_message(self,*a):pass
 def do_GET(self):
  content=(p/'src/core/input.js').read_bytes() if self.path=='/input.js' else html.encode();self.send_response(200);self.send_header('Content-Type','application/javascript' if self.path=='/input.js' else 'text/html');self.send_header('Content-Length',str(len(content)));self.end_headers();self.wfile.write(content)
server=ThreadingHTTPServer(('127.0.0.1',0),H);threading.Thread(target=server.serve_forever,daemon=True).start();results=[]
def pt(page,sel,x=.5,y=.5,id=1):b=page.locator(sel).bounding_box();return {'x':b['x']+x*b['width'],'y':b['y']+y*b['height'],'id':id}
try:
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=os.environ['CHROMIUM_BINARY'],args=['--no-sandbox','--disable-dev-shm-usage']);ctx=browser.new_context(viewport={'width':568,'height':320},has_touch=True,is_mobile=True,device_scale_factor=1);page=ctx.new_page();page.goto(f'http://127.0.0.1:{server.server_port}/');page.wait_for_function('!!window.input');read=lambda:page.evaluate('input.read()');reset=lambda:page.evaluate('input.releaseAll()');cdp=ctx.new_cdp_session(page)
  for sel in ['[data-throttle]','[data-rudder]']:
   page.locator(sel).focus()
   for k,field,expected in [('s','pitch',1),('a','roll',-1),('q','rudder',-1),('Space','brake',True),('BracketRight','trim',1)]:page.keyboard.down(k);assert read()[field]==expected,(sel,k,read());page.keyboard.up(k);assert read()[field]==(False if field=='brake' else 0)
   page.keyboard.press('f');assert read()['flapsToggle'];assert not read()['flapsToggle'];page.keyboard.press('BracketLeft');assert read()['trim']==-1 and read()['trim']==0
  page.locator('[data-throttle]').focus();page.keyboard.press('End');assert read()['throttleSet']==1;page.keyboard.press('Home');assert read()['throttleSet']==0;page.locator('[data-rudder]').focus();page.keyboard.down('ArrowRight');assert read()['rudder']==1;page.keyboard.up('ArrowRight');assert read()['rudder']==0;results.append('slider focus general flight keys, local arrow/Home/End exclusive, short trim included once')
  for w,h in [(568,320),(667,375),(844,390),(924,366),(360,800),(320,640)]:
   page.set_viewport_size({'width':w,'height':h});reset();joy=pt(page,'[data-joystick]',.69,.75,11);lever=pt(page,'[data-throttle]',.5,.34,12);cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[joy]});cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[joy,lever]});cmd=read();assert cmd['pitch']>.4 and cmd['roll']>.3 and .60<cmd['throttleSet']<.7,(w,h,cmd,page.evaluate('events'))
   j2=pt(page,'[data-joystick]',.31,.73,11);l2=pt(page,'[data-throttle]',.5,.64,12);cdp.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[j2,l2]});cmd2=read();assert cmd2['pitch']>.4 and cmd2['roll']<-.3 and .32<cmd2['throttleSet']<.4,(w,h,cmd2);cdp.send('Input.dispatchTouchEvent',{'type':'touchCancel','touchPoints':[]});cmd3=read();assert cmd3['pitch']==cmd3['roll']==0 and 'throttleSet' not in cmd3
   joy=pt(page,'[data-joystick]',.5,.75,21);yaw=pt(page,'[data-rudder]',.86,.5,22);brk=pt(page,'[data-control=brake]',.5,.5,23);cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[joy]});cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[joy,yaw]});cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[joy,yaw,brk]});cmd4=read();assert cmd4['pitch']>.5 and cmd4['rudder']>.8 and cmd4['brake'] is True,(w,h,cmd4,page.evaluate('events'));cdp.send('Input.dispatchTouchEvent',{'type':'touchCancel','touchPoints':[]});cmd5=read();assert cmd5['pitch']==cmd5['roll']==cmd5['rudder']==0 and cmd5['brake'] is False
   page.locator('[data-control=trimUp]').tap();assert read()['trim']==1 and read()['trim']==0
   results.append({'screen':[w,h],'two':cmd,'drag':cmd2,'cancel':cmd3,'three':cmd4,'cancelAll':cmd5,'eventCount':page.evaluate('events.length')});print('PASS',w,h,json.dumps(results[-1]),flush=True)
  browser.close()
except Exception as e:print(traceback.format_exc(),flush=True);raise
finally:server.shutdown();(out/'raw-native-pointer-qa.json').write_text(json.dumps(results,indent=2))
