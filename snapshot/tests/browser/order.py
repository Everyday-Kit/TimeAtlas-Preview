"""Network ordering for cold install. SW requests do not appear in window resource timing."""

import bench as h
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    b = h.launch(pw, False)
    c = h.context(b, False, 6)
    p = h.page(c)
    h.logs.clear()
    h.load(p, h.url)
    h.ready(p)
    start = p.evaluate(
        "performance.timeOrigin+performance.getEntriesByName('atlas-interactive')[0].startTime"
    )
    assert not p.workers
    assert not p.evaluate(
        """performance.getEntriesByType('resource').some(e=>/sky-dialog-|daylight-|annual-|zone-layer-|zones.bin|share-export-/.test(e.name))"""
    )
    initial = [r[0] for r in h.logs if r[3] * 1000 < start]
    assert all(
        f.startswith(("index", "style-"))
        or f.endswith((".woff2", ".ico", ".png", ".webmanifest"))
        for f in initial
    ), initial
    assert p.locator("#add").is_enabled()
    print("Initial", initial, "offline", h.cache(p))
    b.close()
    # An explicit early request must bypass the queue, and later preparation reuses it.
    b = h.launch(pw, False)
    c = h.context(b, False, 6)
    p = h.page(c)
    h.logs.clear()
    h.load(p, h.url)
    p.eval_on_selector("#daylight-toggle", "b=>b.click()")
    p.locator(".day-more").wait_for()
    h.ready(p)
    assert len([r for r in h.logs if r[0].startswith("daylight-")]) == 1, h.logs
    # Simulate an evicted resource after successful registration and recover on reconnect.
    p.evaluate("""async()=>{
      const cache=await caches.open((await caches.keys())[0]);
      await cache.delete((await cache.keys()).find(k=>k.url.includes('/share-export-')));
    }""")
    h.fail = "share-export-"
    p.evaluate("window.dispatchEvent(new Event('online'))")
    h.poll(
        p,
        "document.querySelector('#atlas-offline-status').dataset.state==='incomplete'",
    )
    h.fail = ""
    p.evaluate("window.dispatchEvent(new Event('online'))")
    h.ready(p)
    b.close()
