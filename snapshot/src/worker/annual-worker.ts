import { annual, type AnnualJob } from "../domain/annual";
// Use the exact same local UMD asset as the cards, even on first offline use.
importScripts(
  new URL(
    "../vendor/astronomy.browser.min.js" + self.location.search,
    self.location.href,
  ).href,
);
self.onmessage = ({ data }: MessageEvent<AnnualJob>) => {
  const it = annual(data);
  function next() {
    try {
      const batch = it.next();
      self.postMessage({ id: data.id, batch: batch.value, done: batch.done });
      if (!batch.done) setTimeout(next, 0);
    } catch (e) {
      self.postMessage({ id: data.id, error: String(e) });
    }
  }
  next();
};
