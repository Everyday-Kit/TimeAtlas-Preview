import { svg } from "../ui/dom";
import type { Clock } from "../domain/types";

declare global {
  interface Window {
    atlasPainted: Promise<{ selected: Promise<void[]> | undefined }>;
  }
}
interface Artwork {
  path: string;
  detailPath: string;
  maskPath?: string;
  outline: boolean;
  sky: { stars: number[][]; [key: string]: unknown };
}
type Bundle = Record<string, Artwork>;
export function createArtwork(
  signal: AbortSignal,
  getCards: () => { c: Clock; a: HTMLElement }[],
) {
  let skySequence = 0;
  function outlineSky(c: Artwork) {
    const s = svg("svg", {
      class: "atlas-sky atlas-outline",
      viewBox: "0 0 360 105",
      preserveAspectRatio: "xMidYMax meet",
      "aria-hidden": "true",
    });
    const { stars } = c.sky;
    const group = (cls: string, attrs: Record<string, unknown> = {}) =>
      svg("g", {
        class: cls,
        fill: "none",
        stroke: "currentColor",
        "stroke-width": 1.4,
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        ...attrs,
      });
    const night = group("atlas-night-art");
    for (const [x, y] of stars)
      night.append(
        svg("path", {
          class: "atlas-star",
          d: "M0 -3L1 0 0 3 -1 0Z",
          transform: "translate(" + x + " " + y + ")",
        }),
      );
    const buildings = group("atlas-outline-buildings", {
      "stroke-width": 1.65,
    });
    buildings.append(
      svg("path", { d: c.path }),
      svg("path", { d: c.detailPath, "stroke-width": 1.1 }),
    );
    const maskId = "atlas-outline-mask-" + ++skySequence;
    const defs = svg("defs"),
      mask = svg("mask", {
        id: maskId,
        maskUnits: "userSpaceOnUse",
        maskContentUnits: "userSpaceOnUse",
        x: 0,
        y: -40,
        width: 360,
        height: 145,
        "mask-type": "luminance",
      });
    mask.append(
      svg("rect", { x: 0, y: -40, width: 360, height: 145, fill: "white" }),
    );
    if (c.maskPath)
      mask.append(
        svg("path", {
          d: c.maskPath,
          fill: "black",
          stroke: "black",
          "stroke-width": 1.65,
          "stroke-linejoin": "round",
        }),
      );
    for (const d of [c.path, c.detailPath])
      if (d)
        mask.append(
          svg("path", {
            d,
            fill: "none",
            stroke: "black",
            "stroke-width": 2.5,
            "stroke-linecap": "round",
            "stroke-linejoin": "round",
          }),
        );
    defs.append(mask);
    const skyLayer = svg("g", { mask: "url(#" + maskId + ")" });
    const clouds = group("atlas-clouds atlas-outline-clouds", {
      "stroke-width": 0.9,
    });
    clouds.append(
      svg("path", {
        d: "M12 21q7-7 15-2q6-8 17-3q10-1 15 6M271 25q8-7 18-2q6-8 16-3q11 0 16 6",
      }),
    );
    skyLayer.append(clouds, night);
    s.append(defs, skyLayer, buildings);
    return s;
  }
  const genericCityArt: Artwork = {
    outline: true,
    path: "M8 85H352M15 85V65H34V49H51V85M51 85V62H65V35H89V85M89 85V70H105V52H120V85M120 85V32H137V21H153V32H170V85M170 85V61H186V44H202V85M202 85V57H218V85M218 85V38H232V25H250V38H264V85M264 85V63H280V48H298V85M298 85V66H314V55H332V85M137 21V13H153V21M145 13V5",
    detailPath:
      "M70 48H84M70 61H84M126 43H164M126 58H164M126 73H164M145 33V85M225 50H257M225 65H257M240 39V85M10 96Q90 91 170 96T350 96",
    maskPath:
      "M15 85V65H34V49H51V62H65V35H89V70H105V52H120V32H137V21H153V32H170V61H186V44H202V57H218V38H232V25H250V38H264V63H280V48H298V66H314V55H332V85Z M137 21V13H153V21Z",
    sky: {
      sun: [190, 16],
      dawn: [25, 31],
      dusk: [322, 34],
      moon: [190, 16],
      stars: [
        [18, 11],
        [57, 13],
        [108, 10],
        [275, 12],
        [338, 10],
      ],
    },
  };
  const release = document.querySelector<HTMLMetaElement>(
    'meta[name="time-atlas-version"]',
  )!.content;
  const bundles = new Map<string, Bundle>(),
    requests = new Map<string, Promise<Bundle>>(),
    artQueue: {
      key: string;
      resolve: (b: Bundle) => void;
      reject: (e: unknown) => void;
    }[] = [];
  let loading = 0,
    painted = false;
  function pump() {
    while (loading < 2 && artQueue.length) {
      const { key, resolve, reject } = artQueue.shift()!;
      loading++;
      fetch("./art/" + key + ".json?v=" + release, { signal })
        .then((response) => {
          if (!response.ok) throw Error("Artwork unavailable");
          return response.json();
        })
        .then((data) => {
          if (bundles.size >= 4) bundles.delete(bundles.keys().next().value!);
          bundles.set(key, data);
          resolve(data);
        })
        .catch(reject)
        .finally(() => {
          requests.delete(key);
          loading--;
          pump();
        });
    }
  }
  function bundle(key: string) {
    if (bundles.has(key)) return Promise.resolve(bundles.get(key)!);
    if (!requests.has(key))
      requests.set(
        key,
        new Promise((resolve, reject) =>
          artQueue.push({ key, resolve, reject }),
        ),
      );
    pump();
    return requests.get(key)!;
  }
  async function enhance({ c, a }: { c: Clock; a: HTMLElement }) {
    if (a.dataset.art === "ready") return;
    if (c.type === "zone" || c.type === "fixed") {
      try {
        const { render } = await import("./zone-art");
        if (!a.isConnected || a.dataset.art === "ready") return;
        a.querySelector(".atlas-sky")!.replaceWith(render(c, svg));
        a.dataset.art = "ready";
      } catch {
        /* Keep generic art and retry on reconnect. */
      }
      return;
    }
    if (!c.bundle) return;
    try {
      const art = (await bundle(c.bundle))[c.id];
      if (!a.isConnected || !art?.outline || a.dataset.art === "ready") return;
      a.querySelector(".atlas-sky")!.replaceWith(outlineSky(art));
      a.dataset.art = "ready";
      a.dispatchEvent(new Event("atlas-art", { bubbles: true }));
    } catch {
      if (a.isConnected && !a.dataset.art) {
        a.querySelector(".atlas-sky")!.replaceWith(outlineSky(genericCityArt));
        a.dataset.art = "fallback";
        a.dispatchEvent(new Event("atlas-art", { bubbles: true }));
      }
    }
  }
  function loadSelected() {
    if (painted) return Promise.all(getCards().map(enhance));
  }
  for (const event of ["online", "atlas-cached", "pageshow"])
    window.addEventListener(event, loadSelected, { signal });
  document.addEventListener(
    "visibilitychange",
    () => {
      if (!document.hidden) loadSelected();
    },
    { signal },
  );
  window.atlasPainted = new Promise<{ selected: Promise<void[]> | undefined }>(
    (resolve) =>
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          performance.mark("atlas-interactive");
          painted = true;
          resolve({ selected: loadSelected() });
        }),
      ),
  );
  // Keep clocks independent of the ephemeris, including during interrupted preparation.
  const scripts = new Map<string, Promise<void>>();
  function deferredScript(path: string) {
    if (!scripts.has(path))
      scripts.set(
        path,
        new Promise((resolve, reject) => {
          const script = document.createElement("script");
          script.src = "./" + path + "?v=" + release;
          script.onload = () => resolve();
          script.onerror = () => {
            scripts.delete(path);
            script.remove();
            reject(Error(path));
          };
          document.head.append(script);
        }),
      );
    return scripts.get(path);
  }
  async function initAstronomy() {
    try {
      await deferredScript("vendor/astronomy.browser.min.js");

      window.dispatchEvent(new Event("atlas-astronomy"));
    } catch {
      /* Retry with the same release after recovery. */
    }
  }
  window.atlasPainted.then(initAstronomy);
  for (const event of ["online", "atlas-cached"])
    window.addEventListener(event, initAstronomy, { signal });
  document.addEventListener(
    "visibilitychange",
    () => {
      if (painted && !document.hidden && !window.Astronomy) initAstronomy();
    },
    { signal },
  );
  function sky(c: Clock) {
    if (c.bundle) {
      const art = bundles.get(c.bundle)?.[c.id];
      if (art) return outlineSky(art);
      // First paint only needs the two outline strokes. Avoid building then discarding
      // masks, animated stars and 8 solar rays on every unhydrated card.
      const slot = svg("svg", {
        class: "atlas-sky atlas-outline",
        viewBox: "0 0 360 105",
        preserveAspectRatio: "xMidYMax meet",
        "aria-hidden": "true",
        fill: "none",
        stroke: "currentColor",
        "stroke-linejoin": "round",
      });
      slot.append(
        svg("path", { d: genericCityArt.path, "stroke-width": 1.65 }),
        svg("path", { d: genericCityArt.detailPath, "stroke-width": 1.1 }),
      );
      return slot;
    }

    return outlineSky(genericCityArt);
  }
  // Export independent of visible cards, including off-screen meeting cities.
  async function exportSky(c: Clock) {
    if (c.bundle) {
      try {
        const art = (await bundle(c.bundle))[c.id];
        if (art?.outline) return outlineSky(art);
      } catch {
        // Missing offline artwork must not prevent exporting clocks.
      }
      return outlineSky(genericCityArt);
    }
    if (c.type === "zone" || c.type === "fixed") {
      try {
        return (await import("./zone-art")).render(c, svg);
      } catch {
        /* Generic fallback. */
      }
    }
    return sky(c);
  }
  return { sky, loadSelected, bundles, exportSky, initAstronomy };
}
