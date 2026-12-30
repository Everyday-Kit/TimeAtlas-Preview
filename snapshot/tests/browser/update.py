"""Exercise a real worker update with two internally consistent release fixtures."""
import hashlib,json,re,sys,time,threading,mimetypes
from pathlib import Path
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from playwright.sync_api import sync_playwright,expect

root=Path(sys.argv[1])/'dist'
original={p.relative_to(root).as_posix():p.read_bytes() for p in root.rglob('*') if p.is_file()}
worker=original['sw.js']
version=re.search(rb'^const VERSION="([^"]+)";',worker).group(1)
# Same-width alternate release identifiers keep the package-byte metadata accurate.
other=(b'9' if version[:1]!=b'9' else b'8')+version[1:]
new={k:v.replace(version,other) if k.endswith(('.html','.js','.css','.webmanifest')) else v for k,v in original.items()}
inventory=json.loads(worker.splitlines()[1][len(b'const manifest='):-1])
new_inventory={k.replace(version.decode(),other.decode()):hashlib.sha256(new[k.split('?')[0][2:]]).hexdigest() for k in inventory}
lines=new['sw.js'].splitlines(keepends=True)
lines[1]=b'const manifest='+json.dumps(new_inventory,separators=(',',':')).encode()+b';\n'
new['sw.js']=b''.join(lines)
published=original
slow=False
class Handler(BaseHTTPRequestHandler):
 def log_message(self,*args):pass
 def do_GET(self):
  path=self.path.split('?')[0].removeprefix('/TimeAtlas/').lstrip('/') or 'index.html'
  data=published.get(path)
  if data is None:return self.send_error(404)
  if slow:time.sleep(.3 if path=='sw.js' else .12)
  self.send_response(200)
  self.send_header('Content-Type',mimetypes.guess_type(path)[0] or 'application/octet-stream')
  self.send_header('Cache-Control','no-store')
  self.send_header('Content-Length',str(len(data)))
  self.end_headers()
  try:self.wfile.write(data)
  except OSError:pass
server=ThreadingHTTPServer(('127.0.0.1',0),Handler)
threading.Thread(target=server.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{server.server_port}/TimeAtlas/'
with sync_playwright() as pw:
 for mobile in [False,True]:
  published=original;slow=False
  b=pw.webkit.launch() if mobile else pw.chromium.launch()
  context=b.new_context(timezone_id='Asia/Shanghai')
  p=context.new_page()
  p.goto(url)
  expect(p.locator('#atlas-offline-status')).to_have_attribute('data-state','ready',timeout=30000)
  assert p.evaluate('!!navigator.serviceWorker.controller')
  footer=p.locator('#atlas-footer-version')
  status=p.locator('#atlas-footer-update-status')
  expect(footer).to_have_text(version.decode())
  footer.click()
  expect(status).to_have_text('Up to date',timeout=15000)
  published=new;slow=True
  footer.click()
  expect(status).to_have_text('Downloading…',timeout=15000)
  expect(footer).to_have_text(other.decode(),timeout=30000)
  expect(p.locator('#atlas-offline-status')).to_have_attribute('data-state','ready',timeout=30000)
  assert p.evaluate('!!navigator.serviceWorker.controller')
  assert p.url==url
  print('actual update and automatic reload passed',b.version)
  b.close()
