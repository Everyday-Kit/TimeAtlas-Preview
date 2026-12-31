"""Compare a checked-out source tree with a previous release's public/holidays."""
from collections import Counter
import json
from pathlib import Path
import sys

def load(root):
    files = {p.stem: json.loads(p.read_text()) for p in Path(root).glob("*.json")}
    index = files.pop("index")
    return index, files

previous = load(sys.argv[1])
current = load("public/holidays")
assert previous[0].keys() == current[0].keys()
grades = ["confirmed", "verified", "rules", "partial", "unknown"]

def totals(snapshot, year, cities):
    index, files = snapshot
    keys = index.values() if cities else files
    counts = Counter(files[k]["years"][year]["quality"] for k in keys)
    assert counts.keys() <= set(grades)
    return " / ".join(str(counts[k]) for k in grades)

def dates(data, year):
    return {key: data["labels"][i] for key, i in data["years"][year]["days"].items()}

print("# Coverage change since 9399473\n")
print("Each cell lists confirmed / verified / rules / partial / unknown. "
      "Areas include the two UK test fixtures. The extra area is PT-20.\n")
print("| Year | Cities before | Cities after | Areas before | Areas after |")
print("| --- | --- | --- | --- | --- |")
changes = {}
for year in sorted(current[1]["CN"]["years"]):
    print("|", year, "|", " | ".join(totals(s, year, cities)
          for cities in (True, False) for s in (previous, current)), "|")
    for city, area in current[0].items():
        before, after = [d[i[city]] for i, d in (previous, current)]
        a, b = dates(before, year), dates(after, year)
        if before["years"][year]["quality"] == "confirmed":
            # Earlier additions can legitimately renumber the shared dictionary.
            assert a == b, (area, year)
            for field in ("quality", "source", "supplement"):
                assert before["years"][year].get(field) == after["years"][year].get(field)
        for key in sorted(a.keys() | b.keys()):
            if a.get(key) != b.get(key):
                pair = tuple(row[2] if row else "unlisted" for row in [a.get(key), b.get(key)])
                changes.setdefault((area, *pair), set()).add(key)

print("\n## Record changes by area\n")
print("Unlisted dates use the configured schedule. Same-kind changes revise estimate flags or add a coincident regional observance. "
      "CN affects all six mainland cities. See the [review](calendar-review.md) for evidence and scope.\n")
for (area, left, right), keys in sorted(changes.items()):
    print(f"- {area} {left} → {right} ({len(keys)}) — " + ", ".join(sorted(keys)))
