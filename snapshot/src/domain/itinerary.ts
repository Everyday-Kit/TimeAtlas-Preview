import * as D from "./duration";
import { elapsedText } from "./elapsed";
import { offsetLabel, parseInput } from "./engine";
import type { Clock } from "./types";
const months = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
const utc = (m: number) => "UTC" + offsetLabel(m).replace("−", "-");
const zone = (c: Clock) =>
  c.fixedOffset == null ? c.zone : utc(c.fixedOffset);
const city = (c: Clock, cn: boolean) => (cn ? c.zh : c.en);
function locations(catalog: D.Catalog, cn: boolean) {
  const map = new Map<string, Clock[]>();
  for (const c of catalog.values()) {
    const key = city(c, cn) + " [" + zone(c) + "]";
    map.set(key, [...(map.get(key) ?? []), c]);
  }
  return map;
}
const header = (d: D.Draft, cn: boolean) =>
  "TimeAtlas · " + D.modeName(d, cn) + " (v1)";
const kind = (p: D.Point, cn: boolean) =>
  D.labels[p.kind][+cn]! +
  (p.kind === "custom" ? " " + JSON.stringify(p.custom) : "");
function summaries(
  d: D.Draft,
  s: NonNullable<ReturnType<typeof D.calculate>["summary"]>,
  cn: boolean,
): [string, number][] {
  const lines: [string, number][] = [
    [cn ? (d.independent ? "累计时长" : "总耗时") : "Total", s.sum],
  ];
  if (d.independent)
    lines.push(
      [cn ? "完整跨度" : "Overall span", s.span],
      [cn ? "空闲时间" : "Idle time", s.idle],
    );
  else for (const g of s.totals) lines.push([kind(g.p, cn), g.minutes]);
  return lines;
}
export function serialize(d: D.Draft, catalog: D.Catalog, cn: boolean) {
  const { rows, summary } = D.calculate(d, catalog);
  if (!summary) throw Error("Invalid timeline");
  const lines = [header(d, cn), ""],
    names = locations(catalog, cn);
  for (const [j, row] of rows.entries()) {
    if (d.independent) lines.push("#" + (j + 1) + " " + kind(row[1]!.p, cn));
    for (const [i, { p, at, elapsed }] of row.entries()) {
      if (i)
        lines.push(
          "  ↓ " +
            (d.independent ? "" : kind(p, cn) + " ") +
            (p.plus === undefined ? "" : "+") +
            elapsedText(elapsed!, cn, true),
        );
      const c = catalog.get(p.city)!,
        wall = D.timeAt(c, at!),
        key = city(c, cn) + " [" + zone(c) + "]";
      let line =
        wall.slice(8, 10) +
        "-" +
        months[Number(wall.slice(5, 7)) - 1] +
        "-" +
        wall.slice(0, 4) +
        " " +
        wall.slice(11) +
        " " +
        key;
      if (
        c.type === "browser" ||
        names.get(key)!.filter((item) => item.type !== "browser").length > 1
      )
        line += " {#" + p.city + "}";
      if (D.choices(c, wall).length > 1)
        line += " (" + utc(D.offset(c, at!)) + ")";
      if (p.name) line += " · " + JSON.stringify(p.name);
      lines.push(line);
    }
    lines.push("");
  }
  for (const [k, m] of summaries(d, summary, cn))
    lines.push(k + (cn ? "：" : ": ") + elapsedText(m, cn, true));
  return lines.join("\n");
}
export const limit = 512 * 1024;
export function parse(text: string, catalog: D.Catalog, localChinese = false) {
  let n = 0,
    count = 0;
  function fail(en: string, cn: string, line = n + 1): never {
    throw Error(
      localChinese ? "第 " + line + " 行：" + cn : "Line " + line + ": " + en,
    );
  }
  if (text.length > limit || new TextEncoder().encode(text).length > limit)
    fail("File exceeds 512 KiB", "文件超过 512 KiB");
  const clean = text
    .replace(/^\uFEFF/, "")
    .replace(/\r\n/g, "\n")
    .replace(/\n$/, "");
  const lines = clean.split("\n"),
    cn = lines[0]?.includes("时间轴") || lines[0]?.includes("独立") || false;
  const d: D.Draft = {
    independent: /Independent|独立/.test(lines[0] ?? ""),
    blocks: [],
  };
  const names = locations(catalog, cn),
    sources = new Map<D.Point, number>();
  function expect(value: string) {
    if (lines[n] !== value)
      fail("Expected " + (value || "a blank line"), "应为" + (value || "空行"));
    n++;
  }
  expect(header(d, cn));
  expect("");
  function label(raw: string) {
    let value: unknown;
    try {
      value = JSON.parse(raw);
    } catch {
      fail("Check quoted text and escapes", "请检查引号和转义字符");
    }
    if (
      typeof value !== "string" ||
      !value ||
      value.length > 160 ||
      JSON.stringify(value) !== raw
    )
      fail("Invalid label (1–160 characters)", "名称需要 1–160 个字符");
    return value;
  }
  function category(raw: string) {
    const key = D.types.find((k) => D.labels[k][+cn] === raw && k !== "custom");
    if (key) return { kind: key, custom: "" };
    const prefix = D.labels.custom[+cn] + " ";
    if (raw.startsWith(prefix)) {
      const custom = label(raw.slice(prefix.length));
      if (custom.trim()) return { kind: "custom" as const, custom };
    }
    return fail("Unknown or missing category", "分类未知或缺失");
  }
  function duration(raw: string, summary = false) {
    const match = (
      cn
        ? /^(?:(\d+)天)?(?: *(\d+)时)?([0-5]\d)分$/
        : /^(?:(\d+)d)?(?: *(\d+)h)?([0-5]\d)m$/
    ).exec(raw);
    const value = match
      ? Number(match[1] ?? 0) * 1440 +
        Number(match[2] ?? 0) * 60 +
        Number(match[3])
      : NaN;
    if (
      !Number.isSafeInteger(value) ||
      value > D.maxMinutes * (summary ? 100 : 1) ||
      elapsedText(value, cn, true) !== raw
    )
      fail(
        "Check elapsed units, range and spacing",
        "请检查时长单位、范围和空格",
      );
    return value;
  }
  function readPoint(plus?: number) {
    if (++count > D.maxPoints) fail("Too many points", "时间点过多");
    const m =
      /^(\d\d)-([A-Z][a-z]{2})-(\d{4}) (\d\d:\d\d) (.+? \[[^\]]+\])(?: \{#([\w-]+)\})?(?: \((UTC[+-]\d\d:\d\d)\))?(?: · (.+))?$/.exec(
        lines[n] ?? "",
      );
    if (!m)
      fail(
        "Expected date, time and city [zone]",
        "应为日期、时间和城市 [时区]",
      );
    const time =
      m[3] +
      "-" +
      String(months.indexOf(m[2]!) + 1).padStart(2, "0") +
      "-" +
      m[1] +
      "T" +
      m[4];
    if (!parseInput(time)) fail("Invalid date or time", "日期或时间无效");
    const list = names.get(m[5]!) ?? [],
      c = m[6]
        ? list.find((v) => v.id === m[6])
        : list.filter((item) => item.type !== "browser").length === 1
          ? list.find((item) => item.type !== "browser")
          : undefined;
    if (!c)
      fail("Unknown or ambiguous city and zone", "城市与时区不匹配或有歧义");
    const p = D.point(count, c.id, time);
    if (m[8]) p.name = label(m[8]);
    if (plus !== undefined) p.plus = plus;
    const possible = D.choices(c, time);
    if (m[7]) {
      const at = possible.find((v) => utc(D.offset(c, v)) === m[7]);
      if (at === undefined)
        fail(
          "UTC offset does not match local time",
          "UTC 偏移与当地时间不一致",
        );
      if (plus === undefined && possible.length > 1) p.fold = D.offset(c, at);
    } else if (plus === undefined && possible.length > 1)
      fail(
        "Specify the repeated time’s UTC offset",
        "请指定重复时刻的 UTC 偏移",
      );
    sources.set(p, ++n);
    return p;
  }
  do {
    let type: Pick<D.Point, "kind" | "custom"> = {
      kind: "general",
      custom: "",
    };
    if (d.independent) {
      const prefix = "#" + (d.blocks.length + 1) + " ",
        line = lines[n] ?? "";
      if (!line.startsWith(prefix))
        fail("Expected " + prefix, "应为 " + prefix);
      type = category(line.slice(prefix.length));
      n++;
    }
    const block = [readPoint()];
    d.blocks.push(block);
    do {
      const line = lines[n] ?? "";
      if (!line.startsWith("  ↓ "))
        fail("Missing interval arrow", "缺少时段箭头");
      let raw = line.slice(4);
      if (!d.independent) {
        const parts =
          /^("(?:[^"\\]|\\.)*"|[^ ]+(?: "(?:[^"\\]|\\.)*")?) (.+)$/.exec(raw);
        if (!parts) fail("Expected category and duration", "需要分类和时长");
        type = category(parts[1]!);
        raw = parts[2]!;
      }
      const relative = raw.startsWith("+"),
        value = duration(relative ? raw.slice(1) : raw);
      n++;
      block.push(Object.assign(readPoint(relative ? value : undefined), type));
    } while (!d.independent && lines[n] !== "");
    expect("");
  } while (d.independent && lines[n]?.startsWith("#"));
  const result = D.calculate(d, catalog);
  for (const r of result.rows.flat())
    if (r.error)
      fail(
        r.error === "negative"
          ? "End precedes start"
          : "Check local time, clock change or duration",
        r.error === "negative"
          ? "结束早于开始"
          : "请检查当地时间、时钟变更或时长",
        sources.get(r.p),
      );
  for (const [key] of summaries(d, result.summary!, cn)) {
    const prefix = key + (cn ? "：" : ": ");
    if (!lines[n]?.startsWith(prefix))
      fail("Expected " + prefix, "应为 " + prefix);
    duration(lines[n]!.slice(prefix.length), true);
    n++;
  }
  if (n !== lines.length) fail("Unexpected extra line", "多余的行");
  const preview = serialize(d, catalog, cn);
  return { draft: d, count, preview, changed: preview !== clean };
}
