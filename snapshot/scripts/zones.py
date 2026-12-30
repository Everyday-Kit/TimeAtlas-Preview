"""Generate a compact derivative database. See GEOGRAPHY.md for provenance and reproduction."""

import gzip, hashlib, json, os, subprocess, sys, tempfile, zipfile
from pathlib import Path
from collections import defaultdict
from shapely.geometry import Polygon
from shapely.validation import explain_validity


def protect(source):
    import ijson

    holes = []
    with open(source, "rb") as fp:
        for f in ijson.items(fp, "features.item", use_float=True):
            g = f["geometry"]
            polygons = (
                g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]
            )
            for p in polygons:
                for h in p[1:]:
                    holes.append(
                        dict(
                            type="Feature",
                            properties=dict(tzid="__hole"),
                            geometry=dict(type="Polygon", coordinates=[h]),
                        )
                    )
    assert len(holes) == 306
    Path(source).with_name("holes.json").write_text(
        json.dumps(dict(type="FeatureCollection", features=holes))
    )


def pack(source, scale=1000000):
    zones = defaultdict(list)
    for f in json.loads(Path(source).read_bytes())["features"]:
        assert f["geometry"]["type"] == "Polygon"
        zones[f["properties"]["tzid"]].append(f["geometry"]["coordinates"])
    assert len(zones) == 419 and sum(map(len, zones.values())) == 1217
    assert sum(len(poly) - 1 for polys in zones.values() for poly in polys) == 306
    out = bytearray(b"TZ1")

    def put(n):
        assert 0 <= n < 2**31
        while n >= 128:
            out.append((n & 127) | 128)
            n >>= 7
        out.append(n)

    put(scale)
    put(len(zones))
    for name, polys in sorted(zones.items()):
        put(len(name))
        out.extend(name.encode("ascii"))
        put(len(polys))
        for rings in polys:
            quantized = [
                [(round(x * scale), round(y * scale)) for x, y in r] for r in rings
            ]
            p = Polygon(quantized[0], quantized[1:])
            assert not p.is_empty and p.is_valid, (name, explain_validity(p))
            put(len(rings))
            for ring in quantized:
                assert len(ring) >= 4 and ring[0] == ring[-1]
                put(len(ring) - 1)
                a = b = 0
                for x, y in ring[:-1]:
                    assert abs(x) <= 180 * scale and abs(y) <= 90 * scale
                    for d in (x - a, y - b):
                        put(2 * d if d >= 0 else -2 * d - 1)
                    a, b = x, y
    print(
        source,
        len(out),
        len(gzip.compress(out, 6)),
        hashlib.sha256(out).hexdigest(),
        flush=True,
    )
    return out


def measure(source, candidate):
    import shapely as s, numpy as np, ijson

    segments = defaultdict(list)
    for f in json.load(open(candidate))["features"]:
        for ring in f["geometry"]["coordinates"]:
            arr = np.array(ring)
            segments[f["properties"]["tzid"]].extend(
                s.linestrings(np.stack((arr[:-1], arr[1:]), axis=1))
            )
    errors = []
    for f in ijson.items(open(source, "rb"), "features.item", use_float=True):
        zone = f["properties"]["tzid"]
        pts = s.get_coordinates(s.geometry.shape(f["geometry"]))[::75]
        idx = s.STRtree(segments[zone])
        errors.extend(
            idx.query_nearest(s.points(pts), return_distance=True, all_matches=False)[1]
        )
    print(
        "sampled vertices, p95 and max degrees",
        len(errors),
        np.percentile(errors, 95),
        max(errors),
        flush=True,
    )


if __name__ == "__main__":
    archive = Path(sys.argv[1])
    assert (
        hashlib.sha256(archive.read_bytes()).hexdigest()
        == "2d160501c844d382233f30b0cd0db2533fe17f93a118a3d38959fe73e3ac20c3"
    )
    with tempfile.TemporaryDirectory() as tmp:
        zipfile.ZipFile(archive).extract("combined.json", tmp)
        protect(Path(tmp) / "combined.json")
        for tolerance in (
            ["0.018", "0.035", "0.060"] if "--compare" in sys.argv else ["0.035"]
        ):
            threshold = (
                tolerance
                if tolerance != "0.035"
                else "/Macau|Monaco|Vatican|Gibraltar|Andorra|Busingen|San_Marino|Vaduz|Hong_Kong|Singapore|Jersey|Guernsey/.test(tzid)?0.001:0.035"
            )
            variable = ["variable"] if tolerance == "0.035" else []
            subprocess.run(
                [
                    "mapshaper",
                    "combined.json",
                    "holes.json",
                    "combine-files",
                    "-merge-layers",
                    "-explode",
                    "-simplify",
                    "dp",
                    "planar",
                    *variable,
                    "interval=" + threshold,
                    "keep-shapes",
                    "-filter",
                    'tzid != "__hole"',
                    "-o",
                    "force",
                    "format=geojson",
                    "out.json",
                ],
                cwd=tmp,
                check=True,
                env={**os.environ, "NODE_OPTIONS": "--max-old-space-size=5800"},
            )
            print("Tolerance", tolerance)
            data = pack(Path(tmp) / "out.json")
            if "--compare" in sys.argv:
                measure(Path(tmp) / "combined.json", Path(tmp) / "out.json")
            if tolerance == "0.035":
                Path("public/zones.bin").write_bytes(data)
