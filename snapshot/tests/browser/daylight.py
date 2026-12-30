"""Exercise first use offline, clock synchronization and the closed lifetime."""
import os
from urllib.parse import quote
import json
from playwright.sync_api import sync_playwright
import bench as h

with sync_playwright() as pw:
    browser = h.launch(pw, False)
    ctx = h.context(browser, False, 6)
    page = h.page(ctx)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    def click(sel):
        page.locator(sel).first.evaluate("el=>el.click()")
    h.load(page, h.url)
    h.ready(page)
    assert not page.evaluate("performance.getEntriesByType('resource').some(e=>e.name.includes('/daylight-')||e.name.includes('/share-export-'))")
    ctx.set_offline(True)
    click("#daylight-toggle")
    h.poll(page, "document.querySelectorAll('.day-pins button').length===6")
    assert page.locator("#daylight select").input_value() == 'shanghai'
    click('[data-city=london]')
    assert page.locator("#daylight select").input_value() == 'london'
    page.evaluate("""()=>{
      document.getElementById('dock-date').click()
      const d=document.getElementById('date-value')
      d.value='2026-06-21T20:00'
      d.dispatchEvent(new Event('input'))
      document.getElementById('date-apply').click()
    }""")
    h.poll(page,"document.querySelector('#daylight time').textContent.includes('12:00 UTC')")
    assert '13:00' in page.inner_text('.day-local')
    assert '23.4°N' in page.inner_text('.day-sub')
    assert page.evaluate("""()=>{
      const c=document.querySelector('#daylight canvas'), g=c.getContext('2d')
      return g.getImageData(c.width/2,c.height/2,1,1).data[1] > g.getImageData(2,c.height/2,1,1).data[1]+55
    }""")
    def capture(label):
        if os.getenv('MAP_CAPTURE'):
            page.wait_for_timeout(300)
            page.screenshot(path='../map-'+label+'.png')
    assert page.evaluate("document.querySelector('.day-world').getBoundingClientRect().bottom<=document.querySelector('.atlas-dock').getBoundingClientRect().top")
    capture('desktop')
    click('#share')
    page.locator('#share-kind input[value=image]').check()
    with page.expect_download(timeout=30000) as png:
        click('#share-export-png')
    assert png.value.path().read_bytes()[:8] == bytes([137,80,78,71,13,10,26,10])
    click('#share-close')
    click('.day-more')
    assert page.locator('#sky-dialog').is_visible()
    click('#sky-dialog [data-dialog-close]')
    click('#lang');click('#theme')
    for width in (320,390,768):
        page.set_viewport_size({'width':width,'height':840})
        h.poll(page,"document.querySelector('.day-sub').textContent.includes('直射')")
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"),width
        capture(str(width))
    click('#play-time')
    h.poll(page,"!document.querySelector('#daylight time').textContent.includes('12:00 UTC')")
    click('.day-close')
    assert not page.locator('#daylight canvas').count()
    assert page.get_attribute('#play-time','aria-pressed')=='true'
    click('#play-time');click('#now')
    click('#daylight-toggle')
    h.poll(page,"document.querySelector('#daylight time')?.textContent.includes(new Date().toISOString().slice(0,10))")
    click('#groups-toggle')
    click('#group-manage')
    page.fill('#group-name','Map group')
    click('#group-new')
    click('#group-close')
    h.poll(page,"document.querySelectorAll('.day-pins button').length===1")
    click('#group-tabs button')
    h.poll(page,"document.querySelectorAll('.day-pins button').length===6")
    saved=page.evaluate('JSON.stringify(localStorage)')
    args=dict(home='zone-et',others=['fixed-utc-p0'],format=24,dst=True,instant=1793511000000)
    h.load(page,h.url+'?atlas='+quote(json.dumps(args)))
    click('#daylight-toggle')
    h.poll(page,"document.querySelector('.day-empty')?.offsetHeight>0")
    assert not page.locator('.day-pins button').count()
    assert page.evaluate('JSON.stringify(localStorage)')==saved
    assert not errors, errors
    print(browser.version,'offline map, cities, time, playback, layout and locked zone-only link passed')
    browser.close()
