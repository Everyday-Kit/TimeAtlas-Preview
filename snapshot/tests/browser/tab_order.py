"""Compare first paint and reopen in both lazy-load orders, including offline."""
from playwright.sync_api import sync_playwright
import bench as h

with sync_playwright() as pw:
    browser = h.launch(pw, False)
    for offline, width in [(False, 320), (True, 390)]:
        ctx = h.context(browser, True, 6)
        p = h.page(ctx)
        p.set_viewport_size(dict(width=width, height=820))
        h.logs.clear()
        cold = h.load(p, h.url)
        start = p.evaluate("performance.timeOrigin")
        print("Initial", cold, h.stats([r for r in h.logs if r[3]*1000 < start+cold]), flush=True)
        if offline:
            h.ready(p)
            ctx.set_offline(True)
        for alternate in (False, True):
            if alternate:
                p.click("#lang")
                p.click("#theme")
            seen = {}
            for order in ("msms", "smsm"):
                p.reload()
                for tool in order:
                    is_map = tool == "m"
                    root = "#daylight" if is_map else "#sky-dialog"
                    toggle = "#daylight-toggle" if is_map else ".atlas-sky-details"
                    p.locator(toggle).first.evaluate("e=>e.click()")
                    tabs = p.locator(root+" .astro-tabs")
                    tabs.wait_for()
                    style = tabs.evaluate("""e=>{
                        const active=e.querySelector('[aria-pressed=true]');
                        const idle=e.querySelector('[aria-pressed=false]');
                        const css=b=>getComputedStyle(b);
                        return [css(e).display,css(active).backgroundColor,css(idle).backgroundColor,
                            css(active).boxShadow, ...[...e.children].map(b=>b.offsetHeight),
                            e.scrollWidth<=e.clientWidth+1]
                    }""")
                    assert style[0]=="flex" and style[1]!=style[2] and style[3]!="none" and style[-1], style
                    assert style==seen.setdefault(tool, style)
                    p.locator(toggle if is_map else "#sky-dialog [data-dialog-close]").first.evaluate("e=>e.click()")
        ctx.close()
