import type { Label } from "../domain/calendar";

// Private calendar entries are plain user text and never pass through these helpers.
export function holidayName(label: Label, chinese: boolean, compact = false) {
  const pair = compact ? (label[3]?.short ?? label) : label;
  return pair[chinese ? 1 : 0];
}

export function sourceName(label: Label) {
  const meta = label[3];
  return [meta?.en ?? label[0], meta?.zh].filter(Boolean).join(" / ");
}
