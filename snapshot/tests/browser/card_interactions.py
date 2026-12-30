"""Verify real pointer reordering, cancellation and ambiguous wall-clock choices."""
import bench as h
from playwright.sync_api import expect, sync_playwright

with sync_playwright() as pw:
    browser = h.launch(pw, False)
    context = h.context(browser, False, 6)
    p = h.page(context)
    p.emulate_media(reduced_motion="reduce")
    p.set_viewport_size({"width": 1280, "height": 1000})
    errors = []
    p.on("pageerror", lambda error: errors.append(str(error)))
    h.load(p, h.url)
    h.ready(p)
    cards = p.locator("#cards > .atlas-card")

    def city(index):
        return cards.nth(index).get_attribute("data-city-id")

    def saved():
        return p.evaluate("JSON.parse(localStorage.getItem('dwk-time-atlas-v1'))")

    def center(index):
        box = cards.nth(index).bounding_box()
        return box["x"] + box["width"]/2, box["y"] + box["height"]/2

    def drag():
        start, end = center(1), center(2)
        p.mouse.move(*start)
        p.mouse.down()
        p.mouse.move(*end)
        expect(cards.nth(1)).to_have_attribute("data-city-id", "london")

    p.locator("#sort").click()
    assert city(1) == "new-york"
    p.evaluate("""document.getElementById("cards").addEventListener('pointerdown',
        e=>window.dragPointer=e.pointerId,{once:true})""")
    drag()
    p.locator("#cards").evaluate("el=>el.releasePointerCapture(window.dragPointer)")
    p.mouse.up()
    expect(cards.nth(1)).to_have_attribute("data-city-id","new-york")
    assert saved()["others"][0] == "new-york"
    drag()
    p.mouse.up()
    p.locator("#sort").click()
    assert saved()["others"][:2] == ["london", "new-york"]
    p.reload()
    expect(cards.nth(2)).to_have_attribute("data-city-id","new-york")
    cards.nth(2).locator(".edit").click()
    date = p.locator("#date-value")
    date.fill("2026-03-08T02:30")
    expect(p.locator("#date-apply")).to_be_disabled()
    date.fill("2026-11-01T01:30")
    expect(p.locator("#overlap-choice option")).to_have_count(2)
    p.locator("#overlap-choice").select_option(index=1)
    p.locator("#date-apply").click()
    assert saved()["instant"] == 1793514600000
    assert not errors, errors
    print("Pointer cancellation, saved order, DST gap and second occurrence passed")
    browser.close()
