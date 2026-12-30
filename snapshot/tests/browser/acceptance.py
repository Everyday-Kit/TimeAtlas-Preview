import bench as h
import json,hashlib,re,shutil,subprocess,tempfile,sys
from pathlib import Path
from playwright.sync_api import sync_playwright
def click(selector):p.eval_on_selector(selector,'el=>el.click()')
def expect(js):h.poll(p,js)
with sync_playwright() as pw,tempfile.TemporaryDirectory() as tmp:
 b=h.launch(pw,False)
 ctx=h.context(b,False,6);p=h.page(ctx)
 h.fail='africa.json'
 h.load(p,h.url)
 click('#add');assert p.locator('.city-option').count()>=110
 click('#city-close')
 expect("document.querySelector('#atlas-offline-status').dataset.state==='incomplete'")
 assert p.evaluate('!!navigator.serviceWorker.controller')
 assert 0<h.cache(p)[0]<len(json.loads((h.root/'sw.js').read_text().split('const manifest=')[1].split(';')[0]))
 p.close();h.fail='';p=h.page(ctx);h.load(p,h.url);h.ready(p)
 print('partial preparation resumed',h.cache(p))
 assert p.evaluate('document.querySelectorAll("[data-art=ready]").length===6')
 ctx.set_offline(True);h.logs.clear()
 p.close();p=h.page(ctx);h.load(p,h.url)
 p.evaluate("""()=>{document.querySelector('#add').click();for(const b of document.querySelectorAll('.city-option[aria-pressed=false]'))b.click();document.querySelector('#city-save').click()}""")
 expect('document.querySelectorAll("[data-art=ready]").length===112')
 assert p.evaluate('document.querySelectorAll(".atlas-card .atlas-sky").length')==112
 print('112 offline cities',h.stats(h.logs))
 p.evaluate("""()=>{document.querySelector('#group-name').value='Test';document.querySelector('#group-new').click()}""")
 expect("document.querySelectorAll('.atlas-card').length===1")
 click('#meeting-open');expect("document.querySelector('#meeting-dialog').open")
 p.evaluate("document.querySelector('#meeting-dialog').close()")
 p.evaluate("()=>{const s=document.querySelector('#group-select');s.value='default';s.dispatchEvent(new Event('change'))}")
 expect('document.querySelectorAll("[data-art=ready]").length===112')
 print('groups, meeting OK')
 p.evaluate("""async()=>{const c=await caches.open((await caches.keys())[0]);for(const k of await c.keys()){if(k.url.includes('africa.json'))await c.delete(k);if(k.url.includes('asia.json'))await c.put(k,new Response("broken"))}}""")
 h.load(p,h.url)
 expect("document.querySelector('#atlas-offline-status').dataset.state==='incomplete'")
 assert p.locator('[data-city-id=cairo] .atlas-sky').count()==1
 ctx.set_offline(False);h.ready(p)
 expect('document.querySelectorAll("[data-art=ready]").length===112')
 print('corrupt and evicted art repaired')
 old=h.base;target=Path(tmp)
 # Model another complete deployment with a new identity and recomputed hashes.
 shutil.copytree(old/'dist',target/'dist')
 worker=target/'dist/sw.js'
 source=worker.read_text()
 version=re.search('VERSION="([^"]+)"',source)[1]
 new='20990101-'+'1'*(len(version)-9)
 assert len(version)==len(new)
 prior=json.loads(source.split('const manifest=')[1].split(';')[0])
 hashes={}
 for key in prior:
  path=target/'dist'/key.split('?')[0]
  raw=path.read_bytes().replace(version.encode(),new.encode())
  path.write_bytes(raw)
  hashes[key.replace(version,new)]=hashlib.sha256(raw).hexdigest()
 worker.write_text('const VERSION="'+new+'";\nconst manifest='+json.dumps(hashes)+';\n'+source.split(';\n',2)[2])
 h.base=target;h.fail='bad'
 update='navigator.serviceWorker.getRegistration().then(r=>r.update()).then(()=>true)'
 p.evaluate(update)
 expect("navigator.serviceWorker.getRegistration().then(r=>!r.installing&&!r.waiting)")
 assert len(p.evaluate('caches.keys()'))==1
 print('failed update rolled back')
 h.fail='';h.logs.clear();p.evaluate(update)
 expect("!document.querySelector('#atlas-update-notice').hidden")
 assert len(p.evaluate('caches.keys()'))==2
 assert p.inner_text('#atlas-footer-version')!=new
 assert all(any(row[0]==Path(k.split('?')[0]).name for row in h.logs) for k in hashes)
 print('update',h.stats(h.logs),h.cache(p),[i[0] for i in h.logs])
 with p.expect_navigation(timeout=25000):click('#atlas-apply-update')
 expect(f"document.querySelector('#atlas-footer-version').textContent==='{new}'")
 expect("caches.keys().then(k=>k.length===1)")
 print('manual activation OK')
 b.close()
