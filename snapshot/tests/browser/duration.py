"""Focused offline duration and clock-change checks. Run with the project root as argv[1]."""
import bench as h
from playwright.sync_api import expect, sync_playwright

with sync_playwright() as pw:
    browser = h.launch(pw, False)
    context = h.context(browser, True, 6)
    page = h.page(context)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    h.load(page, h.url)
    h.ready(page)
    context.set_offline(True)
    page.reload()
    page.emulate_media(reduced_motion="reduce")

    def click(selector):
        page.locator(selector).first.click()

    def action(title):
        click(f'#duration-dialog button[title="{title}"]')

    click(".atlas-time")
    page.fill("#date-value", "2026-12-30T23:43")
    click("#date-apply")
    page.select_option("#step", "120")
    click("#next-step")
    click(".atlas-time")
    expect(page.locator("#date-value")).to_have_value("2026-12-31T01:43")
    click("#date-close")
    # Observe the synchronous first frame, before lazy tool modules resolve.
    initial = page.evaluate("""()=>{
      document.querySelector('#duration-open').click();
      const dialog=document.querySelector('#duration-dialog');
      const status=dialog.querySelector('.atlas-dialog-status');
      const body=dialog.querySelector('.atlas-dialog-body');
      if(!status)return null;
      const a=status.getBoundingClientRect(),b=body.getBoundingClientRect();
      return {open:dialog.open,text:status.textContent,width:dialog.getBoundingClientRect().width,
        centered:Math.abs((a.top+a.bottom-b.top-b.bottom)/2)<1 &&
          Math.abs((a.left+a.right-b.left-b.right)/2)<1};
    }""")
    assert initial and initial["open"] and initial["text"] == "Loading…" and initial["centered"]
    assert initial["width"] >= min(320, page.viewport_size["width"]-28)-1
    expect(page.locator(".duration-tabs")).to_have_class("astro-tabs duration-tabs")
    expect(page.locator(".duration-city-trigger svg")).to_have_count(2)
    click(".duration-category-trigger")
    options = page.locator(".duration-category-options button")
    expect(options).to_have_count(7)
    expect(options.locator("svg")).to_have_count(7)
    expect(options.first).to_have_attribute("aria-pressed", "true")
    action("Flight")
    expect(page.locator(".duration-category-trigger")).to_have_text("Flight")
    expect(page.locator(".duration-category-trigger svg")).to_have_count(2)
    action("Edit Elapsed Time")
    action("+2h")
    action("Apply")
    expect(page.locator(".duration-total")).to_contain_text("3h00m")
    action("Independent Intervals")
    action("Add Interval")
    click(".duration-city-trigger")
    page.fill("#city-search", "Hong Kong")
    click("#city-results button")
    click("#city-save")
    action("Export")
    text = page.locator("#duration-body textarea")
    export = text.input_value()
    with page.expect_download() as download:
        action("Download .txt")
    contents = download.value.path().read_bytes()
    assert contents.decode("utf-8") == export
    action("Cancel")
    action("Import")
    text.fill("malformed")
    action("Preview")
    expect(page.locator(".duration-panel")).to_contain_text("Line 1")
    page.locator(".duration-panel input").set_input_files(
        dict(name="trip.txt", mimeType="text/plain", buffer=contents)
    )
    expect(text).to_have_value(export)
    action("Preview")
    action("Cancel")
    action("Import")
    text.fill(export)
    action("Preview")
    action("Replace This Mode")
    page.reload()
    click("#duration-open")
    expect(page.locator(".duration-block")).to_have_count(2)
    action("Continuous Timeline")
    expect(page.locator(".duration-total")).to_contain_text("3h00m")
    page.keyboard.press("Escape")
    click("#daylight-toggle")
    click(".map-changes")
    page.select_option(".region-picker", "Europe/London")
    expect(page.locator(".region-info")).to_contain_text("London")
    click(".clock-tools > details:first-child > summary")
    page.select_option('[aria-label="Region"]', "group")
    with page.expect_download() as calendar:
        click('button[title="Export .ics"]')
    assert "DTSTART:20260308T070000Z" in calendar.value.path().read_text()
    click(".clock-tools > details:nth-child(2) > summary")
    expect(page.locator(".forecast-strip")).to_have_count(5)
    click(".day-close")
    click(".atlas-city-details-trigger")
    click("#changes-tab")
    expect(page.locator(".forecast-strip")).to_have_count(1)
    page.keyboard.press("Escape")
    click("#lang")
    click("#duration-open")
    action("导出")
    assert "连续时间轴" in text.input_value()
    assert not errors, errors
    print("Offline calculator, rollover, map, calendar, group and city forecasts passed")
    browser.close()
