/// <reference lib="webworker" />
declare const VERSION: string;
declare const manifest: Record<string, string>;
type Mode = "first" | "update" | "check" | "fill" | "repair";
declare const self: ServiceWorkerGlobalScope;
const worker = self;
const PREFIX =
  "everyday-kit-timeatlas-" + new URL(worker.registration.scope).pathname + "-";
const CACHE = PREFIX + VERSION;
const ROOT = new URL("./", worker.location.href),
  INDEX = new URL("index.html?v=" + VERSION, ROOT).href;
const assets = new Map(
  Object.entries(manifest).map(([path, hash]) => [
    new URL(path, ROOT).href,
    hash,
  ]),
);
const pending = new Map<string, Promise<Response>>();
async function verified(response: Response | undefined, url: string) {
  if (!response?.ok || response.redirected) return false;
  const bytes = await response.clone().arrayBuffer();
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return (
    Array.from(new Uint8Array(digest), (v) =>
      v.toString(16).padStart(2, "0"),
    ).join("") === assets.get(url)
  );
}
async function resource(cache: Cache, url: string, mode: Mode, demand = false) {
  // Only the first install can use this release's already downloaded HTTP responses.
  if (mode !== "update" && mode !== "first") {
    const cached = await cache.match(url);
    if (await verified(cached, url)) return cached!;
    if (cached) await cache.delete(url);
  }
  if (mode === "check") throw Error("Missing " + url);
  if (!pending.has(url)) {
    const task = (async () => {
      let response = await fetch(url, {
        priority: demand ? "high" : "low",
        cache: ["first", "fill"].includes(mode) ? "default" : "reload",
      });
      if (!(await verified(response, url))) {
        if (!["first", "fill"].includes(mode))
          throw Error("Wrong release: " + url);
        response = await fetch(url, { cache: "reload" });
        if (!(await verified(response, url)))
          throw Error("Wrong release: " + url);
      }
      await cache.put(url, response.clone());
      return response;
    })();
    pending.set(
      url,
      task.finally(() => pending.delete(url)),
    );
  }
  return (await pending.get(url)!).clone();
}
async function report(count: number, state: string) {
  const windows = await worker.clients.matchAll({
    type: "window",
    includeUncontrolled: true,
  });
  for (const client of windows)
    if (client.url.startsWith(ROOT.href))
      client.postMessage({
        type: "atlas-cache",
        version: VERSION,
        count,
        total: assets.size,
        state,
        urls: state === "ready" ? [...assets.keys()] : undefined,
      });
}
// Only the document, entry, stylesheet and fonts are essential for first install.
const isDeferred = (url: string) =>
  !/\/(?:index\.html|assets\/(?:index|style)-[^/]+\.(?:css|js)|fonts\/[^/]+)\?/.test(
    url,
  );
let scan: Promise<void> | null = null;
function prepare(mode: Mode): Promise<void> {
  if (scan) {
    // A reconnect can arrive while a scan started offline is still running.
    // Recheck after it settles instead of losing the repair request.
    const current = scan;
    if (mode === "repair" || mode === "check")
      return current.catch(() => prepare(mode));
    return current;
  }
  let count = 0;
  scan = (async () => {
    await report(0, "preparing");
    const cache = await caches.open(CACHE);
    // A first install can activate with clocks and the generic skyline. Never
    // depend on CacheStorage surviving a rejected WebKit install.
    const core = mode === "first";
    const queue = [...assets.keys()].filter((url) => !core || !isDeferred(url));
    const target = queue.length;
    async function run() {
      while (queue.length) {
        const url = queue.shift()!;
        try {
          await resource(cache, url, mode);
          count++;
        } catch {
          /* Leave holes for the next recovery pass. */
        }
        if (count % 3 === 0) await report(count, "preparing");
      }
    }
    await Promise.all([run(), run(), run()]);
    const saved = await (await caches.open(CACHE)).keys();
    const stored = new Set(saved.map((k) => k.url));
    const ok =
      count === target &&
      [...assets.keys()].every(
        (url) => stored.has(url) || (core && isDeferred(url)),
      );
    if (!ok) throw Error("Incomplete TimeAtlas cache");
    await report(count, core ? "preparing" : "ready");
  })()
    .catch(async (error) => {
      await report(count, "incomplete");
      throw error;
    })
    .finally(() => {
      scan = null;
    });
  return scan;
}
worker.addEventListener("install", (event) => {
  const update = !!worker.registration.active;
  event.waitUntil(
    prepare(update ? "update" : "first").catch(async (error) => {
      await caches.delete(CACHE);
      throw error;
    }),
  );
});
worker.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      await worker.clients.claim();
      for (const name of await caches.keys())
        if (name.startsWith(PREFIX) && name !== CACHE)
          await caches.delete(name);
    })(),
  );
});
worker.addEventListener("message", (event) => {
  if (event.data?.type === "TIME_ATLAS_APPLY_UPDATE")
    event.waitUntil(
      prepare("check")
        .then(() => worker.skipWaiting())
        .catch(() => report(0, "invalid-update")),
    );
  if (event.data?.type === "atlas-fill")
    event.waitUntil(prepare("fill").catch(() => {}));
  if (event.data?.type === "atlas-repair")
    event.waitUntil(prepare("repair").catch(() => {}));
});
worker.addEventListener("fetch", (event) => {
  const req = event.request,
    url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== ROOT.origin) return;
  const key =
    req.mode === "navigate" &&
    [ROOT.pathname, new URL(INDEX).pathname].includes(url.pathname)
      ? INDEX
      : url.href;
  if (!assets.has(key)) return;
  event.respondWith(
    (async () => {
      try {
        const cache = await caches.open(CACHE);
        return await resource(cache, key, "repair", true);
      } catch {
        await report(0, "incomplete");
        // A newer deployment can replace an evicted shell only as a whole navigation.
        if (key === INDEX) return fetch(req);
        // Storage may be unavailable even though this deployment is reachable.
        const network = await fetch(req);
        return (await verified(network, key)) ? network : Response.error();
      }
    })(),
  );
});

export {};
