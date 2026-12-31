"""Exact, build-only name review. Never pair independently sorted translations by position."""

import re
from datetime import datetime
from pathlib import Path

GENERIC = {
    "Additional holiday",
    "Additional special (non-working) day",
    "Bridge Public Holiday",
    "Day of National Mourning",
    "Day off",
    "National Holiday",
    "Public Holiday",
    "Public Holiday by Presidential Decree",
    "Special Public Holiday",
    "Substitute Holiday",
    "Temporary Public Holiday",
}


def read_names():
    names, aliases = {}, {}
    for line in Path(__file__).with_name("holiday-names.tsv").read_text().splitlines():
        if not line or line.startswith("#"):
            continue
        key, zh, *extra = line.split("\t")
        if not key or key in names or key in aliases or len(extra) not in (0, 1, 3):
            raise ValueError(line)
        if zh.startswith("="):
            aliases[key] = zh[1:]
            continue
        en = extra[0] if extra and extra[0] else key
        names[key] = (en, zh, extra[1:])
    for key, target in aliases.items():
        names[key] = names[target]
    return names


NAMES = read_names()
# Area or country + exact key. A month/day may distinguish multiple local events.
LOCAL = {
    ("HK", "Chinese New Year"): ("Lunar New Year (Day 1)", "春节（初一）"),
    ("TW", "National Day"): ("National Day", "双十节"),
    ("TW", "Constitution Day"): ("Constitution Day", "行宪纪念日"),
    ("SG", "National Day"): ("National Day", "国庆日"),
    ("SG", "Chinese New Year"): ("Chinese New Year", "农历新年"),
    ("SG", "Eid al-Adha"): ("Hari Raya Haji", "哈芝节"),
    ("SG", "Eid al-Fitr"): ("Hari Raya Puasa", "开斋节"),
    ("SG", "Diwali"): ("Deepavali", "屠妖节"),
    ("MY", "Diwali"): ("Deepavali", "屠妖节"),
    ("MY", "National Day"): ("National Day", "国庆日"),
    ("MY", "Chinese New Year"): ("Chinese New Year (Day 1)", "春节（初一）"),
    ("JP", "National Holiday"): ("National Holiday", "国民假日"),
    ("JP", "Constitution Day"): ("Constitution Memorial Day", "宪法纪念日"),
    ("KR", "Liberation Day"): ("Liberation Day", "光复节"),
    ("KR", "Memorial Day"): ("Memorial Day", "显忠日"),
    ("KR", "Constitution Day"): ("Constitution Day", "制宪节"),
    ("KR", "Armed Forces Day"): ("Armed Forces Day", "国军日"),
    ("CA-NL", "Memorial Day"): ("Memorial Day", "纽芬兰阵亡将士纪念日"),
    ("US-HI", "Statehood Day"): ("Statehood Day", "夏威夷建州纪念日"),
    ("GB", "May Day"): ("Early May Bank Holiday", "五月初银行假日"),
    ("RU", "Unity Day"): ("Unity Day", "人民团结日"),
    ("EG", "Spring Festival"): ("Sham El-Nessim", "闻风节"),
    ("PL", "National Day"): ("May Day", "五一劳动节"),
    ("HU", "National Day", "03-15"): ("1848 Revolution Memorial Day", "1848年革命纪念日"),
    ("HU", "National Day", "10-23"): ("1956 Revolution Memorial Day", "1956年革命纪念日"),
    ("US", "Independence Day"): ("Independence Day", "美国独立日"),
    ("GR", "Independence Day"): ("Greek Independence Day", "希腊独立日"),
    ("VN", "Lunar New Year"): ("Tết (Day 1)", "春节（初一）"),
    ("ID", "Lunar New Year"): ("Chinese New Year", "农历新年"),
    ("NG", "National Day"): ("Independence Day", "独立日"),
    ("MM", "National Day"): ("National Day", "民族节"),
    ("FR", "National Day"): ("Bastille Day", "法国国庆日"),
    ("MA", "Revolution Day"): ("Revolution of the King and the People", "国王与人民革命纪念日"),
    ("FI", "May Day"): ("May Day (Vappu)", "五一节（瓦普节）"),
}
for country in ("CA", "AU", "NZ", "SG", "MY", "HK", "MO", "GH", "KE", "PK", "CN"):
    LOCAL[country, "Labor Day"] = ("Labour Day", "劳动节")
for country in ("GE", "RU", "UA"):
    LOCAL[country, "Christmas Day", "01-07"] = ("Orthodox Christmas", "东正教圣诞节")


def component(area, iso, raw, announced=False):
    name, observed, estimated = raw, announced, False
    if match := re.fullmatch(r"(.+) \((observed|estimated|observed, estimated|in lieu)\)", raw):
        name, qualifier = match.groups()
        observed |= qualifier != "estimated"
        estimated = "estimated" in qualifier
    elif match := re.fullmatch(r"Day off \(substituted from (\d\d/\d\d/\d{4})\)", raw):
        datetime.strptime(match[1], "%m/%d/%Y")
        name, observed = "Day off", True
    elif area == "KR" and raw.startswith("Alternative holiday for "):
        name, observed = raw.removeprefix("Alternative holiday for "), True
    elif area == "ES-MD" and raw.startswith("Monday following "):
        name, observed = raw.removeprefix("Monday following "), True
    elif area == "JP" and raw == "Substitute Holiday":
        observed = True
    elif area == "HK" and raw in {
        "The fourth day of Chinese New Year",
        "The Second Day following Mid-Autumn Festival",
    }:
        # HK statutory Sunday replacements (see HOLIDAYS.md). Not a generic ordinal rule.
        observed = True
    return name, observed, estimated


def display(area, iso, key):
    cc = area.split("-")[0]
    en, zh, short = NAMES[key]
    for region in (area, cc):
        for candidate in ((region, key, iso[5:]), (region, key)):
            if candidate in LOCAL:
                en, zh = LOCAL[candidate]
                return en, zh, []
    return en, zh, short


def normalize(area, iso, source):
    raw, original, kind = source
    parts = raw.split("; ")
    if kind == "observed" and len(parts) > 1:
        raise ValueError("Specify observed components of announcement separately")
    names, compact, flags = [], [], ""
    for text in parts:
        key, observed, estimated = component(area, iso, text, kind == "observed")
        en, zh, short = display(area, iso, key)
        flags += ("p", "o", "e", "b")[observed + 2 * estimated]
        suffix = []
        if observed and key not in {"Substitute Holiday", "Day off"}:
            suffix.append(("observed", "补假"))
        if estimated:
            suffix.append(("estimated", "推定"))
        left = " (" + ", ".join(x for x, _ in suffix) + ")" if suffix else ""
        right = "（" + "，".join(x for _, x in suffix) + "）" if suffix else ""
        names.append((en + left, zh + right))
        small_en, small_zh = short or (en, zh)
        compact.append((small_en + left, small_zh + right))
    if kind == "work":
        if parts != ["Adjusted Workday"]:
            raise ValueError(source)
    elif any(flag in "ob" for flag in flags):
        kind = "observed"

    def join(pairs):
        return [" · ".join(seq) for seq in zip(*pairs)]

    en, zh = join(names)
    meta = {}
    if raw != en:
        meta["en"] = raw
    if original:
        meta["zh"] = original
    if len(parts) > 1 or flags in ("e", "b"):
        meta["flags"] = flags
    if compact != names:
        meta["short"] = join(compact)
    return [en, zh, kind] + ([meta] if meta else [])


def source_names(label):
    en, zh, _, *rest = label
    meta = rest[0] if rest else {}
    return meta.get("en", en), meta.get("zh", "")
