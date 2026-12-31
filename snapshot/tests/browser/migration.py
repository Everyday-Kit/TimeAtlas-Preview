"""Check a schema-2 round trip using two different origins. Optional v88 root as second argument."""
import bench as h
import sys,json
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from threading import Thread
from playwright.sync_api import sync_playwright
class Original(SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
 def __init__(self,*a,**kw):super().__init__(*a,directory=sys.argv[2] if len(sys.argv)>2 else h.root,**kw)
server=ThreadingHTTPServer(('127.0.0.1',0),Original)
Thread(target=server.serve_forever,daemon=True).start()
source=f'http://127.0.0.1:{server.server_port}/'+('tools/time-atlas/' if len(sys.argv)>2 else '')
with sync_playwright() as pw:
 b=h.launch(pw,False)
 ctx=h.context(b,False,6)
 p=h.page(ctx)
 def click(id):p.eval_on_selector('#'+id,'e=>e.click()')
 def export():
  with p.expect_download() as result:click('backup-export')
  return json.loads(result.value.path().read_text())
 def upload(data):
  p.set_input_files('#backup-file',dict(name='portable.json',mimeType='application/json',buffer=json.dumps(data).encode()))
 h.load(p,source)
 if p.locator('#profiles-open').count():click('profiles-open')
 else:p.locator('.atlas-city-details-trigger').first.click()
 p.fill('#profile-note','private note')
 p.fill('#profile-contacts','private contact')
 click('profile-save')
 click('settings');click('show-phase')
 data=export()
 assert data['schemaVersion'] in (2,3) and data['groups'][0]['config']['profiles']['shanghai']['note']=='private note'
 h.load(p,h.url)
 click('settings')
 initial=export()
 assert initial!=data
 upload(dict(data,schemaVersion=99))
 h.poll(p,'document.getElementById("backup-status").textContent.includes("Invalid")')
 assert export()==initial
 upload(data)
 p.wait_for_selector('#backup-dialog[open]')
 click('backup-confirm')
 if data["schemaVersion"]==2:data.update(schemaVersion=3,calendars={})
 assert export()==data
 click('settings-close');click('share');p.locator('#share-kind input[value=group]').check()
 link=p.input_value('#share-url')
 assert 'private' not in link and '?s=1.' in link
 print('schema 3 export, invalid import, confirmation, exact round trip and privacy passed')
 b.close()
