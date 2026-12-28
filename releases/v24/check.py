"""Test the actual packaged game with temporary named exports on a loopback server."""
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
from functools import partial
root=Path(__file__).resolve().parents[2]
class Test(SimpleHTTPRequestHandler):
    def do_GET(self):
        if self.path!='/runtime-v23/rig-qa.mjs':
            return super().do_GET()
        js=(root/'runtime-v23/visual.js').read_bytes()
        js+=b'\nexport {Jr as build, zi as createWalker, Ui as plan, P5 as makeApron, z7 as marks, h1 as Registry,J1 as cast,Fi as story,H5 as makeCast,B5 as makeIntro,an as Camera,Ue as airport,Z as Vector};'
        self.send_response(200)
        self.send_header('Content-Type','text/javascript')
        self.send_header('Content-Length',str(len(js)))
        self.end_headers()
        self.wfile.write(js)
if __name__=='__main__':
    with ThreadingHTTPServer(('127.0.0.1',0),partial(Test,directory=str(root))) as server:
        print(f'http://127.0.0.1:{server.server_port}/releases/v24/test.html',flush=True)
        server.serve_forever()
