# TimeAtlas

[Open TimeAtlas](https://everyday-kit.github.io/TimeAtlas/) · [Migration / 迁移说明](MIGRATION.md) · [Astronomy](ASTRONOMY.md)

A standalone, bilingual world clock and meeting planner. The root URL opens the full app with the TimeAtlas icon, language and theme controls. No account, server API, remote font or analytics is required.

- Compare 112 cities, 25 regional clocks and 105 fixed UTC offsets. IANA rules come from the browser. The default group uses your browser location plus New York, London, Sydney, Tokyo and Hong Kong, skipping duplicates.
- Drag the ruler or use its keyboard controls, select a date in any city or play through time at one step per second. A step is between one minute and one day. Now resumes real time.
- Open **Daylight** with the globe beside the title. Scrub the ruler, play time or return to Now. Select a marker or choose a city from the list for its local time, UTC offset, solar altitude and Sun & Moon details. The globe also works in a shared view.
- Set working days, overnight hours, contact hours, days off and notes per group. Plan a meeting with a preferred time, optional alignment and nearby alternatives. A meeting must start at least 30 minutes in the future. Calendar exports use UTC.
- Tap sunrise, sunset or the optional home moon phase for local Sun & Moon details. Drag the altitude chart to preview a minute. Use Time applies it. Regional and fixed clocks have no invented observer.
- Keep private settings in a local schema-2 backup. Public shares use the versioned short `s` query with stable clock codes, display rules, optional instant and meeting metadata; legacy `atlas` JSON links remain readable. Shared sessions leave saved groups unchanged. Meeting titles and descriptions are public in the link.
- Device location is optional. Exact coordinates remain in memory. Location-based home mode can save a rounded review anchor locally. Settings, notes and contacts remain on the device unless exported.
- Wait for offline readiness before disconnecting. Select the footer version to check and apply updates or use Settings for manual activation. Package size is the sum of uncompressed cached bodies, excluding sw.js.

点击标题旁的地球图标打开全球昼夜地图。拖动时间轴、播放时间或回到现在，地图会同步变化。点击城市标记或从列表选择城市，可查看当地日期、时间、时差和太阳高度。离线准备完成后，即使从未打开过地图，也能断网使用。

## Development

Use a full Git clone and Node from .nvmrc. The build targets Safari 16 and modern Chromium. No generated JavaScript or dist is tracked.

```sh
npm ci
npm run dev
npm run check
npm test
npm run build
npm run preview
```

Development uses Vite watch mode. The worker is enabled in production builds only. For browser tests install Python 3.12 and Playwright 1.62.0, then install Chromium and WebKit with Playwright. See the [CI commands](.github/workflows/ci.yml). Run them from the project root. Set CHROMIUM only to select a custom executable.

## Architecture

src/main.ts owns the page lifetime. src/state/session.ts validates and hydrates the current group, selected instant and shared view. Pure domain modules handle civil time, schedules, public data and ephemeris calculations. src/data contains the catalog, zone geometry and deferred artwork queue. UI modules coordinate dialogs, card updates, city selection, sharing, meetings, the ruler and the sky. The worker has its own strict compilation target.

The [time controller](src/services/time-controller.ts) owns time commands and playback. The [render scheduler](src/services/render-scheduler.ts) refreshes interactive controls synchronously and shares one animation frame across visual subscribers. Sky and map use the [astronomy adapter](src/domain/astronomy.ts). The app wires independent settings, group, backup and profile controllers. The meeting chart owns its aggregate cache and exposes a reset for the planner. The map and PNG/QR generator load through dynamic imports, with all chunks included in the verified offline cache.

The [session](src/state/session.ts) exposes a deeply read-only state type to the UI. [State actions](src/state/actions.ts) own changes to preferences, clock lists, groups, profiles and backup restoration. Each controller declares the commands it uses. Interactive time previews still avoid storage writes. Shared views have no persistence writer. A failed restore keeps the previous in-memory configuration.

[Card interactions](src/ui/card-interactions.ts), [date selection](src/ui/date-picker.ts) and [clock display](src/ui/time-display.ts) are wired in application.ts. The [sky renderer](src/ui/sky.ts), [Sun & Moon dialog](src/ui/sky-dialog.ts) and [altitude chart](src/ui/altitude-chart.ts) own separate rendering and input lifetimes. [atlas.css](src/styles/atlas.css) declares module order to preserve the cascade. Vite emits one application stylesheet.

See [performance measurements](PERFORMANCE.md) and the [archived rewrite plan](https://github.com/Everyday-Kit/TimeAtlas/blob/13851863545845d22545c2a332acd19f829a12bc/TimeAtlas-rewrite-todo.md). The [coastline converter](scripts/coastline.cjs) is only needed to regenerate the checked-in outlines.

scripts/version.mjs uses the maximum first-parent commit date in UTC+8 (YYMMDD) and a strictly increasing count from the pinned migration baseline. Keep main history append-only. Each commit after the inventory gets a fresh release. Re-running the same commit reproduces the same bytes. The release script stamps HTML, CSS, module and manifest URLs, counts the final package with a fixed-width byte field, hashes the complete directory, then compiles the worker. Verification re-reads the files and checks references. Browser acceptance checks the served requests and cached responses independently.

Pull requests run quick checks without deployment. Every push to main defaults to **quick publish**: TypeScript checks, unit tests, production build (including release-version, resource SHA-256 and service-worker inventory verification), and the Chromium interaction smoke test. The hosted runner's installed Chrome is reused when available. The tested artifact is published only if main has not advanced. Obsolete verification jobs in the same mode are cancelled. Actual Pages deployments remain serialized.

For **full validation**, open Actions → Publish TimeAtlas → Run workflow on main and enable `full_validation`. The full Chromium and WebKit regression suite must pass before publishing; the live artifact hash and offline browser audit run afterward. No scheduled or automatic full regression is enabled. Use GitHub Actions as the Pages source. See MIGRATION.md for retry and rollback.

## Provenance

The [v88 baseline](https://github.com/Doc-Weave-Kit/doc-weave-kit.github.io/tree/7a0a2ba9939ccec3e18817906b37e489f8b9de92/tools/time-atlas) supplied the original artwork, layout, algorithms and reference cases. The original repository license is retained in LICENSE. Third-party terms remain with the [fonts](public/fonts/README.md), [Astronomy Engine](public/vendor/LICENSE.txt) and [GeoNames attribution](ASTRONOMY.md).

### Sharing images
The Share dialog offers App Link, Live City Clocks, Fixed Time & Cities and Export PNG. PNG exports support compact or expanded city cards, local start/end times for meetings, and a locally generated QR code for the same fixed-time data (usually a more compact fragment URL). Meeting metadata may be included; private city profiles and device coordinates are excluded. Export uses no remote image or QR service; city artwork and astronomical details use locally available resources. Extremely large selections or links may exceed canvas/QR capacity. The QR implementation is vendored from [Project Nayuki](https://www.nayuki.io/page/qr-code-generator-library) (MIT license retained).

### Short share links (v1)
`?s=1.CAN-NYC-LON.huidc.u` uses immutable clock codes, UTC minutes and duration in base 36. The first code is the home clock. Optional positional slots carry flags (12-hour/DST), browser-local IANA zone, title and description; UTF-8 text slots use Base64URL. Empty trailing slots are omitted. See `src/domain/share-codec.ts` and `src/data/share-codes.ts`. Keep existing codes permanently stable. No external shortener or network lookup is used.

### QR-only bit protocol (v1)
PNG QR codes use a separate immutable bit protocol (`#Q` radix-43, `#N` numeric, `#B` URL-safe radix-64). The application chooses the smallest actual QR matrix across representations and mixed-mode segments, preferring stronger error correction at equal size. Ordinary links retain `?s=1.`; legacy JSON links remain readable. The HTTPS scheme and host may be uppercase; the case-sensitive path never changes. No server or redirect is required.
Numeric IDs in `src/data/share-codes.ts` are stable and independent of display order: 0–7 consume 4 bits, 8–23 consume 6, 24–278 consume 10, and 279+ use an extension varint. IDs 160–264 encode quarter-hour fixed UTC offsets arithmetically. Do not reuse IDs. QR shares preserve city order, fixed minute, duration, DST, hour format and optional UTF-8 meeting metadata/local zone. Exact sub-minute legacy timestamps fall back to the original link. See `src/domain/qr-codec.ts` and `src/domain/share-qr.ts`.

The collapsed **Install TimeAtlas** footer guide adapts to iOS Safari/Chrome, Android, desktop Chrome/Edge and macOS Safari. Chromium's native installation prompt is available when the browser emits `beforeinstallprompt`. Installed standalone sessions hide the guide; installation remains optional and does not change saved groups.
