"""Review the actual selected upstream/notice records before presentation."""

from collections import Counter
import json
from holiday_names import component, GENERIC, NAMES


class Inventory:
    def __init__(self):
        self.labels = {}
        self.keys = set()
        self.unresolved = set()
        self.coverage = Counter()

    def record(self, area, iso, source, language):
        raw, original, kind = source
        entry = self.labels.setdefault(
            (area, source), dict(area=area, source=source, languages=[], dates=[], components=[])
        )
        if language not in entry["languages"]:
            entry["languages"].append(language)
        entry["dates"].append(iso)
        if entry["components"]:
            return
        for text in raw.split("; "):
            key, observed, estimated = component(area, iso, text, kind == "observed")
            self.keys.add(key)
            if key not in NAMES:
                self.unresolved.add((area, text))
            entry["components"].append(
                dict(
                    raw=text,
                    key=key,
                    observed=observed,
                    estimated=estimated,
                    generic=key in GENERIC,
                    mapped=key in NAMES,
                )
            )

    def finish(self, path):
        rows = list(self.labels.values())
        missing = [r for r in rows if not r["source"][1]]
        summary = dict(
            areas=len({r["area"] for r in rows}),
            quality=self.coverage,
            labels=len(rows),
            uniqueSources=len({r["source"][0] for r in rows}),
            rawParts=len({p["raw"] for r in rows for p in r["components"]}),
            keys=len(self.keys),
            dates=sum(len(r["dates"]) for r in rows),
            missingSourceZh=len(missing),
            datesWithoutSourceZh=sum(len(r["dates"]) for r in missing),
            compound=sum(len(r["components"]) > 1 for r in rows),
            estimated=sum(any(p["estimated"] for p in r["components"]) for r in rows),
            substitutions=sum("substituted from" in r["source"][0] for r in rows),
            generic=sorted(self.keys & GENERIC),
            unresolved=sorted(self.unresolved),
        )
        print(json.dumps(summary, ensure_ascii=False))
        if path:
            path.write_text(
                json.dumps(dict(summary=summary, labels=rows), ensure_ascii=False, indent=2) + "\n"
            )
        if self.unresolved:
            raise ValueError("Unreviewed holiday names: " + repr(sorted(self.unresolved)))
