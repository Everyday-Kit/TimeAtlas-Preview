"""CPython 3.11+, pip install tzdata==2026.6. Offline public-domain IANA input."""
from datetime import datetime, timezone
from importlib.resources import files
from zoneinfo._zoneinfo import ZoneInfo
import tzdata
import json
from pathlib import Path

root = files("tzdata.zoneinfo")
links = {}
for line in root.joinpath("tzdata.zi").read_text().splitlines():
    if line.startswith("L "):
        _, target, alias = line.split()
        links[alias] = target
first, last = 2021, 2031
start = int(datetime(first,1,1,tzinfo=timezone.utc).timestamp())-86400
end = int(datetime(last+1,1,1,tzinfo=timezone.utc).timestamp())+86400
series, zones = [], {}
for name in sorted(files("tzdata").joinpath("zones").read_text().splitlines()):
    if name in links or name == 'Factory':
        continue
    with root.joinpath(name).open("rb") as f:
        z = ZoneInfo.from_file(f)
    # TZif explicit boundaries plus extrapolated POSIX tail. Sample the
    # zone at the exact transition, including Ireland's negative DST.
    times = {start, *(t for t in z._trans_utc if start < t < end)}
    tail = z._tz_after
    if hasattr(tail,"transitions"):
        for year in range(first-1,last+2):
            for wall, before in zip(tail.transitions(year), (tail.std, tail.dst)):
                at = int(wall-before.utcoff.total_seconds())
                if start < at < end and (not z._trans_utc or at>z._trans_utc[-1]):
                    times.add(at)
    rows = []
    for t in sorted(times):
        local = datetime.fromtimestamp(t,z)
        code = int(local.utcoffset().total_seconds()/60)*2 + bool(local.dst())
        if not rows or code != rows[-1]:
            assert t%60 == 0
            rows.extend([(t-start)//60,code])
    if rows not in series:
        series.append(rows)
    zones[name] = series.index(rows)
data = dict(version=tzdata.IANA_VERSION,first=first,last=last,start=start*1000,end=end*1000,zones=zones,links=links,series=series)
out = Path("src/data/civil.json")
out.write_text(json.dumps(data,separators=(',',':'))+'\n')
print(len(zones),len(links),len(series),out.stat().st_size)
