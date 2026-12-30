"""Subset TimeAtlas web fonts in-place; no runtime dependency."""
from pathlib import Path
import re
from tempfile import TemporaryDirectory
from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parents[1]
APP = ROOT / "public"
FAMILIES = {"inter": "Atlas Classic", "manrope": "Atlas Display", "geist": "Atlas Minimal"}
# Latin-1, Latin Extended A, combining accents and punctuation for UI/user input.
RANGES = [(0x20,0x017F),(0x0300,0x036F),(0x2000,0x206F),(0x20AC,0x20AC)]
KEEP = {cp for lo,hi in RANGES for cp in range(lo,hi+1)}
# Preserve any non-Latin glyph actually present in shipped source text.
for p in [ROOT / "index.html", *(ROOT / "src").rglob("*")]:
    if p.suffix in (".html",".ts",".css"):
        KEEP.update(map(ord,p.read_text(encoding="utf-8")))
REQUIRED = set(map(ord, "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz :+-%/"))

def axes(font):
    return [(a.axisTag,a.minValue,a.defaultValue,a.maxValue) for a in font["fvar"].axes] if "fvar" in font else []

def features(font):
    return {record.FeatureTag for table in ("GSUB","GPOS") if table in font
            and font[table].table.FeatureList
            for record in font[table].table.FeatureList.FeatureRecord}

def rename(font, family):
    # Distinct internal family name for modified redistributions; retain license and copyright.
    names=font["name"]
    for n in names.names:
        if n.nameID in (1,16,21):
            value=family
        elif n.nameID in (3,4,18):
            value=family+" "+("Variable" if "fvar" in font else "Regular")
        elif n.nameID in (6,25):
            value=family.replace(" ","")+"-Variable"
        else:
            continue
        n.string=value.encode(n.getEncoding(),errors="replace")

with TemporaryDirectory() as tmp:
    outputs=[]
    total_before=total_after=0
    for stem,family in FAMILIES.items():
        src=APP/"fonts"/(stem+".woff2")
        dst=Path(tmp)/src.name
        with TTFont(src) as font:
            original_cmap=set(font.getBestCmap())
            wanted=(KEEP & original_cmap)
            assert REQUIRED <= wanted, f"{stem}: required Latin glyphs missing"
            original_axes=axes(font)
            original_features=features(font)
            options=subset.Options()
            options.layout_features=["tnum","kern","liga","locl","ccmp","mark","mkmk","calt","rlig"]
            options.name_IDs=["*"]
            options.name_legacy=True
            options.name_languages=["*"]
            options.notdef_outline=True
            options.recalc_bounds=True
            sub=subset.Subsetter(options=options)
            sub.populate(unicodes=wanted)
            sub.subset(font)
            rename(font,family)
            font.flavor="woff2"
            font.save(dst)
        with TTFont(dst) as check:
            assert wanted <= set(check.getBestCmap()), f"{stem}: lost glyphs"
            assert axes(check)==original_axes, f"{stem}: variable axes changed"
            assert (original_features & {"tnum","kern"}) <= features(check), f"{stem}: lost number/kerning features"
        before,after=src.stat().st_size,dst.stat().st_size
        assert after <= before, f"{stem}: no size improvement ({before} -> {after})"
        print(f"{stem}: {before} -> {after} bytes; retained {len(wanted)} characters")
        total_before+=before
        total_after+=after
        outputs.append((src,dst))
    assert total_after < total_before, "No font size reduction"
    for src,dst in outputs:
        src.write_bytes(dst.read_bytes())
    print(f"Fonts total: {total_before} -> {total_after} bytes")
