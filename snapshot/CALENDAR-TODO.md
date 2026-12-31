# TimeAtlas — Date & Time Picker TODO

Status: Approved design; implementation pending.
Scope: A reusable, compact date/time picker. Follow AGENTS.md. Do not add tabs, a timezone selector, or unrelated calendar/holiday features.

## Approved Wireframe

```text
┌─────────────────────────────────────┐
│ 选择日期与时间                    × │
├─────────────────────────────────────┤
│  ‹       [2026 年 ▾] [12 月 ▾]    › │
│                                     │
│  一    二    三    四    五    六    日 │
│  30    1     2     3     4     5     6 │
│   7    8     9    10    11    12    13 │
│  14   15    16    17    18    19    20 │
│  21   22    23    24    25    26    27 │
│  28   29    30   [31]    1     2     3 │
├─────────────────────────────────────┤
│      ‹ [ 14 ] ›  :  ‹ [ 30 ] ›     │
│                                     │
│ [-1天][-1时][-15分][+15分][+1时][+1天] │
├─────────────────────────────────────┤
│ [现在]                 [取消] [确定] │
└─────────────────────────────────────┘
```

Adjacent-month dates are muted; selected date uses the shared deep-blue primary style. The wireframe specifies arrangement, not exact dimensions.

## P0 — Audit and Shared Component
- [ ] Inspect all existing date/time entry points, native inputs, modal conventions, timezone conversion helpers and validation. Identify compatible consumers (city clock editing, meeting planner, duration calculator and other date/time editors); preserve each consumer's semantics and constraints.
- [ ] Implement one reusable TypeScript date/time picker with isolated draft state, explicit timezone/reference context and existing shared formatters/domain helpers. Avoid duplicate calendar arithmetic and additional dependencies unless justified.
- [ ] Keep the host's timezone implicit; no independent timezone selector. Preserve the application's existing DST simulation settings and real-zone semantics as appropriate to the caller.
- [ ] Open at the caller's current selected value. Confirm commits the validated draft once; Cancel, close and Escape discard changes. Return focus to the invoking control. Do not change the main clock, playback or other state while editing unless the host already explicitly requires preview.

## P1 — Calendar UI
- [ ] Single panel: calendar header, calendar grid, time inputs, one row of relative adjustments, fixed footer. No tabs or secondary modes.
- [ ] Year and month independently selectable using dropdown controls; year also supports direct numeric entry with validation. Month has 12 options. Provide previous/next month arrows, including year rollover.
- [ ] Render a Monday-first seven-column calendar, muted adjacent-month days, selected date and accessible indication of today. Allow adjacent-month date selection and update displayed month accordingly.
- [ ] Calendar month/year navigation changes the visible month; keep the chosen date distinct until a day is selected, or clearly synchronize selection using a documented valid-day clamping policy. Explicit month/year edits must never produce invalid dates (e.g. February 31).
- [ ] Selecting a date preserves the chosen hour/minute. Support leap years, month/year boundaries, and stable grid geometry without unnecessary layout shifts.

## P2 — Fast Time Entry
- [ ] Display two directly editable numeric fields (hour and minute) separated by a colon; each has left decrement and right increment arrows.
- [ ] Hour arrows adjust one hour; minute arrows adjust one minute. Support press-and-hold repeat with acceleration, stopping on release, pointer cancellation, blur or dialog closure. Avoid duplicate click/repeat changes.
- [ ] Use numeric keyboard hints on mobile, zero-pad settled values, permit intermediate typing states and validate before confirmation. Do not silently reinterpret invalid input.
- [ ] Use 24-hour input (00–23 and 00–59) for this approved picker layout; keep surrounding application displays compliant with the user's existing 12/24-hour preference. Document this intentional input convention.
- [ ] Single row of six buttons in this order: −1 Day, −1h, −15m, +15m, +1h, +1 Day; Chinese: −1天, −1时, −15分, +15分, +1时, +1天. Each action uses the current draft, supports repeated presses and synchronizes calendar/time fields.
- [ ] Hour/minute changes represent elapsed time; day shortcuts represent calendar-relative local days, preserving local clock time when valid. Handle day/month/year rollover; explicitly resolve skipped/repeated local times at DST transitions with existing tested rules or a clear user-facing resolution. Never assume every local day is 24 hours.
- [ ] Now / 现在 resets the draft to the current instant in the host timezone (minute precision); it does not commit automatically.
- [ ] Keyboard support: Tab navigation, arrow-key adjustments in relevant controls, Enter to confirm when not interacting with an open dropdown, Escape to dismiss. Include accessible names for increment/decrement and calendar navigation.

## P3 — Styling and Integration
- [ ] Use existing dialog structure, shared CSS tokens, consistent SVG chevrons, tabular numerals, deep-blue selected states and light/dark theme semantics. Use AGENTS.md sizing: small quick controls, normal paired controls, footer actions at the footer token; avoid ad hoc button heights.
- [ ] Footer: Now left aligned; Cancel and Confirm right aligned. Keep footer fixed and body scrollable as necessary. Preserve keyboard focus, avoid background scroll and avoid auto-opening the mobile keyboard.
- [ ] Support 320–430px mobile layouts and desktop. Keep six shortcuts on one row without clipping, overlapping hit areas or page zoom; use compact localized labels and appropriate hit areas. Preserve the hour/minute arrows on each side.
- [ ] Provide Chinese and English localization; English titles/labels follow Title Case where applicable. Check contrast, keyboard access, focus styles, touch behavior, and existing browser-specific date input issues.
- [ ] Replace compatible existing date/time controls incrementally with the shared component. Do not replace date-only or time-only controls unnecessarily. Preserve public/export formats, existing state contracts, and offline-first behavior. Avoid new network requests.

## P4 — Focused Verification and Release
- [ ] Unit tests: leap years, month-end/year boundaries, 23:59 + 1 minute, 00:00 − 1 minute, hour rollover, repeated relative adjustments, invalid typed values, DST gap/overlap, calendar-day vs elapsed-time differences, confirmation/cancellation.
- [ ] Targeted browser smoke tests: mobile and desktop layouts, Chinese/English, light/dark, direct numeric entry, dropdowns, long press, keyboard, date selection, host integration and reopening. Check Safari and Chrome where available; report untested platforms honestly.
- [ ] Run type checks, relevant unit tests, build, version/resource hash checks and basic offline smoke checks. Use the standard quick-release workflow, not an exhaustive suite unless requested or necessary for a material regression.
- [ ] If application code changes, increment the version and synchronize Service Worker cache inventory/version using the existing mechanism. Verify GitHub Pages deployment when possible.
- [ ] Track multi-stage progress in PROGRESS.md (or a dedicated CALENDAR-PROGRESS.md if concurrent work requires isolation), commit coherent stages, and record blockers. Remove completed tasks only after verification; do not disturb other TODO files.

## Acceptance Example

- Starting at 31 Dec 2026 14:30 in the host timezone, +15m produces 14:45; +1 Day selects 1 Jan 2027 14:45.
- Starting at 31 Dec 2026 23:59 in a non-transition timezone, minute increment selects 1 Jan 2027 00:00.
- Selecting a date then cancelling does not modify the host's original value.
- The same component can be reused by compatible callers without adding a timezone selector, secondary tabs, duplicated date logic, or network dependencies.
