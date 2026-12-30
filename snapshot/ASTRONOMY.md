# TimeAtlas astronomy

The physical catalog uses [GeoNames](https://www.geonames.org/about.html) WGS84 coordinates under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), matched to existing clock IDs, rounded to at most five decimal places. See tests/fixtures/geonames.json for record IDs. Data from geonamescache 3.0.2 cities500 and GeoNames NZ, AU and KI extracts. Island reference settlements include Waitangi (Chatham), London Village (Kiritimati), Taiohae (Marquesas), Lord Howe and Vila dos Remédios. A reference city is not an inferred GPS fix. Regional zones and fixed offsets have no coordinates.

The unmodified browser build of [astronomy-engine 2.1.19](https://www.npmjs.com/package/astronomy-engine/v/2.1.19) is bundled with its MIT notice in public/vendor. It adds 116424 bytes (about 46.7 kB gzip), loaded after the first clock paint. Its planetary and lunar series yield apparent equatorial coordinates of date with topocentric parallax. Altitudes are geometric unless marked apparent, azimuth runs clockwise from north. Standard sea-level solar center crossings at −0.833° and civil twilight at −6° use no additional refraction. Visibility estimates cannot account for atmosphere, weather, elevation or terrain. Phase is the geocentric ecliptic longitude difference, 0° new, 90° first quarter, 180° full. Illuminated fraction comes from Sun–Moon–Earth geometry.

Supported local dates are 1900–2100 with small UTC margins for date-line offsets. Local boundaries use the browser's IANA rules even for standard-time-only clock displays. Dates with no local instants are rejected. Daylight is the sum of lit intervals clipped to the actual day, including partial days and repeated crossings. Missing events are null. Always above/below are reported separately. Model and observer caches are in-memory only.

## Independent regression

Run tests/fixtures/reference.py with the versions in its header to regenerate the fixtures. Skyfield uses built-in timescale data and JPL DE421, without external Earth orientation updates. Run npm test from the repository root. The 26 site/date cases include both solstices, equinoxes, fractional offset transitions, leap day, opposite sides of the date line and Arctic and Antarctic sites. This sample measures model agreement, not observed accuracy.

SunCalc 1.9.0 getMoonIllumination sampled at the same instants missed by up to 1.180 percentage points and 2.170° (phase × 360), exceeding 1 point and 1°. Its direct getTimes call also returned an adjacent date in the sample. For the bundled adapter the maximum rise/set differences were 0.138 seconds at latitudes up to 60° and 0.450 seconds above 60° (target 120 seconds), phase 0.00556°, illumination 0.00319 percentage points, horizontal coordinates 0.00262°. Grazing events can be much more sensitive to the observer and horizon model.

## Sky rendering

Cards near the viewport use the exact selected UTC instant on the next animation frame. The browser calculates exact positions on the main thread. Solar eastward component scaled by latitude gives the sign of rising versus setting and smoothly blends around transit. OKLab interpolates night (−12°), twilight (halfway at −6°), dawn/dusk (0°), and day (+6°). Foreground polarity switches where needed for contrast. Geographic samples bypass the clock-hour CSS transition to avoid lag during scrubbing.

The artwork is a decorative projection, never a compass. In a 360 × 105 SVG the center is x = 180 − (142 for Sun, 92 for Moon) sin(azimuth) cos(apparent altitude), y = 40 − 27 sin(max(0, apparent altitude)). Buildings mask objects. Apparent center altitude fades across −0.3° to +0.9° without a rise/set event dependency. Starlight fades between −12° and −3°. A daytime moon is possible. The separate disk stays available even below the horizon. It rotates the bright side toward the projected Sun in the Moon's local tangent plane with increasing azimuth to the right and zenith up. Without an observer, waxing is right-lit and waning left-lit.

## Daily altitude

The real civil day is sampled every five UTC minutes plus its end. The chart spans −90° to +90° with the geometric horizon at zero. A 16-entry LRU separates these series from the live cache. The cursor recomputes exact topocentric angles for the selected minute. UTC offsets distinguish repeated wall times. The selection stays in the dialog until Use Time. Locked shares allow preview only. Without coordinates the chart and local crossings stay hidden.

## World daylight

The map uses an equirectangular projection. Astronomy Engine supplies the apparent geocentric equatorial position of the Sun and sidereal time. The surface normal dotted with the solar direction gives the sine of geometric solar altitude, including polar day and night without a special case. The bright horizon marks 0°. The gradient includes civil, nautical and astronomical twilight down to −6°, −12° and −18°. Apparent rise and set on the cards include atmospheric and disk corrections, so they can differ near the boundary.

Map time is rounded down to the minute. Selecting a geographic clock displays its reference location, local time and UTC offset. The selector also works for overlapping markers. Region aliases and fixed offsets have no unique point. Closing the map removes the frame subscription and releases its raster.

Land outlines come from [Natural Earth](https://www.naturalearthdata.com/) via [world-atlas 2.0.2](https://github.com/topojson/world-atlas) land-110m, simplified to tenths of a degree for display. See [license](public/world-atlas-LICENSE.txt). These are illustrative coastlines. No map tiles or location data are sent to a map provider.
