import "./styles/site.css";
import "./styles/atlas.css";
import { initTheme } from "./ui/theme";
import { mount } from "./ui/application";
import { mountPwa } from "./services/pwa";
import { mountInstallGuide } from "./ui/install-guide";
const lifetime = new AbortController();
const { signal } = lifetime;
// WebKit may allow pinch zoom despite the viewport declaration.
document.addEventListener("gesturestart", (event) => event.preventDefault(), {
  passive: false,
  signal,
});
initTheme(signal);
mountInstallGuide(signal);
const app = mount(signal);
if (import.meta.env.PROD) mountPwa(signal);
window.addEventListener(
  "pagehide",
  (event) => {
    if (event.persisted) return;
    lifetime.abort();
    app.dispose();
  },
  { signal },
);
