# TimeAtlas performance and release gates

## Holiday calendars and deferred tools

Production measurements on Chromium 158, six default clocks in Asia/Shanghai. Three fresh contexts per variant with tests/browser/bench.py, 55 ms plus gzip bytes / 420,000 seconds per request. Cold and warm use the second animation frame after clock text. The network column sums encoded HTTP bodies completed by then, including fonts, excluding headers. Long tasks are observed from navigation through offline readiness. Numbers describe these builds, with small gzip variations expected after release metadata changes.

| Metric | Main 172 | After P2 | Optimized P3 |
|---|---:|---:|---:|
| Entry JS raw / gzip | 207,242 / 79,950 | 196,196 / 76,465 | 176,197 / 67,017 |
| Initial HTML raw | 54,010 | 55,315 | 34,268 |
| Initial CSS raw | 101,828 | 104,985 | 76,168 |
| Initial network bytes (5 requests) | 233,203 | 230,414 | 212,433 |
| Median cold / warm cards (ms) | 578 / 146 | 546 / 168 | 514 / 162 |
| Median offline ready (ms) | 2,395 | 4,638 | 3,012 |
| Median long task count / worst observed (ms) | 3 / 274 | 3 / 207 | 2 / 169 |
| Application raw / gzip | 1,012,339 / 475,675 | 1,031,889 / 484,080 | 1,033,686 / 489,337 |
| Holidays raw / gzip | 0 | 526,111 / 129,855 | 527,920 / 98,627 |
| Offline resources | 40 | 146 | 68 |
| Full inventory raw / summed gzip | 1,372,172 / 789,223 | 1,917,833 / 927,483 | 1,921,439 / 901,512 |
| Cold server requests / gzip including worker and duplicate URLs | 42 / 804,365 | 148 / 947,424 | 70 / 914,752 |

Geometry (320,164 / 297,692), IANA rules (26,710 / 8,230) and region names (12,959 / 7,626) were unchanged. Warm cards used cached responses, with zero or one background worker script request. The cold waterfall is HTML then the two preloaded fonts, entry and stylesheet in parallel. After paint, artwork, ephemeris and calendar index start. Only selected area files are parsed. The worker verifies the entire inventory. Each update still reloads every resource. Offline totals exclude the worker. Wall times are noisy and do not establish a warm-start speedup.

The 600,000 raw / 150,000 gzip holiday gate includes index, names, official replacements and attribution. It allows roughly two extra annual cycles over the original 16-year per-area output. The release packer leaves six common areas separate and batches the rest at roughly 48 KB raw per request. Verification compares shipped records to unbundled inputs. Existing core and accuracy budgets remain in place.

Regional artwork, meeting logic, the city, reset, share and meeting templates and tool styles are deferred. External CSS loads with each tool under the existing content security policy. The shared close icon is created once per control. Essential settings remain available for the dock, appearance and offline status. At P3 the initial stylesheet exceeded the aspirational target by 1,168 bytes. Retaining shared layout and clock rules avoids fragmenting the cascade. The existing two subset fonts account for 122,898 network bytes. Further cuts risk missing characters. City outlines are already compressed and deferred. No geometry, astronomy or civil ranges were reduced.

### Release verification

The [261231-178 deployment](https://github.com/Everyday-Kit/TimeAtlas/actions/runs/52866151133) matched the local worker, directory entry and SHA-256 of all 68 assets (1,921,461 bytes, 901,530 summed gzip). Entry JS reached 176,319 bytes (67,060 gzip), HTML 34,268 and initial CSS 75,917, leaving CSS 917 bytes above the target. The timing table above measures P3, before the final compatibility fixes.

Type checks, 58 unit tests and Chromium smoke checks passed. Offline checks included first use of the city calendar at 320px, annual daylight, maps, duration, meeting filters and share exports. Simulated quota exhaustion prevented a false offline-ready state. A 176 to 178 worker upgrade retained private calendar data. These checks did not include a physical iOS device.

## Sky Path, Annual Daylight and World Map

Paired production builds of [main 261230-116](https://github.com/Everyday-Kit/TimeAtlas/tree/054fd64) and [P4 261230-121](https://github.com/Everyday-Kit/TimeAtlas/tree/18a33dc) with identical dependencies. Development began at 6152efa (115). Main added a standalone SVG during the work. It does not enter the build. Later documentation and validation releases advance the version and change hashes and a few compressed bytes.

| Bytes unless specified | 116 | 121 |
| --- | ---: | ---: |
| Entry JS, raw | 201,345 | 193,882 |
| Entry JS, gzip | 78,427 | 75,435 |
| HTML + entry JS + CSS, gzip | 104,934 | 102,604 |
| Initial requests including Manrope and Inter | 5 | 5 |
| Initial raw | 455,649 | 451,360 |
| Initial gzip | 227,830 | 225,500 |
| Full offline inventory, responses | 25 | 30 |
| Full offline raw | 907,740 | 1,262,881 |
| Full offline gzip | 432,311 | 747,099 |
| First clock median, ms | 583 | 554 |
| Ready for offline median, ms | 1,624 | 2,187 |

Size columns use Node zlib default gzip on each response independently. The inventory excludes sw.js and HTTP headers. Raw body size is distinct from transfer estimates and disk allocation. Python’s test server uses a different gzip implementation. The table uses deterministic Node counts for both builds. The actual transfer depends on the server and browser.

The first five requests are the document, one JS entry, one stylesheet and two local fonts. Only after controls and clocks render does the page enhance the cards with the ephemeris (46,706 gzip bytes) and selected artwork. Worker initialization waits for selected art or 1.5 seconds. The first installation caches the shell, then runs up to three low-priority requests at once, largest raw assets first. Demand requests can jump the queue. The build rejects eager optional modules. The browser tests separately inspect request order, cache hashes and worker creation.

| Deferred resource | 121 gzip bytes | First execution or decoding |
| --- | ---: | --- |
| Sun & Moon dialog | 7,648 | Daily details |
| Annual chart + worker | 6,445 | Annual tab |
| World Map | 28,954 | Open globe |
| Time-zone renderer + land database | 3,395 + 297,692 | Switch to Time Zones |
| PNG/QR export | 8,014 | Image export |

The land database accounts for 94.6% of the extra compressed inventory. [Geography](GEOGRAPHY.md) compares three simplification levels. The smaller candidate had a sampled maximum error of 0.05990° versus 0.03499° for the chosen one. The larger alternative cost nearly 489 kB gzip. The app excluding geometry uses 942,717 raw bytes. The build retains the original 1,000,000-byte raw ceiling for that portion. The whole-package raw ceiling increases to 1,330,000 bytes, including a separate 330,000 raw / 305,000 gzip geometry allowance. The total gzip ceiling is 780,000 bytes. The startup JS limits remain 210,000 raw and 82,000 gzip.

## Test environment and reproduction

Linux x86_64, Node 24.24.0, Python 3.12.16, Playwright 1.62.0, headless Chromium 158.0.8127.0, Shanghai time zone. The startup test uses six clocks and six fresh contexts per build, alternating order. The server delays each response by 55 ms plus its level-6 gzip length divided by 420,000 bytes/s. Concurrent transfers are allowed with independent bandwidth. First clock is the second animation frame after first time text. It approximates usability. A separate assertion checks the controls. Offline time is measured from navigation through the verified ready status. Shared-host measurements are diagnostic.

Build both revisions with full history, npm ci and npm run build. Keep the older revision in a sibling reference directory. Run from the newer revision.

```sh
node scripts/size.mjs ../reference/dist
node scripts/size.mjs
python tests/browser/startup.py . ../reference/dist
python tests/browser/frames.py . ../reference/dist
python tests/browser/feature_bench.py .
python tests/browser/storage.py . ../reference/dist
sh scripts/regression.sh ../reference/dist
```

## Reading the results

First clock improved by 29 ms (5.0%) in this sample. The six 116 readings were 582, 616, 584, 580, 558 and 608 ms. The 121 readings were 644, 549, 516, 503, 580 and 559 ms. The ranges overlap. The consistent saving is 2,992 gzip bytes of entry JS. Additional CSS reduces the five-request saving to 2,330 gzip bytes. Full readiness took another 563 ms (34.7%) from navigation, even after prioritizing large transfers. A separate earlier trial before reordering reached readiness in 2,632 ms against 1,774.5 ms for the reference that run. Variation prevents attributing the entire difference to queue order.

## Playback and chart interaction

Three seconds of continuous playback per build gave these frame intervals. The heap column is Chromium JS used size at the end of that sample, without a forced collection.

| Clocks | 116 p50 / p95 ms | 121 p50 / p95 ms | 116 / 121 heap bytes |
| --- | ---: | ---: | ---: |
| 6 | 33.3 / 50.1 | 16.7 / 33.4 | 5,221,032 / 3,904,760 |
| 32 | 83.3 / 183.3 | 133.3 / 200.0 | 5,202,248 / 4,870,724 |

The 32-clock run slowed down. The browser logged 23 long tasks versus 19 for the reference. This workload exceeds the 60 fps target in both versions. The measurements are single traces on a shared host, so avoid extrapolating the frame rates to real phones. The map and annual worker were closed throughout playback.

To check sensitivity to run order, repeat only the 32-clock case in the order 116, 121, 121, 116 twice, using the same three-second protocol. Across those four additional samples per build the median p50 rose from 83.3 to 99.9 ms, while median p95 fell from 166.7 to 150.0 ms. Performance under sustained high clock counts remains a limitation. The direction of the p95 difference was sensitive to trial order and host load.

The following offline measurements use a fresh tab after preparation and no previous online use of these views. Times measure from the control action to the specified DOM state. They exclude compositor completion. Warm columns give the range over four more open/close cycles.

| Action | Cold ms | Warm ms |
| --- | ---: | ---: |
| Open Sun & Moon to tab creation | 142.4 | 41.5–62.3 |
| Switch to Sky Path | 71.0 | 12.4–21.7 |
| Annual chart to complete results | 2,329.2 | 23.2–39.0 |
| Open map to canvas container | 30.4 | 6.3–11.3 |
| Switch to zones to region list | 173.7 | 92.6–134.0 |

The year calculation exceeded the 2 s diagnostic goal. A different run using Playwright select actions during regression measured 94 ms to cancel and switch on Chromium and 42 ms on WebKit. In that run the first year took 3,679 / 3,458 ms and cached selections took 55 / 99 ms. A separate 122 run measured cold times of 1,938 / 3,012 ms, cancel-and-switch times of 31 / 24 ms and cache hits of 45 / 90 ms. Cached actions do not consistently stay under 50 ms. An additional Chromium check disabled the Worker constructor in a fresh offline tab and verified completion through the batched fallback.

During scripted drags, p50 / p95 frame intervals were 16.7 / 49.9 ms for Sky Path, 16.7 / 33.4 ms for Annual Daylight and 16.7 / 16.8 ms for a 2× zone pan. The latter had reached 100 ms p95 before reusing the map raster. Zoom actions to 2×, 4×, 8×, 4× and 2× took 63.1, 33.6, 31.6, 33.1 and 33.3 ms through two frames. JS heap after forced collection rose from 2,137,380 bytes before loading the tools to 4,264,520 after one cycle and 4,524,360 after five. Modules and bounded caches remain resident. This small sample cannot exclude a leak. Graphics buffers and worker process memory are outside the JS heap measurement.

## Update and recovery

The local upgrade harness counted 27 requests and 438,851 compressed bytes for 115 → 116. The 116 → 121 update made 32 requests and used 754,276 compressed bytes. These Python gzip counts include the update protocol. The cache ended with exactly one version, containing 30 verified responses. No resource is carried forward from an old cache. Download interruption, response corruption, eviction and simulated quota denial exercise repair and incomplete status. Clearing browser data requires a new online visit.

## Validation scope

The local full suite includes type checks, unit fixtures, release verification, a worker/source comparison and 18 browser scripts including storage. Chromium exercises network-offline contexts. Mobile WebKit uses a failing local origin for first-use scenarios. The distribution audit compares every cached response hash with the manifest, closes the original tab and tests first opening charts and zones offline, plus shares, QR and PNG. Installation guidance and clipboard output are covered with browser automation, including a clipboard stub. Physical iPhone Safari, actual OS permissions, installation and VoiceOver remain manual acceptance items. Use a real device to check pan and path gestures, focus announcements, low-storage recovery, thermal effects and background suspension.

## Historical measurements before expansion

Compare [261230-108](https://github.com/Everyday-Kit/TimeAtlas/tree/988ba23) with the production build for checkpoint 3. Both builds use the same dependency lockfile. Byte counts below are measured on the local build before the release number advances. The version stamp can change gzip lengths slightly.

| Metric | 108 | Checkpoint 3 |
| --- | ---: | ---: |
| Entry JS, bytes | 214,628 | 199,375 |
| Entry JS, gzip bytes | 83,212 | 77,667 |
| HTML + entry JS + CSS, gzip bytes | 108,663 | 104,173 |
| Offline cache, raw bytes excluding worker | 830,733 | 905,770 |
| Offline resources | 22 | 25 |
| First clock, median ms | 619.5 | 549 |
| Offline ready, median ms | 1,594 | 1,675.5 |

The three-file subtotal excludes fonts, artwork and background requests. gzip uses Node's default settings, independent of CDN transport. Optional JS includes the map and local coastline (about 27 kB gzip) and PNG/QR export (8 kB gzip). The application executes those modules on demand. Initial offline preparation fetches the full set in the background. A version change still refreshes every resource, including optional ones. The extra offline storage is about 75 kB.

The startup test uses Chromium 158, six clocks, fresh contexts and six alternating trials per build. The local server adds 55 ms plus compressed bytes divided by 420,000 bytes/s per request. It permits concurrent transfers. First clock measures two animation frames after the first time text appears. Offline ready uses the service worker status. Machine load affects timing, and these measurements do not predict iPhone performance.

### Card editing

Each measurement forces layout after the save action. The comparison alternates two runs per build, discards a warm-up and takes the median over six saves per case. These are synchronous times. The test also prints elapsed time through two frames.

| Clocks | Action | 108 ms | Checkpoint 3 ms | Original skylines retained |
| ---: | --- | ---: | ---: | ---: |
| 6 | Edit profile | 19.6 | 8.5 | 6 |
| 6 | Add city | 18.7 | 14.3 | 6 |
| 32 | Edit profile | 63.0 | 25.7 | 32 |
| 32 | Add city | 87.1 | 29.9 | 32 |

An earlier trial before deferring offscreen layout showed a slowdown for large groups. Rows past the first eight now allow browsers to skip offscreen work. Sorting always enables full measurement. Wall times varied considerably between runs. For six clocks the two-frame times actually increased in the comparison (77 to 108 ms for editing and 99 to 125 ms for adding). Use repeated device tests before drawing conclusions about animation smoothness.

## Duration and clock changes

Compared with da72f00, the production entry changed from 76,638 to about 79,280 gzip bytes. The full offline inventory changed from 30 to 36 files (749,712 to about 777,650 gzip bytes). This includes the new IANA table in a separately bounded deferred chunk. No increase to the startup JS limit. These are local production build sizes, not wall-time benchmarks. Run `CHROMIUM=/path/to/chrome python tests/browser/duration.py .` after building to check first offline use, rollover, itinerary transfer and the forecast.


### Standalone QR export budget (31-Dec-2026)

The standalone QR export and share action layout measured 1,008,179 application bytes (1,368,012 bytes across the full offline inventory, including separate geography, civil-rule and region-name assets). Increase the raw application-only ceiling from 1,005,000 to 1,010,000 bytes to accommodate this feature. Keep the combined raw ceiling excluding civil rules and region names at 1,330,000 bytes, the existing gzip ceiling at 780,000 bytes on the same basis, and startup JS ceilings at 210,000 raw / 82,000 gzip. QR encoding and QR image rendering remain independently deferred and are verified as versioned dynamic imports. No runtime dependency or initial preload is added.

### Shared button sizing (31-Dec-2026)

The preceding UI copy and astronomy refinements measured 1,010,256 application bytes, 1,370,089 total offline bytes (build 261231-169; run 52857912252), exceeding the previous application-only ceiling by 256 bytes and the combined core/geometry ceiling by 420 bytes. Allow a limited 2,000-byte increase to the application ceiling (1,012,000) and a 3,000-byte increase to the combined core/geometry ceiling (1,333,000) for these changes and centralized control tokens. Keep the startup JS, compressed inventory and separately bounded dataset limits unchanged. Actual post-change measurements must come from the new build; the planned P3 performance optimization remains in TODO.md.

### Offline feature-growth headroom (31-Dec-2026)

Build 261231-171 (Actions run 52861960032) measured 1,012,415 application-only raw bytes and 1,372,248 total offline raw bytes; the application ceiling was exceeded by 415 bytes. At the maintainer's request, replace repeated tiny adjustments with bounded headroom: application raw 1,100,000 bytes (previously 1,012,000); combined core and geometry raw 1,430,000 (previously 1,333,000); combined core and geometry gzip 840,000 (previously 780,000). As before, civil-rule and region-name assets are excluded from these combined limits and separately checked. Startup JS (210,000 raw / 82,000 gzip), geography, civil rules, region translation, deferred-import and integrity checks remain unchanged. These are ceilings, not measured new bundle sizes. P3 startup and package optimization remains planned in TODO.md; reassess the ceilings after that work rather than treating this allowance as a size target.
