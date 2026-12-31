import bench as h
from playwright.sync_api import sync_playwright, expect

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
        h.load(p, h.url)

        def click(sel):
            p.locator(sel).first.evaluate("b=>b.click()")

        if mobile:
            click("#lang")
            click("#theme")
        click("#daylight-toggle")
        p.locator(".map-zones").wait_for()
        h.poll(p, "document.querySelector('.day-pins button')")
        click("[data-city=london]")
        click("#play-time")
        click(".map-zones")
        pick = p.locator(".region-picker")
        pick.wait_for()
        expect(pick.locator("option")).to_have_count(420)
        if mobile:
            expect(pick.locator('option[value="Africa/Abidjan"]')).to_have_text("非洲 · 阿比让")
            expect(pick.locator('option[value="Asia/Kathmandu"]')).to_have_text("亚洲 · 加德满都")
        else:
            expect(pick.locator('option[value="Africa/Abidjan"]')).to_have_text("Africa/Abidjan")
        assert p.get_attribute("#play-time", "aria-pressed") == "true"
        click("#play-time")
        canvas = p.locator("#daylight canvas")
        canvas.evaluate(
            """el=>{const b=el.getBoundingClientRect(),o={clientX:b.left+(180+85.32)*b.width/360,clientY:b.top+(90-27.72)*b.height/180};el.setPointerCapture=()=>{};for(const type of ['pointerdown','pointerup'])el.dispatchEvent(new PointerEvent(type,{...o,pointerId:23,isPrimary:true}))}"""
        )
        expect(pick).to_have_value("Asia/Kathmandu")
        expect(p.locator(".region-info")).to_contain_text("+05:45")
        click(".region-info button")
        h.poll(p, 'document.querySelector("[data-city-id=kathmandu]")')
        pick.select_option("Africa/Maseru")
        expect(p.locator(".region-info")).to_contain_text("+02:00")
        canvas.press("+")
        canvas.press("ArrowLeft")
        click(".map-day")
        click(".map-zones")
        assert (
            pick.input_value() == "Africa/Maseru"
            and p.input_value(".day-info select") == "london"
        )
        reset = p.locator(".map-tools button").nth(2)
        expect(reset).to_have_attribute("title", ("重置视图" if mobile else "Reset View") + " · 2×")
        canvas.press("Home")
        expect(reset).to_have_attribute("title", ("重置视图" if mobile else "Reset View") + " · 1×")
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
        click(".day-close")
        assert not p.locator(".region-picker").count()
        assert not errors, errors
        print(
            b.version,
            "offline geometry, playback, region hit, add, zoom and switches passed",
        )
        h.fail = ""
        b.close()
