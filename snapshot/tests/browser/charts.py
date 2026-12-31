"""Fresh offline tab, no online execution of optional views."""

import bench as h
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    for mobile in [False, True]:
        b = h.launch(pw, mobile)
        c = h.context(b, mobile, 6)
        p = h.page(c)
        h.load(p, h.url)
        h.ready(p)
        p.close()
        if mobile:
            h.fail = "TimeAtlas"
        else:
            c.set_offline(True)
        p = h.page(c)
        errors = []
        p.on("pageerror", lambda e: errors.append(str(e)))
        p.emulate_media(reduced_motion="reduce")
        h.load(p, h.url)

        def click(sel):
            p.locator(sel).first.evaluate("b=>b.click()")

        h.poll(p, 'document.querySelector("[data-solar]")')
        if mobile:
            click("#lang")
            click("#theme")
        click(".atlas-sky-details")
        p.locator("#tab-path").wait_for()
        click("#tab-path")
        chart = p.locator(".polar")
        chart.wait_for()
        chart.press("Home")
        chart.press("ArrowRight")
        assert chart.get_attribute("aria-valuenow") == "5"
        p.locator("#astro-panel input").last.check()
        assert chart.locator("path").count() > 4
        assert p.locator(".season-grid > span").count()==4
        assert p.locator(".astro-use").bounding_box()["height"]==34
        assert p.locator(".season-grid").evaluate("""e=>{
          const r=[...e.children].map(b=>b.getBoundingClientRect());
          return Math.abs(r[0].top-r[1].top)<1 && Math.abs(r[2].top-r[3].top)<1 && r[2].top>r[0].top;
        }""")
        assert p.locator("#sky-events .rise-set-icon").count()==2
        assert p.locator("#sky-moon-events .rise-set-icon").count()==2
        assert p.locator("#sky-moon-events > div").first.evaluate("e=>getComputedStyle(e).backgroundColor===getComputedStyle(document.querySelector('#sky-events > div')).backgroundColor")
        assert p.evaluate(
            "document.querySelector('#sky-dialog').scrollWidth<=document.querySelector('#sky-dialog').clientWidth"
        )
        click("#tab-altitude")
        p.locator("#sky-altitude-chart").wait_for()
        assert not errors, errors
        print(b.version, "offline charts passed")
        h.fail = ""
        b.close()
