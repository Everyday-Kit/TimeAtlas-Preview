import { saveDrafts, restore } from "../state/duration";
import { parse, serialize, limit } from "../domain/itinerary";
import { download } from "./elements";
import * as D from "../domain/duration";
import * as C from "../domain/civil";
import * as E from "../domain/engine";
import { elapsedText } from "../domain/elapsed";
import type { Ports } from "./ports";
import type { mountPicker } from "./city-picker";
import type { mountDatePicker } from "./date-picker";
import { el, button } from "./elements";
import { $, svg, t, zh } from "./dom";

type Input = Pick<Ports, "byId" | "home" | "instant" | "clockLabel"> &
  Pick<ReturnType<typeof mountPicker>, "chooseClock"> &
  Pick<ReturnType<typeof mountDatePicker>, "openDate">;
// One consistent, dependency-free outline set for both calculator modes.
const iconPaths: Record<D.Kind | "chevron", string> = {
  general: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM12 6.5V12l3.5 2",
  flight: "M21 12l-7-3V4q-2-3-4 0v5l-7 3v3l7-1.5V18l-2.5 2v1l4.5-1 4.5 1v-1L14 18v-4.5l7 1.5Z",
  layover: "M3 7h18l-4-4m4 4-4 4M21 17H3l4-4m-4 4 4 4",
  transport: "M8 3h8a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3ZM5 7h14M5 13h14M8 19l-2 3m10-3 2 3M9 16h.1M15 16h.1",
  waiting: "M5 3h14M5 21h14M7 3v3q0 3 5 6 5-3 5-6V3M7 21v-3q0-3 5-6 5 3 5 6v3M9 18h6",
  rest: "M20.8 15.2A9.2 9.2 0 1 1 8.8 3.2a9.2 9.2 0 0 0 12 12Z",
  custom: "M14.5 5.5l4 4M4 20l1.5-5.5L16 4q1.5-1.5 3 0l1 1q1.5 1.5 0 3L9.5 18.5Z",
  chevron: "m5 9 7 7 7-7",
};
function durationIcon(kind: keyof typeof iconPaths) {
  const icon = svg("svg", {
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    "stroke-width": "1.9",
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
    "aria-hidden": "true",
    focusable: "false",
    class: kind === "chevron" ? "duration-chevron" : "duration-icon",
  });
  icon.append(svg("path", { d: iconPaths[kind] }));
  return icon;
}
function iconButton(
  title: string,
  run: () => void,
  kind?: D.Kind,
  dropdown = false,
) {
  const b = button("", run, title);
  b.classList.add("duration-icon-button");
  if (kind) b.append(durationIcon(kind));
  b.append(el("span", title, "duration-button-label"));
  if (dropdown) b.append(durationIcon("chevron"));
  return b;
}
export function calculator({
  byId,
  home,
  instant,
  clockLabel,
  chooseClock,
  openDate,
}: Input) {
  const body = $("duration-body"),
    tools = $("duration-tools");
  const fresh = () => [
    D.initial(home(), instant()),
    D.initial(home(), instant(), true),
  ];
  const saved = restore(byId);
  let drafts = saved?.drafts ?? fresh(),
    mode = saved?.mode ?? 0;
  const current = () => drafts[mode]!;
  const duration = (m?: number) =>
    m === undefined ? "—" : elapsedText(m, zh(), true);
  const row = () => el("div", "", "duration-actions");
  const clock = (p: D.Point) => byId.get(p.city)!;
  const label = (p: D.Point) => (zh() ? clock(p).zh : clock(p).en);
  const commit = () => {
    render();
    if (!saveDrafts(mode, drafts))
      tools.append(el("small", t("Storage unavailable", "无法本地保存")));
  };
  function transfer(importing: boolean) {
    const box = panel(
      importing
        ? t("Paste or open a UTF-8 itinerary", "粘贴或打开 UTF-8 行程文本")
        : t("Export Current Mode", "导出当前模式") +
            " · " +
            D.modeName(current(), zh()),
    );
    const text = el("textarea"),
      status = el("div"),
      bar = row();
    text.rows = 10;
    text.setAttribute("aria-label", t("Itinerary", "行程文本"));
    status.setAttribute("role", "status");
    box.append(text, status, bar);
    const cancel = button(t("Cancel", "取消"), () => box.remove());
    if (!importing) {
      text.value = serialize(current(), byId, zh());
      text.readOnly = true;
      bar.append(
        button(t("Copy", "复制"), async () => {
          try {
            await navigator.clipboard.writeText(text.value);
            status.textContent = t("Copied", "已复制");
          } catch {
            text.select();
            status.textContent = document.execCommand("copy")
              ? t("Copied", "已复制")
              : t("Select and copy manually", "请手动复制选中文字");
          }
        }),
        button(t("Download .txt", "下载 .txt"), () =>
          download("TimeAtlas.txt", text.value, "text/plain"),
        ),
        cancel,
      );
      return;
    }
    const input = el("input");
    input.type = "file";
    input.accept = ".txt,text/plain";
    input.setAttribute("aria-label", t("Open File", "打开文件"));
    text.before(input);
    input.onchange = async () => {
      const f = input.files?.[0];
      if (!f) return;
      text.value = "";
      try {
        if (f.size > limit) throw Error();
        text.value = new TextDecoder("utf-8", { fatal: true }).decode(
          await f.arrayBuffer(),
        );
        status.textContent = "";
      } catch {
        status.textContent = t(
          "Use UTF-8 text up to 512 KiB",
          "请使用不超过 512 KiB 的 UTF-8 文本",
        );
      }
    };
    bar.append(
      button(t("Preview", "预览"), () => {
        try {
          const result = parse(text.value, byId, zh()),
            d = result.draft;
          text.readOnly = true;
          input.remove();
          text.value = result.preview;
          status.textContent =
            D.modeName(d, zh()) +
            " · " +
            result.count +
            t(" points · ", " 个时间点 · ") +
            duration(D.calculate(d, byId).summary!.sum) +
            (result.changed
              ? t(" · Derived values recalculated", " · 已重新计算衍生值")
              : "");
          bar.replaceChildren(
            cancel,
            button(t("Replace This Mode", "替换该模式"), () => {
              mode = +d.independent;
              drafts[mode] = d;
              commit();
            }),
          );
        } catch (e) {
          status.textContent = (e as Error).message;
        }
      }),
      cancel,
    );
  }
  function panel(title: string, anchor?: HTMLElement) {
    const box = el("section", "", "duration-panel");
    box.append(el("strong", title));
    body.querySelector(".duration-panel")?.remove();
    if (anchor) anchor.after(box);
    else body.prepend(box);
    requestAnimationFrame(() => box.scrollIntoView({ block: "nearest" }));
    return box;
  }
  function actions(
    box: HTMLElement,
    apply: () => void,
    title = t("Apply", "应用"),
  ) {
    const bar = row(),
      ok = button(title, apply);
    ok.classList.add("primary");
    bar.append(
      button(t("Cancel", "取消"), () => box.remove()),
      ok,
    );
    box.append(bar);
    return ok;
  }
  function textEdit(
    anchor: HTMLElement,
    title: string,
    value: string,
    save: (v: string) => void,
    required = false,
  ) {
    const box = panel(title, anchor),
      input = el("textarea");
    input.rows = 2;
    input.maxLength = 160;
    input.value = value;
    input.setAttribute("aria-label", title);
    box.append(input);
    const ok = actions(box, () => {
      save(input.value);
      commit();
    });
    ok.disabled = required && !value.trim();
    input.oninput = () => (ok.disabled = required && !input.value.trim());
  }
  function kindEdit(anchor: HTMLElement, p: D.Point) {
    const box = panel(t("Category", "分类"), anchor),
      bar = row();
    bar.classList.add("duration-category-options");
    box.append(bar);
    for (const k of D.types) {
      const title = D.labels[k][+zh()]!;
      const option = iconButton(title, () => {
          if (k === "custom")
            textEdit(
              anchor,
              title,
              p.custom,
              (v) => {
                p.kind = k;
                p.custom = v;
              },
              true,
            );
          else {
            p.kind = k;
            p.custom = "";
            commit();
          }
        }, k);
      option.setAttribute("aria-pressed", String(p.kind === k));
      bar.append(option);
    }
    box.append(button(t("Cancel", "取消"), () => box.remove()));
  }
  function relative(anchor: HTMLElement, r: D.Result) {
    const box = panel(
        t("Elapsed from Previous Point", "从上一时间点起算"),
        anchor,
      ),
      bar = row(),
      quick = row(),
      p = r.p;
    const fields = [t("Hours", "小时"), t("Minutes", "分钟")].map(
      (title, i) => {
        const l = el("label", title),
          input = el("input");
        input.type = "number";
        input.min = "0";
        input.step = "1";
        input.max = String(i ? 59 : D.maxMinutes / 60);
        input.inputMode = "numeric";
        input.required = true;
        l.append(input);
        bar.append(l);
        return input;
      },
    );
    const [h, m] = fields as [HTMLInputElement, HTMLInputElement];
    const read = () => Number(h.value) * 60 + Number(m.value);
    const set = (n: number) => {
      h.value = String(Math.floor(n / 60));
      m.value = String(n % 60);
    };
    set(p.plus ?? r.elapsed ?? 0);
    for (const n of [15, 30, 60, 120, 0])
      quick.append(
        button(
          n
            ? n < 60
              ? "+" + n + t("m", "分")
              : "+" + n / 60 + t("h", "时")
            : t("Clear", "清零"),
          () => {
            set(n ? read() + n : 0);
            validate();
          },
        ),
      );
    box.append(bar, quick);
    const ok = actions(box, () => {
      p.plus = read();
      delete p.fold;
      commit();
    });
    function validate() {
      ok.disabled =
        !h.validity.valid || !m.validity.valid || read() > D.maxMinutes;
    }
    box.oninput = validate;
    validate();
  }
  function editTime(r: D.Result) {
    const p = r.p,
      c = clock(p);
    openDate(c, {
      value: r.at === undefined ? p.time : D.timeAt(c, r.at),
      at: r.at,
      choices: (v) => D.choices(c, v),
      offset: (at) => D.offset(c, at),
      today: D.timeAt(c, Date.now()).slice(0, 10),
      accept: (at) => {
        D.absolute(p, c, at);
        commit();
      },
    });
  }
  function editCity(r: D.Result) {
    const p = r.p;
    chooseClock({
      original: p.city,
      draft: { id: p.city, mode: null, point: null },
      calculator: (c) => "UTC" + E.offsetLabel(D.offset(c, r.at ?? instant())),
      accept: ({ id }) => {
        if (id !== p.city) {
          p.city = id;
          delete p.fold;
        }
        commit();
      },
    });
  }
  function render() {
    const d = current(),
      ind = d.independent,
      result = D.calculate(d, byId),
      s = result.summary;
    const list = d.blocks.flat(),
      id = Math.max(...list.map((p) => p.id)) + 1,
      full = list.length >= D.maxPoints;
    const tabs = el("div", "", "astro-tabs duration-tabs");
    drafts.forEach((v, i) => {
      const b = button(D.modeName(v, zh()), () => {
        mode = i;
        commit();
        body.scrollTop = 0;
      });
      b.classList.remove("atlas-btn");
      b.setAttribute("aria-pressed", String(i === mode));
      tabs.append(b);
    });
    const total = el("div", "", "duration-total");
    total.append(
      el("small", ind ? t("Total", "累计时长") : t("Total", "总耗时")),
      el("strong", duration(s?.sum)),
    );
    if (s) {
      const groups = row();
      for (const g of s.totals)
        groups.append(
          el("span", D.category(g.p, zh()) + " · " + duration(g.minutes)),
        );
      total.append(groups);
      if (ind)
        total.append(
          el(
            "small",
            t("Overall Span ", "完整跨度 ") +
              duration(s.span) +
              t(" · Idle ", " · 空闲 ") +
              duration(s.idle) +
              (s.overlap
                ? t(" · Overlaps counted twice", " · 重叠时段重复计入")
                : ""),
          ),
        );
    }
    body.replaceChildren(
      tabs,
      el(
        "p",
        ind
          ? t(
              "Calculate and sum individual time intervals.",
              "独立计算各时段的耗时并累加。",
            )
          : t(
              "Calculate elapsed time between consecutive time points.",
              "计算相邻时间点之间的间隔及总耗时。",
            ),
        "hint",
      ),
      total,
    );
    function insert(i: number) {
      const prev = result.rows.at(-1)![i - 1]!,
        p = D.point(id, prev.p.city, prev.p.time);
      if (prev.at !== undefined) D.absolute(p, clock(p), prev.at);
      if (ind) d.blocks.push([p, { ...p, id: id + 1, plus: 60 }]);
      else {
        const items = [...list];
        items.splice(i, 0, p);
        D.rearrange(d, items, byId);
      }
      commit();
      $("point-" + id).scrollIntoView({ block: "nearest" });
    }
    function controls(i: number) {
      const bar = row(),
        n = ind ? d.blocks.length : list.length;
      bar.classList.add("duration-reorder");
      function move(delta: number) {
        const dest = i + delta;
        if (ind) {
          const a = [...d.blocks];
          const [item] = a.splice(i, 1);
          if (delta) a.splice(dest, 0, item!);
          d.blocks = a;
        } else {
          const a = [...list];
          const [item] = a.splice(i, 1);
          if (delta) a.splice(dest, 0, item!);
          if (!D.rearrange(d, a, byId)) {
            panel(
              t(
                "Resolve the linked time before moving it to the start.",
                "请先修正关联时刻，再将它移到首位。",
              ),
            );
            return;
          }
        }
        commit();
      }
      bar.append(
        button("↑", () => move(-1), t("Move Up", "上移"), i === 0),
        button("↓", () => move(1), t("Move Down", "下移"), i === n - 1),
        button("×", () => move(0), t("Remove", "移除"), n <= (ind ? 1 : 2)),
      );
      return bar;
    }
    const faults: Record<D.Fault, string> = {
      date: t("Check date", "请检查日期"),
      duration: t("Duration out of range", "时长超出范围"),
      negative: t("End precedes start", "结束时间早于开始时间"),
      gap: t("Skipped local time · edit time", "当地时间不存在，请修改"),
      fold: t("Repeated time · choose offset", "重复时刻，请选择偏移"),
      custom: t("Enter a category", "请输入分类"),
      anchor: t("Check preceding point", "请检查上一个时间点"),
      zone: t("Unknown zone", "未知时区"),
    };
    for (const [j, block] of result.rows.entries()) {
      const group = el(
        "section",
        "",
        ind ? "duration-block" : "duration-track",
      );
      if (ind) {
        const head = row();
        head.append(el("strong", "#" + (j + 1)), controls(j));
        group.append(head);
      }
      for (const [i, r] of block.entries()) {
        const { p, at } = r,
          c = clock(p);
        if (i) {
          const line = row();
          line.classList.add("duration-link");
          line.dataset.kind = p.kind;
          const category = iconButton(
            D.category(p, zh()),
            () => kindEdit(line, p),
            p.kind,
            true,
          );
          category.classList.add("duration-category-trigger");
          line.append(
            category,
            button(
              (p.plus !== undefined ? "+" : "") + duration(r.elapsed),
              () => relative(line, r),
              t("Edit Elapsed Time", "编辑相对时长"),
            ),
          );
          if (!ind)
            line.append(
              button(
                "＋",
                () => insert(i),
                t("Insert Point", "插入时间点"),
                full,
              ),
            );
          group.append(line);
        }
        const card = el("div", "", "duration-point");
        card.id = "point-" + p.id;
        const head = row(),
          data = row();
        head.append(
          el(
            "b",
            ind ? (i ? t("End", "结束") : t("Start", "开始")) : String(i + 1),
          ),
          button(p.name || t("Add Label", "添加名称"), () =>
            textEdit(
              head,
              t("Point Label", "时间点名称"),
              p.name,
              (v) => (p.name = v),
            ),
          ),
        );
        if (!ind) head.append(controls(i));
        const wall = at === undefined ? p.time : D.timeAt(c, at),
          local = E.parseInput(wall);
        const city = iconButton(label(p), () => editCity(r), undefined, true);
        city.classList.add("duration-city-trigger");
        data.append(
          city,
          button(
            (p.plus !== undefined ? "↳ " : "") +
              (local ? wall.slice(0, 10) + " · " + clockLabel(local) : "—"),
            () => editTime(r),
          ),
        );
        card.append(
          head,
          data,
          el(
            "small",
            (c.type === "fixed" ? t("Fixed", "固定偏移") : c.zone) +
              (at === undefined
                ? ""
                : " · UTC" + E.offsetLabel(D.offset(c, at))),
          ),
        );
        if (r.error) card.append(el("div", faults[r.error], "error"));
        group.append(card);
      }
      body.append(group);
    }
    const add = button(
      ind ? t("Add Interval", "添加时段") : t("Add Time Point", "添加时间点"),
      () => insert(ind ? 2 : list.length),
      undefined,
      full,
    );
    body.append(
      add,
      el(
        "p",
        t(
          "Tap a time for an absolute anchor or a duration to link it. Changing city keeps local time for anchors and elapsed time for links.",
          "点时间设为绝对时间，点时长设为相对时间。更换城市时，绝对时间保留当地钟点，相对时间保留时长。",
        ),
        "hint",
      ),
      el(
        "small",
        "IANA " +
          C.version +
          " · " +
          C.first +
          "–" +
          C.last +
          t(
            " · Device rules outside range · 1d = 24h",
            " · 范围外按设备规则 · 1天 = 24时",
          ),
      ),
    );
    tools.replaceChildren(
      button(t("Reset", "重置"), () =>
        actions(
          panel(t("Reset both calculator drafts?", "重置两种模式的计算数据？")),
          () => {
            drafts = fresh();
            mode = 0;
            commit();
          },
          t("Reset", "重置"),
        ),
      ),
    );
    tools.append(
      button(t("Import", "导入"), () => transfer(true)),
      button(t("Export", "导出"), () => transfer(false), undefined, !s),
    );
  }
  return render;
}
