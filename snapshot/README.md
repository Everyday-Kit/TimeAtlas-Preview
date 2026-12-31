# TimeAtlas

[Open TimeAtlas](https://everyday-kit.github.io/TimeAtlas/) · [Migration / 迁移说明](MIGRATION.md) · [Astronomy](ASTRONOMY.md) · [Map data & license](GEOGRAPHY.md) · [Measurements](PERFORMANCE.md)

A standalone, bilingual world clock and meeting planner. The root URL opens the full app with the TimeAtlas icon, language and theme controls. No account, server API, remote font or analytics is required.

- Compare 112 cities, 25 regional clocks and 105 fixed UTC offsets. IANA rules come from the browser. The default group uses your browser location plus New York, London, Sydney, Tokyo and Hong Kong, skipping duplicates.
- Drag the ruler or use its keyboard controls, tap a clock’s time to set its local date and time or play through time at one step per second. A step is between one minute and one day. Now resumes real time.
- Select a clock’s name to open **City Details**. Choose **Change** to pick a replacement, then save in **City Details** to apply it. To remove a clock, swipe left or use **Delete** in its details and confirm. The home clock can be changed but cannot be deleted.
- Open **World Maps** between **Plan Meeting** and **Add Clock**. **Daylight** shows the subsolar point and city markers. **Time Zones** lets you select any mapped land region, inspect its civil time, difference from home and next detected offset change, and add a matching catalog clock. Switch layers without losing playback, zoom or selection. Pan with arrow keys, zoom with +/−, reset with Home and select the center with Enter.
- The 419 IANA regions use simplified modern boundaries, including on historical dates. Browser time-zone rules supply offsets even when cards use standard time. Empty ocean has no inferred time zone. Border hits are approximate. See [Geography](GEOGRAPHY.md) for the downloadable Open Database License data, derived from Timezone Boundary Builder and © OpenStreetMap contributors.
- Open **City Details → Holidays** for annual coverage, adjustments and named days off or working days shared across groups. Enable **Show Work Status** for the countdown. **Minimal Cards** and playback hide it. See [calendar sources and refresh](HOLIDAYS.md).
- Set working days, overnight hours, contact hours, days off and notes per group. Plan a meeting with a preferred time, optional alignment and nearby alternatives. A meeting must start at least 30 minutes in the future. Calendar exports use UTC.
- Open **Sun & Moon** from a city's sunrise, sunset or the home moon phase. The overview groups sunrise, sunset, twilight and photography times above the Moon section. Drag **Altitude** or **Sky Path** to preview the selected instant. Sky Path shows the visible arcs of both bodies with an optional seasonal comparison. **Annual Daylight** covers 1900–2100 and compares up to four locations. Select a date to inspect its daily chart. Use Time applies a preview only when the share permits it. Regional and fixed clocks have no observer.
- Keep private settings in a local schema-3 backup (schema 2 imports supported). Public shares use the versioned short `s` query with stable clock codes, display rules, optional instant and meeting metadata; legacy `atlas` JSON links remain readable. Shared sessions leave saved groups unchanged. Meeting titles and descriptions are public in the link.
- Device location is optional. Exact coordinates remain in memory. Location-based home mode can save a rounded review anchor locally. Settings, notes and contacts remain on the device unless exported.
- Wait for offline readiness before disconnecting. Select the footer version to check and apply updates or use Settings for manual activation. Package size is the sum of uncompressed cached bodies, excluding sw.js.

On the first connected visit, keep the page open until offline readiness is confirmed. You can then close it, disconnect and open any view for the first time. Browser storage eviction requires another connected repair. Location, clipboard and installation remain subject to platform support and permission.

## 中文使用说明

TimeAtlas 是中英文世界时钟和会议规划工具。默认组包括浏览器所在地、纽约、伦敦、悉尼、东京和香港，自动去重。支持 112 座城市、25 个区域时钟和 105 个固定偏移。

- 在「城市详情 → 节假日」查看年度假期、调休和数据来源。自定义休息日或工作日按城市跨组共享，点击「应用」后还需保存。设置中开启「显示工作状态」可查看倒计时，播放和极简卡片模式下隐藏。私人日历随设置备份，不进入公开分享。[数据来源与半年更新](HOLIDAYS.md)
- 点击卡片上的时间可设置当地日期和时间。拖动时间轴或播放时间后，点击「现在」恢复实时模式。按组设置工作日、跨夜时段和休假，选择会议时间并导出日历。
- 点击城市名或旁边的箭头打开「城市详情」。点击「修改」选择新时钟，回到详情页保存后生效。左滑卡片或在详情页点击「删除」，确认后即可从当前分组移除。当前城市可以修改，不能删除。
- 点击日出、日落或当前城市月相打开「日月详情」。太阳部分列出日出日落、三种晨昏和摄影时段，下方是月相、亮面比例和月升月落。在高度图、天空轨迹上拖动预览，可叠加二分二至的太阳轨迹。全年日照支持 1900–2100 年、民用晨昏和最多四地比较。选中日期可返回当天详情。锁定分享仅允许预览。
- 点击「会议规划」和「添加时钟」之间的「全球地图」按钮。在昼夜和时区之间切换时，保留时间、播放状态、城市和视野。选择陆地区域可查看当地时间、与主城市的时差、未来偏移变化和可添加的城市。使用方向键平移，+/− 缩放，Home 复位，Enter 选择中心点。
- 419 个时区以简化的现代边界展示，历史时差由浏览器的时区规则计算。边界附近的命中有误差，未覆盖的海域不推算时区。数据来源、授权和复现方法见[地理说明](GEOGRAPHY.md)。
- 首次联网请等待页面提示离线就绪。此后即使从未在线打开过，也能断网首次使用地图、天文图表和带二维码的 PNG 导出。点击页脚版本号可检查更新。浏览器清除存储后需联网恢复。定位、剪贴板和安装仍取决于系统支持和权限。
- 精确定位只保留在内存中。分享链接会公开其中的会议标题和描述，私人设置、备注和联系方式留在本机，除非主动导出。开发、测试和发布命令见下文，性能对比见[性能报告](PERFORMANCE.md)。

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

For full local regression use a production build. The optional argument must point to another release’s dist directory to exercise an actual version upgrade. A synthetic two-release update is always tested. Run the two live commands only against the corresponding deployed revision.

```sh
sh scripts/regression.sh ../reference/dist
python tests/browser/live.py
python tests/browser/distribution.py . https://everyday-kit.github.io/TimeAtlas/
```

## Architecture

src/main.ts owns the page lifetime. src/state/session.ts validates and hydrates the current group, selected instant and shared view. Pure domain modules handle civil time, schedules, public data and ephemeris calculations. src/data contains the catalog and deferred artwork queue. The offline land database lives in public/zones.bin. UI modules coordinate dialogs, card updates, city selection, sharing, meetings, the ruler and the sky. The worker has its own strict compilation target.

The [time controller](src/services/time-controller.ts) owns time commands and playback. The [render scheduler](src/services/render-scheduler.ts) refreshes interactive controls synchronously and shares one animation frame across visual subscribers. Sky and map use the [astronomy adapter](src/domain/astronomy.ts). The app wires independent settings, group, backup and profile controllers. The meeting chart owns its aggregate cache and exposes a reset for the planner. The Sun & Moon dialog, annual chart, map, time-zone layer and PNG/QR generator use versioned dynamic imports. The [annual service](src/services/annual-data.ts) shares cancellable jobs by observer, model and year. The map reuses one viewport for [sunlight](src/ui/sunlight.ts), pins, zone rendering and hit testing.

The first usable clocks precede the local ephemeris and selected artwork. [PWA coordination](src/services/pwa.ts) waits for selected artwork or a 1.5 s timeout before initialization. The [service worker](src/worker/sw.ts) installs the essential shell first, then fills the inventory in three low-priority lanes. Demand requests bypass queued work and share pending responses. Filling the cache executes no optional module. Updates fetch and verify the entire new release before switching. Interrupted preparation or missing entries trigger recovery without reporting false readiness.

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

### Duration Calculator / 时长计算器

Use the calendar-clock between Meeting and World Maps. Tap a time to make it an absolute local anchor, or its incoming duration to link it to the previous instant. Changing an anchor's city retains its wall time. A linked destination keeps elapsed minutes. Only the edited calculator draft changes. A day is 24 hours. Independent totals count overlaps, idle excludes the union of occupied intervals. Use the up/down controls to reorder. Only unchanged adjacent pairs keep their categories. Reset clears both calculator drafts.

点击时间设置当地绝对时刻，点击相邻时长建立相对关系。换城市时，绝对时间保留当地钟点，相对时间保留经过的分钟数。独立时段允许重叠，空闲时间按完整跨度减去实际占用时间计算。重置仅清除两种计算草稿。导入需先预览，确认后只替换对应模式。计算器按实际规则计算，覆盖期外使用设备的时区偏移。

**Readable v1 text.** Export the current mode, then edit that example. Import accepts either language. UTF-8 up to 512 KiB, up to 200 points, optional BOM, LF or CRLF and one optional final newline. Preserve case, indentation, blank lines, category headings and summary order. The header is `TimeAtlas · Continuous Timeline (v1)` or `TimeAtlas · Independent Intervals (v1)` (连续时间轴 or 独立时段). Separate header, blocks and summary by one empty line.

- Points use `DD-Mmm-YYYY HH:mm City [IANA/Zone]` in 24-hour local time with English month abbreviations. Fixed zones use e.g. `[UTC+05:45]`. Add ` {#city-id}` only for ambiguous catalog entries, then ` (UTC-04:00)` for repeated times. Optional names follow as ` · "name"`. Names and custom labels are JSON-quoted strings (escape quotes, backslashes and newlines as `\\"`, `\\\\` and `\\n`). Maximum 160 UTF-16 units per label.
- A continuous block starts with a point. Alternate an interval like `  ↓ Flight +9h00m` and another point. Categories are General, Flight, Layover, Transport, Waiting, Rest and `Custom "label"` (普通时段、航班、转机、交通、等待、休息、自定义 "名称"). Independent blocks have four lines each, beginning with `#1 Flight`, then start, `  ↓ +9h00m`, end. Number consecutively.
- The plus sign makes an elapsed input authoritative. Without it the endpoint is absolute. Durations use d/h/m (天/时/分), omit zero days and hours, space-pad hours after days, always write two minute digits. End continuous text with Total (总耗时) and one subtotal per category in first-use order. Independent summaries use Total, Overall span and Idle time (累计时长、完整跨度、空闲时间). Use `: ` in English and `：` in Chinese. Import checks syntax and recalculates unsigned durations, linked timestamps and summaries before confirmation.

### Clock Changes / 时钟变更

Open World Maps → Clock Changes. Outlines flag changes in the next 14 days relative to the selected instant. Card alerts still use today. Expand the UTC-year calendar to filter by group, region and direction or download the filtered events as an .ics file. Time Difference Forecast compares each city with Home at the same instant, including constant differences. Expand a city for exact changes. The vertical marker follows the selected instant. Open City Details → Clock Changes for individual rules.

全球地图 → 时钟变更。描边以所选时间为起点，标出未来 14 天内调钟的区域。年度日历可按分组、地区或方向筛选并导出 .ics。时差变化预测以当前城市为基准，按分组顺序列出所有城市，正数表示领先。点击单行查看变更明细。年度图表使用 UTC 年，时间线上的竖线标记所选时刻。城市详情也可展开查看年度规则。离线预测基于已发布规则，未来可能调整。
