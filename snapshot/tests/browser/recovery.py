import bench as h
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
 for mobile in [False,True]:
  b=h.launch(pw,mobile);ctx=h.context(b,mobile,6)
  ctx.add_init_script("""window.addEventListener('atlas-art', e=>{
    const card=e.target;if(card.dataset.art!=="ready")return;
    (window.artResults??=[]).push([card.dataset.cityId,card.offsetHeight,card.offsetWidth])
  });""")
  p=h.page(ctx)
  h.logs.clear();h.fail='.json'
  h.load(p,h.url)
  h.poll(p,'document.querySelector("#atlas-offline-status").dataset.state==="incomplete"')
  print("selected-first",mobile,[x[0] for x in h.logs][:21])
  assert p.evaluate("document.querySelectorAll('.atlas-card .atlas-sky').length===6 && !document.querySelector('[data-art=ready]')")
  before=p.evaluate("[...document.querySelectorAll('.atlas-card')].map(c=>[c.dataset.cityId,c.offsetHeight,c.offsetWidth])")
  h.fail=''
  p.evaluate("window.dispatchEvent(new Event('online'))")
  h.ready(p)
  h.poll(p,"document.querySelectorAll('[data-art=ready]').length===6")
  assert sorted(before)==sorted(p.evaluate('artResults'))
  print("fallback slots stayed stable",mobile)
  print("before close",p.evaluate("navigator.serviceWorker.controller.state"),h.cache(p),p.evaluate("navigator.serviceWorker.getRegistration().then(r=>r?.active?.state)"))
  p.close();h.fail='/';p=h.page(ctx)
  h.logs.clear();res=p.goto(h.url);print("response",res.status,res.from_service_worker,p.title(),p.evaluate("navigator.serviceWorker.controller?.state"));assert res.ok
  h.poll(p,"!!window.Astronomy && document.querySelectorAll('[data-art=ready]').length===6")
  p.evaluate("""()=>{document.querySelector('#add').click();for(const b of document.querySelectorAll('.city-option[aria-pressed=false]'))b.click();document.querySelector('#city-save').click()}""")
  h.poll(p,'document.querySelectorAll("[data-art=ready]").length===112')
  assert p.evaluate('document.querySelectorAll(".atlas-card .atlas-outline-buildings").length')==112
  print('all offline',mobile,h.stats(h.logs))
  h.fail='';b.close()
