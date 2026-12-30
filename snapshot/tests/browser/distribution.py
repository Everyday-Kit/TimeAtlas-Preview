"""Compare the actual browser cache, requests and navigation with the built worker."""

import json,sys
from urllib.parse import urljoin,quote,urlparse,parse_qs
from playwright.sync_api import sync_playwright
import bench as h

base=sys.argv[2] if len(sys.argv)>2 else h.url
source=(h.root/'sw.js').read_text()
version=json.loads(source.split(';')[0].split('=')[1])
inventory={urljoin(base,k):v for k,v in json.loads(source.split('const manifest=')[1].split(';')[0]).items()}
with sync_playwright() as pw:
 b=h.launch(pw,False)
 ctx=h.context(b,False,6)
 requests=set()
 ctx.on('request',lambda r: requests.add(r.url))
 p=h.page(ctx)
 h.load(p,base)
 h.ready(p)
 assert p.title()=='TimeAtlas' and p.inner_text('#atlas-footer-version')==version
 assert p.evaluate('navigator.serviceWorker.getRegistration().then(r=>r.scope)')==base
 assert p.evaluate('navigator.serviceWorker.controller.scriptURL')==urljoin(base,'sw.js')
 unexpected=requests-set(inventory)-{base,urljoin(base,'sw.js')}
 assert not unexpected,unexpected
 contents=p.evaluate("""async()=>{
   const names=await caches.keys()
   const cache=await caches.open(names.find(k=>k.startsWith('everyday-kit-timeatlas-')))
   const pairs=await Promise.all((await cache.keys()).map(async k=>{
     const hash=await crypto.subtle.digest("SHA-256",await (await cache.match(k)).arrayBuffer())
     return [k.url,Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,"0")).join("")]
   }))
   return Object.fromEntries(pairs)
 }""")
 assert contents==inventory
 print('actual cached bodies and runtime requests verified',version,len(contents))
 saved=p.evaluate('JSON.stringify(localStorage)')
 ctx.set_offline(True)
 share=base+'?atlas='+quote(json.dumps(dict(home='london',others=['sydney'],format=24,dst=True,instant=1793511000000)))
 response=p.goto(share)
 assert response.from_service_worker and p.url==share
 h.poll(p,'document.querySelectorAll("[data-art=ready]").length===2 && !!document.querySelector("[data-solar]")')
 assert saved==p.evaluate('JSON.stringify(localStorage)')
 assert p.reload().from_service_worker
 h.poll(p,'document.querySelectorAll(".atlas-card").length===2')
 p.eval_on_selector('#shared-reshare','e=>e.click()')
 assert p.locator('#share-kind input[value=tool]').is_disabled()
 p.locator('#share-kind input[value=image]').check()
 short_link=p.input_value('#share-url')
 assert parse_qs(urlparse(short_link).query)['s'][0].startswith('1.LON-SYD.')
 with p.expect_download(timeout=30000) as png:
  p.eval_on_selector('#share-export-png','e=>e.click()')
 assert png.value.suggested_filename=='TimeAtlas-share.png'
 assert png.value.path().read_bytes()[:8]==b'\x89PNG\r\n\x1a\n'
 assert saved==p.evaluate('JSON.stringify(localStorage)')
 p.eval_on_selector('#share-close','e=>e.click()')
 assert p.goto(short_link).from_service_worker
 h.poll(p,'document.querySelectorAll(".atlas-card").length===2')
 assert p.locator('.atlas-card').first.get_attribute('data-city-id')=='london'
 assert saved==p.evaluate('JSON.stringify(localStorage)')
 qr_link=base+'#QWLT2ZPWI'
 assert p.goto(qr_link).from_service_worker
 h.poll(p,'document.querySelectorAll(".atlas-card").length===2 && document.querySelector(".atlas-card").dataset.cityId==="london"')
 assert p.locator('.atlas-card').nth(1).get_attribute('data-city-id')=='sydney'
 assert saved==p.evaluate('JSON.stringify(localStorage)')
 assert p.reload().from_service_worker
 h.poll(p,'document.querySelectorAll(".atlas-card").length===2')
 print('offline fixed share, compact QR fragment, PNG export, and reload passed')
 if base==h.url:
  ctx.set_offline(False)
  p.evaluate("""async()=>{for(const k of await caches.keys())await caches.delete(k);await caches.open('sibling-app')}""")
  h.load(p,base)
  h.ready(p)
  assert p.evaluate('caches.keys().then(names=>names.includes("sibling-app")&&names.length===2)')
  print('cache deletion recovered')
 b.close()
