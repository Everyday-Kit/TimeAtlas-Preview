"""Measure editing a profile and adding a clock on production builds in alternating order.

Run from the project root: python tests/browser/card_bench.py . /path/to/other/dist
The optional second build must also be a trusted TimeAtlas distribution.
"""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from statistics import median
from threading import Thread
import sys

from playwright.sync_api import sync_playwright
import bench


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def serve(root):
    handler = partial(QuietHandler, directory=str(root))
    server = ThreadingHTTPServer(("127.0.0.1", 0), handler)
    Thread(target=server.serve_forever, daemon=True).start()
    return f"http://127.0.0.1:{server.server_port}/"


def run(browser, url, count):
    context = bench.context(browser, False, count)
    page = bench.page(context)
    page.emulate_media(reduced_motion="reduce")
    try:
        bench.load(page, url)
        assert page.locator("#cards > article").count() == count
        bench.ready(page)
        bench.poll(page, """!!window.Astronomy &&
            !document.querySelector('#cards > article:not([data-art=ready])')""")
        return page.evaluate("""async () => {
            const grid = document.getElementById('cards')
            const click = id => document.getElementById(id).click()
            const frames = () => new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(ok)))
            async function save(id) {
                await frames()
                const original = [...grid.children].map(a => a.querySelector('.atlas-sky'))
                const start = performance.now()
                click(id)
                grid.getBoundingClientRect()
                const sync = performance.now() - start
                await frames()
                return [sync, performance.now()-start, original.filter(el=>el.isConnected).length]
            }
            const samples = []
            for(let i=0; i<4; i++) {
                grid.querySelector('.atlas-city-details-trigger').click()
                document.getElementById('profile-note').value = 'Note ' + i
                const profile = await save('profile-save')
                if(grid.querySelector('.atlas-city-note').textContent !== 'Note '+i) throw Error('profile')
                click('add')
                const option = [...document.querySelectorAll('#city-results .city-option')]
                    .find(b => b.textContent.includes('Almaty'))
                option.click()
                const add = await save('city-save')
                grid.querySelector('[data-city-id="almaty"] .atlas-city-details-trigger').click(); click('profile-delete'); click('remove-confirm')
                await frames()
                if(i) samples.push({profile,add})
            }
            const tail = grid.lastElementChild
            tail.scrollIntoView({block:'center'})
            await frames()
            const box = tail.getBoundingClientRect()
            if(box.top >= innerHeight || box.bottom <= 0 || !tail.querySelector('.atlas-time span').offsetHeight)
                throw Error('Clock did not render after scrolling')
            click('settings')
            document.querySelector('#city-cards-section').open=true
            click('reorder-cities')
            if([...grid.children].some(el => !el.offsetHeight || getComputedStyle(el).contentVisibility==='auto'))
                throw Error('Unmeasured row during sorting')
            click('sort')
            return samples
        }""")
    finally:
        context.close()


with sync_playwright() as pw:
    browser = bench.launch(pw, False)
    urls = [serve(bench.root)] + [serve(Path(path).resolve()) for path in sys.argv[2:]]
    for count in (6, 32):
        trials = {url: [] for url in urls}
        for url in urls + urls[::-1]:
            trials[url].extend(run(browser, url, count))
        for url, results in trials.items():
            for name in ("profile", "add"):
                if url == urls[0]:
                    assert all(s[name][2] == count for s in results), (count, name, results)
                print(count, urls.index(url), name, "ms, two frames ms, reused SVGs",
                      *(round(median(col), 1) for col in zip(*(s[name] for s in results))), flush=True)
    browser.close()
