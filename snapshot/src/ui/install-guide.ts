import { $, t } from "./dom";

type InstallPrompt = Event & {
  prompt(): Promise<unknown>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};
type Icon = "share" | "plus" | "toggle" | "check" | "menu" | "download" | "dock";
type Step = readonly [Icon, string, string];
type Guide = { platform: string; steps: Step[]; hint: [string, string] };

const paths: Record<Icon, string> = {
  share: '<path d="M12 15V3m-4 4 4-4 4 4M8 10H5a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-9a1 1 0 0 0-1-1h-3"/>',
  plus: '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M12 7v10M7 12h10"/>',
  toggle: '<rect x="2" y="6" width="20" height="12" rx="6"/><circle cx="16" cy="12" r="3"/>',
  check: '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
  menu: '<circle cx="12" cy="5" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="12" cy="19" r="1"/>',
  download: '<path d="M12 3v12m-4-4 4 4 4-4M4 16v4h16v-4"/>',
  dock: '<rect x="2" y="4" width="20" height="15" rx="2"/><path d="M8 15h8M8 22h8m-4-3v3"/>',
};
const icon = (name: Icon) => '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + paths[name] + '</svg>';

function guide(): Guide {
  const ua = navigator.userAgent;
  const appleMobile = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
  const safari = /Safari/i.test(ua) && !/Chrome|Chromium|CriOS|Edg|FxiOS|OPiOS|Android/i.test(ua);
  const edge = /Edg/i.test(ua), chrome = /Chrome|CriOS|Chromium/i.test(ua);
  if (appleMobile && /CriOS/i.test(ua)) return {
    platform: "iPhone / iPad · Chrome",
    steps: [["share","Tap Share","点击分享"],["plus","Add to Home Screen","添加到主屏幕"],["check","Tap Add","点击添加"]],
    hint: ["If unavailable, open the page in Safari.","如果找不到该选项，请使用 Safari 打开本页。"],
  };
  if (appleMobile) return {
    platform: "iPhone / iPad · Safari",
    steps: [["share","Tap Share","点击分享"],["plus","Add to Home Screen","添加到主屏幕"],["toggle","Open as Web App","打开为网页 App"],["check","Tap Add","点击添加"]],
    hint: ["If needed, open Safari's page menu first. Skip the web app switch if your iOS version does not show it.","如有需要，先打开 Safari 页面菜单。如果系统没有网页 App 开关，可跳过该步。"],
  };
  if (/Android/i.test(ua)) return {
    platform: "Android · " + (edge ? "Edge" : chrome ? "Chrome" : t("Browser","浏览器")),
    steps: [["menu","Open browser menu","打开浏览器菜单"],["plus","Add to Home Screen / Install app","添加到主屏幕 / 安装应用"],["check","Confirm Install","确认安装"]],
    hint: ["Choose Install if offered. If the option is missing, try Chrome.","如出现安装选项，请选择安装。如果找不到，请尝试使用 Chrome。"],
  };
  if (/Macintosh|Mac OS X/i.test(ua) && safari) return {
    platform: "macOS · Safari",
    steps: [["share","Click Share","点击分享"],["dock","Add to Dock","添加到程序坞"],["check","Click Add","点击添加"]],
    hint: ["Requires macOS Sonoma or later.","需要 macOS Sonoma 或更高版本。"],
  };
  if (chrome || edge) return {
    platform: t("Desktop","桌面端") + " · " + (edge ? "Edge" : "Chrome"),
    steps: [["download","Find the install icon or menu","找到安装图标或浏览器菜单"],["plus","Install as app","将网页安装为应用"],["check","Confirm Install","确认安装"]],
    hint: ["If the address bar has no install icon, look for the install option in the browser menu.","如果地址栏没有安装图标，请在浏览器菜单中查找安装选项。"],
  };
  return {
    platform: t("Web Browser","网页浏览器"),
    steps: [["menu","Open browser menu","打开浏览器菜单"],["download","Find an install option","查找安装选项"],["check","Confirm","确认"]],
    hint: ["If installation is unavailable, try Safari, Chrome or Edge.","如果当前浏览器不支持安装，请尝试 Safari、Chrome 或 Edge。"],
  };
}

export function mountInstallGuide(signal: AbortSignal) {
  const section = $("atlas-install-guide") as HTMLDetailsElement;
  const steps = $("atlas-install-steps"), platform = $("atlas-install-platform"), hint = $("atlas-install-hint");
  const native = $("atlas-install-native") as HTMLButtonElement, status = $("atlas-install-status");
  const standalone = matchMedia("(display-mode: standalone)"), minimal = matchMedia("(display-mode: minimal-ui)"), fullscreen = matchMedia("(display-mode: fullscreen)");
  let prompt: InstallPrompt | null = null, installed = false, busy = false;
  function render() {
    const appMode = (navigator as Navigator & { standalone?: boolean }).standalone === true ||
      standalone.matches || minimal.matches || fullscreen.matches || document.referrer.startsWith("android-app://");
    section.hidden = appMode || installed;
    native.hidden = !prompt;
    native.disabled = busy;
    if (section.hidden) { section.open = false; return; }
    const g = guide();
    platform.textContent = g.platform;
    hint.textContent = t(...g.hint);
    steps.style.setProperty("--install-columns", String(g.steps.length));
    steps.replaceChildren(...g.steps.map(([symbol, en, zh], i) => {
      const li = document.createElement("li"), picture = document.createElement("span"), label = document.createElement("span");
      picture.className = "atlas-install-step-icon";
      picture.innerHTML = icon(symbol);
      label.textContent = (i + 1) + ". " + t(en, zh);
      li.append(picture, label);
      return li;
    }));
  }
  window.addEventListener("beforeinstallprompt", event => {
    event.preventDefault();
    prompt = event as InstallPrompt;
    render();
  }, { signal });
  window.addEventListener("appinstalled", () => {
    installed = true;
    prompt = null;
    render();
  }, { signal });
  native.addEventListener("click", async () => {
    if (!prompt || busy) return;
    const event = prompt;
    prompt = null;
    busy = true;
    native.disabled = true;
    status.textContent = "";
    try {
      await event.prompt();
      const { outcome } = await event.userChoice;
      if (outcome === "accepted") installed = true;
    } catch {
      status.textContent = t("Use the browser menu to install TimeAtlas.", "请使用浏览器菜单安装 TimeAtlas。");
    } finally {
      busy = false;
      render();
    }
  }, { signal });
  for (const media of [standalone, minimal, fullscreen]) media.addEventListener("change", render, { signal });
  window.addEventListener("dwk-language", render, { signal });
  window.addEventListener("pageshow", render, { signal });
  render();
}
