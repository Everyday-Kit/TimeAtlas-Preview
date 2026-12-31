"""First offline access to lightweight tools and read-only chart previews."""

import json
from urllib.parse import quote
import bench as h
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as pw:
    b = h.launch(pw, False)
    c = h.context(b, False, 6)
    p = h.page(c)
    h.load(p, h.url)
    h.ready(p)
    p.close()
    c.set_offline(True)
    p = h.page(c)
    errors = []
    p.on("pageerror", lambda e: errors.append(str(e)))

    def click(sel):
        p.locator(sel).first.evaluate("b=>b.click()")

    h.load(p, h.url)
    click("#settings")
    click("#settings-close")
    click("#meeting-open")
    expect(p.locator("#meeting-dialog")).to_be_visible()
    p.eval_on_selector("#meeting-dialog", "d=>d.close()")
    click("#atlas-install-guide summary")
    assert p.locator("#atlas-install-steps li").count() >= 3
    p.evaluate(
        """Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async v=>window.copied=v}})"""
    )
    click("#share")
    p.locator("#share-kind input[value=time]").check()
    click("#share-copy-times")
    assert len(p.evaluate("window.copied").split("\n\n")) == 6
    click("#share-close")
    saved = p.evaluate("JSON.stringify(localStorage)")
    link = (
        h.url
        + "?atlas="
        + quote(
            json.dumps(
                dict(
                    home="new-york",
                    others=["sydney"],
                    format=24,
                    dst=True,
                    instant=1793511000000,
                )
            )
        )
    )
    h.load(p, link)
    h.poll(p, "document.querySelector('[data-solar]')")
    click(".atlas-sky-details")
    p.locator("#tab-path").wait_for()
    click("#tab-path")
    p.locator(".polar").press("PageUp")
    assert p.locator("#astro-panel button").is_hidden()
    assert "05:00" in p.inner_text(".astro-values")
    click("#tab-annual")
    p.locator("[data-complete=true]").wait_for(state="attached", timeout=30000)
    assert p.locator("#astro-panel button").last.is_hidden()
    p.locator(".annual").press("Home")
    click("#astro-panel .astro-controls:last-child button")
    p.locator("#sky-altitude-chart").wait_for()
    assert p.locator("#sky-altitude-use").is_hidden()
    click("#sky-dialog [data-dialog-close]")
    click("#daylight-toggle")
    p.locator(".map-zones").wait_for()
    click(".map-zones")
    p.select_option(".region-picker", "Asia/Kathmandu")
    expect(p.locator(".region-info button")).to_be_disabled()
    assert p.url == link and saved == p.evaluate("JSON.stringify(localStorage)")
    assert not errors, errors
    print(
        "offline install guide, copy, meeting, settings, locked charts and map passed"
    )
    b.close()
