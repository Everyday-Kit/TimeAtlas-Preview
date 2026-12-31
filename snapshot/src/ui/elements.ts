export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  text = "",
  className = "",
) {
  const item = document.createElement(tag);
  item.className = className;
  item.textContent = text;
  return item;
}
export function button(
  text: string,
  run: () => void,
  title = text,
  disabled = false,
) {
  const b = el("button", text, "atlas-btn");
  b.type = "button";
  b.title = title;
  b.setAttribute("aria-label", title);
  b.onclick = run;
  b.disabled = disabled;
  return b;
}
export function download(name: string, text: string, type: string) {
  const link = el("a");
  link.href = URL.createObjectURL(
    new Blob([text], { type: type + ";charset=utf-8" }),
  );
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
