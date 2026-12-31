"""Exercise a quota failure, repair and optional real-version migration."""

import json
import shutil
import sys
import tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
import bench as h

with sync_playwright() as pw, tempfile.TemporaryDirectory() as tmp:
    browser = h.launch(pw, False)
    ctx = h.context(browser, False, 6)
    p = h.page(ctx)
    current = h.base
    h.base = Path(tmp)
    shutil.copytree(h.root, h.base / "dist")
    sw = h.base / "dist/sw.js"
    sw.write_text(sw.read_text() + """
let deny=true;
const put=Cache.prototype.put;
Cache.prototype.put=async function(k,r){
  if(deny&&String(k).includes('zones.bin'))throw new DOMException('No space','QuotaExceededError');
  return put.call(this,k,r)
};
self.addEventListener('message',e=>{if(e.data==='restore-storage')deny=false})
""")
    h.load(p, h.url)
    status = p.locator("#atlas-offline-status")
    expect(status).to_have_attribute("data-state", "incomplete", timeout=25000)
    assert p.locator(".atlas-card").count() == 6
    p.evaluate("navigator.serviceWorker.controller.postMessage('restore-storage')")
    p.evaluate("window.dispatchEvent(new Event('online'))")
    h.ready(p)
    print("quota failure, no false readiness, repair", h.cache(p))
    ctx.close()
    if len(sys.argv) > 2:
        ctx = h.context(browser, False, 6)
        p = h.page(ctx)
        h.base = Path(sys.argv[2]).resolve().parent
        h.load(p, h.url)
        h.ready(p)
        before = p.inner_text("#atlas-footer-version")
        h.base = current
        h.logs.clear()
        p.eval_on_selector("#atlas-footer-version", "b=>b.click()")
        version = json.loads((h.root / "sw.js").read_text().split(";")[0].split("=")[1])
        expect(p.locator("#atlas-footer-version")).to_have_text(version, timeout=35000)
        h.ready(p)
        print("real update", before, version, h.stats(h.logs), h.cache(p))
        assert before != version
        assert p.evaluate("caches.keys().then(names=>names.length===1)")
        ctx.set_offline(True)
        p.close()
        p = h.page(ctx)
        h.load(p, h.url)
        p.locator("#daylight-toggle").click()
        p.locator(".map-zones").click()
        expect(p.locator(".region-picker option")).to_have_count(420)
        ctx.close()
    browser.close()
