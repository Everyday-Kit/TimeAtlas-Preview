"""Compare cold launches with the same simulated connection, six clocks and a fresh browser context per trial."""

from pathlib import Path
from statistics import median
import sys
from playwright.sync_api import sync_playwright
import bench

roots = [bench.root] + [Path(p).resolve() for p in sys.argv[2:]]
with sync_playwright() as pw:
    browser = bench.launch(pw, False)
    trials = {path: [] for path in roots}
    for path in (roots + roots[::-1]) * 3:
        bench.root = path
        bench.base = path.parent
        assert (
            path == bench.base / "dist"
        ), "Use a build in its project's dist directory"
        ctx = bench.context(browser, False, 6)
        page = bench.page(ctx)
        bench.logs.clear()
        painted = bench.load(page, bench.url)
        ready = round(bench.ready(page))
        assert page.locator("#cards > article").count() == 6
        assert not page.evaluate(
            """performance.getEntriesByType('resource')
            .some(r => /\\/(daylight|share-export|sky-dialog|annual-chart|annual-worker|zone-layer)-/.test(r.name))"""
        )
        if not trials[path]:
            threshold = page.evaluate("performance.timeOrigin+clockTime")
            print(
                path,
                "initial requests, raw and gzip",
                bench.stats([r for r in bench.logs if r[3] * 1000 < threshold]),
            )
        trials[path].append((painted, ready))
        ctx.close()
    for path, results in trials.items():
        print(
            path,
            "clock and offline ready median ms",
            *map(median, zip(*results)),
            results
        )
    browser.close()
