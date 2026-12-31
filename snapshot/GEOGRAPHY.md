# World map data and maintenance

## Data notice

[Download the derived database](public/zones.bin) · [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) · [OpenStreetMap copyright](https://www.openstreetmap.org/copyright)

The time-zone database contains information from [Timezone Boundary Builder](https://github.com/evansiroky/timezone-boundary-builder), © OpenStreetMap contributors and the boundary contributors. The derived database is available under the Open Database License 1.0. This notice applies to the database independently of the application code license. Retain the attribution, license and database access when redistributing. The map includes a data download and attribution. The repository provides the complete binary, decoder and transformation script. The daylight coastline has separate World Atlas attribution in public/world-atlas-LICENSE.txt.

Pinned [2026f timezones.geojson.zip](https://github.com/evansiroky/timezone-boundary-builder/releases/download/2026f/timezones.geojson.zip), full historical ID distinctions, land variant. SHA-256 of the input zip is `2d160501c844d382233f30b0cd0db2533fe17f93a118a3d38959fe73e3ac20c3`. Its 172,662,670-byte combined.json contains 7,757,906 vertices. The now-only and since-1970 merges would remove useful IDs. No automatic ocean zones or date-line overlay. Some source polygons include coastal waters. A point outside the polygon inventory remains unassigned.

## Regeneration

Use a separate build environment with Node 24 and Python 3.12 on Linux. In the project root run the following after installing mapshaper 0.8.39 on PATH. Allow at least 6 GB of memory. These packages are for regeneration only.

```sh
python -m pip install numpy==2.3.5 shapely==2.1.2 ijson==3.4.0.post0
curl -fLO https://github.com/evansiroky/timezone-boundary-builder/releases/download/2026f/timezones.geojson.zip
python scripts/zones.py timezones.geojson.zip --compare
sha256sum public/zones.bin
npm test
```

Omit --compare to generate only the release database. Expected SHA-256 is `25684087f30857fb623cd5790a5669fce62fd8376fa7f9cbe857aa9575abf0b8`. On a source change review ID churn, counts, aliases, intersections, license, geographical checks and the byte budgets before replacing the pin. Run without Python optimization so assertions are active.

All polygons share topology during planar Douglas–Peucker simplification. Split multipart features before preserving shapes. Supply duplicate interior rings as temporary shapes to protect holes, then discard them. Without that step nine holes disappeared. Use 0.035° generally and 0.001° for the small regions named in the script, including Macau and Monaco. Rounding to 0.0001° collapsed a Hong Kong component, and 0.00001° caused a Brussels self-intersection. Retain microdegrees. Validate every quantized polygon with GEOS. Retain the source's 419 IDs, 1,217 polygon parts and 306 holes. Mapshaper reports three existing intersections in the layer. Individual polygon validity does not guarantee a gap-free legal partition.

| Candidate | Raw bytes | gzip (Python level 6) | Sample p95 / maximum, degrees |
| --- | ---: | ---: | ---: |
| 0.018° | 537603 | 488654 | 0.01251 / 0.01797 |
| 0.035°, locally refined | 320164 | 297724 | 0.02366 / 0.03499 |
| 0.060° | 210083 | 197415 | 0.04070 / 0.05990 |

Errors measure the nearest output segment of the same ID for every 75th original vertex per feature, 103,661 points in total. One-way sampled errors cannot certify every border. On a 1,440-pixel raster the middle candidate's sampled maximum corresponds to 0.14 pixels at 1× or 1.12 at the capped 8× zoom. The coarse candidate sacrifices detail and the fine one exceeds the transfer target. Regression tests cover all 112 catalog centers, enclaves, opposite sides of a boundary, Fiji across ±180°, fractional offsets and open ocean.

## Runtime contract

TZ1 begins with three ASCII magic bytes, then scale and zone count. Integers are unsigned base-128 varints. Each zone has a byte-length-prefixed ASCII name, polygon count and polygons. Each polygon contains a ring count and rings, exterior first. A ring stores point count followed by alternating zigzag-delta longitude and latitude from (0,0). Closing edges are implicit. The decoder builds 10° buckets and per-polygon bounds, followed by even-odd containment. At overlaps the last painted hit is selected. This is an illustrative map, unsuitable for legal or property decisions.

The same wrapped equirectangular viewport positions raster sunlight, vector paths and city pins. Arrow keys pan, +/- zoom, Home resets and Enter selects the center. Touch scroll remains available vertically at 1×. Boundaries represent modern geography at every date. Browser Intl supplies the actual civil rules for the selected instant, separately from optional card standard time. Historical coverage depends on the browser's tzdb, with minute-resolution offsets. Unsupported IDs have no inferred offset. To avoid repainting, cache offsets per UTC day, re-evaluating IDs whose endpoint offsets differ. This assumes no two offset reversals within one UTC date. The selected-zone change search scans 370 days at six-hour intervals, then bisects to a minute. The map is independent of device coordinates.

At 1× and 2× the zone layer reuses one backing canvas keyed by effective offset set and raster width. At the maximum 2× raster (2,880 × 1,440), a four-byte pixel buffer takes about 15.8 MiB before browser overhead. Higher zoom redraws only intersecting paths at viewport resolution. The highlight is painted separately. Closing releases the backing canvas, paths, index and frame subscription. Browser JS heap metrics exclude most of this graphics memory.

## Clock rules

Clock Changes and Duration use the public-domain IANA 2026f rules for 2021–2031, plus a day at each end for local projections. Predictions reflect published rules only. The ordinary clock, meeting scheduler, alert and Time Zones map still use device Intl and retain their DST-off simulation where applicable. Different device data may disagree. Never infer DST from an offset direction. The lazy civil module shares 85 transition sequences and a canonical/alias table (26,750 bytes of JSON). Even codes mean standard time, odd mean TZif DST, including negative DST. UTC minutes start at the padded lower bound.

To refresh, install tzdata==2026.6 with CPython 3.11, run `python scripts/civil.py`, then check tests and build. For a new release, pin the new wheel, adjust coverage in the generator, regenerate and review transitions and size. The generator reads CPython's TZif parser and POSIX tails. No Python dependency at runtime.
