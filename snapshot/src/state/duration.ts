import * as D from "../domain/duration";
const key = "time-atlas-duration-v1";
export function saveDrafts(mode: number, drafts: D.Draft[]) {
  try {
    localStorage.setItem(key, JSON.stringify({ version: 1, mode, drafts }));
    return true;
  } catch {
    return false;
  }
}
export function restore(catalog: D.Catalog) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw || raw.length > 1500000) return;
    const { version, mode, drafts } = JSON.parse(raw) as {
      version: number;
      mode: number;
      drafts: D.Draft[];
    };
    if (
      version !== 1 ||
      ![0, 1].includes(mode) ||
      !Array.isArray(drafts) ||
      drafts.length !== 2
    )
      return;
    for (const [i, d] of drafts.entries()) {
      if (
        d.independent !== !!i ||
        !Array.isArray(d.blocks) ||
        !d.blocks.length ||
        (!i && d.blocks.length !== 1)
      )
        return;
      const seen = new Set<number>();
      for (const list of d.blocks) {
        if (!Array.isArray(list) || list.length < 2 || (i && list.length !== 2))
          return;
        for (const [j, p] of list.entries()) {
          if (
            !Number.isSafeInteger(p.id) ||
            p.id < 0 ||
            p.id > 1e9 ||
            seen.has(p.id) ||
            !catalog.has(p.city) ||
            !D.types.includes(p.kind) ||
            [p.name, p.custom, p.time].some(
              (s) => typeof s !== "string" || s.length > 160,
            ) ||
            (p.kind === "custom" && !p.custom.trim())
          )
            return;
          if (
            p.plus !== undefined &&
            (!j ||
              !Number.isSafeInteger(p.plus) ||
              p.plus < 0 ||
              p.plus > D.maxMinutes)
          )
            return;
          if (p.fold !== undefined && !Number.isInteger(p.fold)) return;
          seen.add(p.id);
          if (seen.size > D.maxPoints) return;
        }
      }
    }
    return { mode, drafts };
  } catch {
    return;
  }
}
