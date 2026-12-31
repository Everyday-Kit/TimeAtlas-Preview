# Local work calendars

TimeAtlas maps the 112 catalogue IDs to jurisdictions in [holiday-areas.txt](scripts/holiday-areas.txt). Browser or location detection uses the selected catalogue city. No rules are inferred from translated names, UTC offsets, regional clocks or raw GPS. Scotland and Wales are separate data fixtures for UK comparisons. London uses England. Generic clocks can still use their saved weekly schedule and legacy extra rest dates.

## What the data means

- [python-holidays](https://github.com/vacanza/holidays) 0.111 supplies public holidays only, including subdivisions, substitutes and explicit weekend workdays. See the bundled [license](public/holidays/LICENSE.txt) and [contributors](public/holidays/CONTRIBUTORS.txt). Its public category, weekend workdays and available English and Chinese translations fit the offline generator. [date-holidays](https://github.com/commenthol/date-holidays) also supports regional rules and substitutes. We use one source to avoid conflicting holiday classifications and keep both libraries out of the browser.
- See the [jurisdiction review, primary evidence and external comparison workflow](docs/calendar-review.md), [comparison summary](docs/calendar-comparison.tsv) and [annual counts and date changes](docs/calendar-changes.md). Scope is the public calendar, with the stated local conventions. Government, employer, municipality, bank and exchange schedules may differ. No universal holiday is assumed.

### Annual confidence and local dates

| Annual grade | Meaning |
| --- | --- |
| Confirmed | A complete annual table checked against an official publication for the stated scope, including work overrides. Specific dates can still await a decision. |
| Verified | Applicable law and corroborating evidence support this year's rules or a documented full-year suspension. |
| Rules | The pinned public rules yield records. Annual applicability has not been independently established. |
| Partial | An explicit jurisdiction/year limitation or only part of a year verified. Missing records cannot establish a working day. |
| Unknown | No usable records or bounded evidence, including years outside 2020–35. |

The generator reads [evidence](scripts/holiday-evidence.json) and [targeted corrections](scripts/holiday-corrections.json). A full announcement supersedes upstream and must never be patched. Check the original name before removing or replacing a date. A scope reference provides context only. A checked date or fixed statutory date can be reliable in a partial calendar. An observed flag describes the type of date. An estimate flag on any component takes priority over annual confidence. Suspension bounds apply only to complete civil dates. The weekly schedule still determines availability in that interval.

Manual entries and legacy rest dates win. Disabled sources are ignored. Unlisted dates in limited calendars fall back to the weekly schedule. Cards show a hollow dot for unresolved dates and an ellipsis only while loading. Titles and accessible labels disclose estimates. Unknown and tentative dates stop countdowns. Rule projections use ≈. Meeting warnings account for the local dates actually consulted, including an overnight shift's start. Personal data stays local.

### Release migration

Source dates remain ISO. Version 1 batches omit the redundant year from each date key and retain labelVersion 2. Default datasets stay independently addressable. The shared decoder expands only a requested region. Verification compares every expanded record to the generator output. The loader rejects stale batch shapes and mismatched areas. Full versioned worker inventories isolate upgrades. Backups, links, exports and private calendars require no conversion.

## Reviewing names

The generator selects the complete announcement or public calendar before translating. It requests en_US, records the source language in the inventory and retains the upstream Chinese if supplied. Names in the source disclosure are verbatim input to normalization, including the curated announcement table. They may differ from statutory wording. Annual links identify legal or notice evidence. Scoped corrections are identified separately.

1. Inspect the inventory by jurisdiction, source, dates, language, compound parts, substitution dates, estimates and unresolved keys. Check unfamiliar names against local notices and the pinned country module. Review new appearances of ambiguous names even when another region already uses the same spelling. Avoid guesses for generic closures. The explicit GENERIC list in [holiday_names.py](scripts/holiday_names.py) is included in the inventory.
2. In [holiday-names.tsv](scripts/holiday-names.tsv) enter an exact English source key and Simplified Chinese name. Optional fields provide an English Title Case correction, then both card abbreviations. A second field beginning with = points to an equivalent canonical key. Unknown keys fail generation. Never edit generated JSON or use an online translator in the app.
3. Apply local exceptions by subdivision, then country, with a month/day match before a general match. For example, Hungary commemorates [different revolutions](https://maszkat.mfa.gov.hu/en/fact-sheet-about-hungary) under the same source key. Check local names such as [Sham El-Nessim](https://sis.gov.eg/en/egypt/society/days-and-occasions/sham-al-nasseim/), [Singapore religious holidays](https://www.mom.gov.sg/newsroom/press-releases/2025/0616-public-holidays-for-2026), [UK bank holidays](https://www.gov.uk/bank-holidays) and [Scotland’s football holiday](https://www.gov.scot/news/world-cup-bank-holiday-confirmed/).
4. Split the English source on semicolons and translate each event independently. The Chinese source may be sorted differently. Preserve substitutes, estimates and named weekdays. The HK [statutory notice](https://www.labour.gov.hk/eng/news/latest_holidays2027.htm) explains Sunday replacements for the fourth lunar new year day and second day after Mid-Autumn. Madrid uses the upstream Monday observance rule. Korean alternative holidays are observed while temporary holidays remain public. Japanese substitute holidays have no inferred parent. A substituted day off retains its original source date and is never a working day.

### Offline format

Dataset labelVersion 2 retains the first three tuple positions [English, Chinese, kind]. The optional fourth object stores en when original English differs, zh when original Chinese exists, and short for paired card abbreviations. For compounds and estimates, flags in source order mean p ordinary, o observed, e estimated, b both. A date with any observed component is observed once. A qualifier belongs only to its component and has no bearing on annual confidence. Identical English text doubles as the source, including lowercase parenthetical qualifiers. Only identical label references with the same effective override can form a consecutive range. The worker versions all packed files together and the loader checks area and labelVersion. User backups, public links and PNG exclusions are unchanged.

### Review of the December 2026 migration

Against 04562db, 2,153 input labels contained 1,933 Chinese gaps. All 23,319 dates now have paired display names. The 2,154 output labels distinguish the two Hungarian anniversaries. The [67 classification changes](holiday-classification-2026-12.tsv) leave every date, work/rest effect, source and annual quality unchanged. This review covers naming and classification only. It does not revalidate each jurisdiction’s legislation.

The inventory found 551 reviewed keys, including 11 generic keys and zero unresolved names. The migration compared both a five-day and a custom four-day schedule across all listed dates. Work status and countdown matched on all 46,638 comparisons. A sample of 1,513 meeting windows in 2027 also matched. Chromium tests covered the upgrade from 261231-187 to 261231-189, a cold offline restart with the server stopped, private overrides, playback and bilingual cards. The narrow-screen check caught secondary status boxes collapsing to zero width under inline-size containment. They now use the available column width.

| Build metric (raw / gzip bytes) | 261231-187 | 261231-189 |
| --- | ---: | ---: |
| Calendar source files | 526,111 / 129,696 | 593,792 / 161,214 |
| Packed calendars | 527,920 / 98,627 | 595,612 / 119,027 |
| Entry JavaScript | 176,405 / 67,080 | 176,780 / 67,256 |
| Six-city initial load (five requests, single local sample) | 410,416 / 212,634 | 410,784 / 212,786 |
| Offline inventory | 1,922,545 / 901,737 | 1,990,795 / 922,355 |

## Work and privacy

Each city has one private calendar above the group level. Named inclusive ranges override legacy extra rest dates, official working days, public holidays and configured weekdays, in that order. Opposite private ranges must be resolved before saving. Same-type records stay editable. Existing hours and weekdays stay per group. Configured weekdays override regional defaults. Examples include Friday–Saturday in Riyadh and the change in Dubai in 2022. An overnight shift belongs to its starting date, but an explicit day off or holiday stops it at midnight. Forced work still uses the configured window. The countdown walks local dates and hides on unresolved dates or after the search limit of 3,660 dates. Adjusted working days can interrupt a run of days off.

City Details keeps edits in memory until Save. The year is local to the selected city. Date jumps ask to save and select local noon. The Clock Changes chart always uses actual civil rules. Meeting suggestions exclude days off unless allowed for this query, and private leave stays excluded. The preferred preview remains inspectable. Schema 3 backups include calendars and private profiles. Importing schema 2 preserves existing city calendars. Removing a card or changing official data leaves its private calendar intact. Public shares, QR, PNG and meeting calendar files exclude private calendars.

## June and December refresh

Run from the repository root every June and December and when announcements change.

```sh
python3 -m venv /tmp/timeatlas-calendar
. /tmp/timeatlas-calendar/bin/activate
python -m pip install -r scripts/holiday-requirements.txt
python scripts/test_holiday_names.py
python scripts/holidays_build.py --inventory /tmp/timeatlas-holidays.json
python scripts/holidays_build.py --write
python scripts/holidays_build.py --check
npm ci
npm run check
npm test
npm run build
```

For display-only edits run the dry run and write with `--names-only` after reviewing the inventory. This mode checks every original name, date, work/rest effect, city mapping, coverage grade and source before allowing a confirmed label change. Run the ordinary `--check` afterwards. Check the regenerated files, packed size and both locales offline. Keep genuine corrections in a separate review.

Review upstream releases and pins together, update UPDATED and extend LAST only with evidence. Re-run the linked comparison workflow. Check missing years, limitation ranges, approved dates, links, and all verified grades against current evidence. Keep each reviewed authority, effective scope and reason in the ledger. Review June and December updates manually, plus corrections when announced. To confirm a jurisdiction-year, enter a full annual source URL, inclusive MMDD periods with names, optional observed dates and an explicit work list. Use the dry run to review dates, provenance, warnings and sizes. The generator refuses lost confirmations and contradictions. For a verified correction to a confirmed year, review the diff with --correct-confirmed before adding --write. Commit generator, sources and output together. Build with full git history after committing to derive the version, rewrite URLs and verify the complete cache. Check Pages and offline readiness after publishing.

### Reproduce release checks

From the root, substitute the intended baseline commit for future reviews. Supply a previous dist directory to storage.py when checking a real upgrade. Set CHROMIUM to the installed browser path if necessary.

```sh
D=$(mktemp -d)
git archive 9399473 public/holidays | tar -x -C "$D"
python scripts/calendar-changes.py "$D/public/holidays"
TIMEATLAS_SMOKE_ONLY=1 python tests/browser/interaction.py
python tests/browser/tab_order.py .
python tests/browser/coverage.py .
python tests/browser/calendars.py .
python tests/browser/storage.py . "$OLD_DIST"
python tests/browser/distribution.py .
python tests/browser/live.py
```
