import bench as h
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as pw:
    for mobile in [False, True]:
        b = h.launch(pw, mobile)
        c = h.context(b, mobile, 6)
        p = h.page(c)
        h.load(p, h.url)
        h.ready(p)
        assert not p.workers
        p.close()
        if mobile:
            h.fail = "TimeAtlas"
        else:
            c.set_offline(True)
        p = h.page(c)
        errors = []
        p.on("pageerror", lambda e: errors.append(str(e)))
        workers = []
        p.on("worker", lambda w: workers.append(w.url))
        h.load(p, h.url)

        def click(sel):
            p.locator(sel).first.evaluate("b=>b.click()")

        h.poll(p, 'document.querySelector("[data-solar]")')
        click(".atlas-sky-details")
        p.locator("#tab-annual").wait_for()

        def done():
            p.locator("#astro-panel [data-complete=true]").wait_for(
                state="attached", timeout=35000
            )

        def start():
            p.evaluate("window.start=performance.now()")

        def end():
            return round(p.evaluate("performance.now()-window.start"))

        start()
        click("#tab-annual")
        done()
        print(b.version, "cold year", end(), workers)
        assert workers and all("?v=" in w for w in workers)
        year = p.locator("#annual-year")
        original = year.input_value()
        year.select_option("2025")
        start()
        year.select_option("2024")
        print("cancel and switch", end())
        done()
        chart = p.locator(".annual")
        expect(chart).to_have_attribute("aria-valuemax", "366")
        chart.press("Home")
        chart.press("ArrowRight")
        assert "2024-01-02" in p.inner_text(".astro-values")
        count = len(workers)
        start()
        year.select_option(original)
        done()
        print("cache", end())
        assert len(workers) == count
        p.locator("#compare-city").select_option("sydney")
        done()
        assert p.locator(".annual-legend button").count() == 1
        click(".annual-legend button")
        click("#astro-panel .astro-controls:last-child button")
        p.locator("#sky-altitude-chart").wait_for()
        click("#tab-annual")
        year.select_option("1990")
        click("#sky-dialog [data-dialog-close]")
        h.poll(p, "!document.querySelector('#sky-dialog').open")
        p.wait_for_timeout(400)
        assert not p.workers and not errors, (p.workers, errors)
        print("offline annual, cancellation, leap day, comparisons, cache passed")
        h.fail = ""
        b.close()
