"""IEUM INVEST offline preview (local-only; no real data collection)."""
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
import webbrowser,sys
ROOT=Path(__file__).resolve().parent/'preview'
POLICY="default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; form-action 'none'; object-src 'none'; base-uri 'none'; frame-src 'none'; worker-src 'none'"
class Handler(SimpleHTTPRequestHandler):
 def end_headers(self):
  self.send_header('Content-Security-Policy',POLICY)
  self.send_header('X-Content-Type-Options','nosniff')
  self.send_header('Cache-Control','no-store')
  self.send_header('Referrer-Policy','no-referrer')
  super().end_headers()
 def list_directory(self,path): self.send_error(403);return None
 def do_POST(self): self.send_error(405)
 def do_PUT(self): self.send_error(405)
 def do_DELETE(self): self.send_error(405)
 def do_PATCH(self): self.send_error(405)
if __name__=='__main__':
 with ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(ROOT))) as server:
  url='http://127.0.0.1:'+str(server.server_port)+'/index.html'
  print('IEUM INVEST offline preview:',url,flush=True)
  if '--no-open' not in sys.argv:webbrowser.open(url)
  try:server.serve_forever()
  except KeyboardInterrupt:pass
