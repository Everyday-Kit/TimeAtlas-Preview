/* Decorative clock illustrations. Geometry is independent of the instant and DST.
 * The card supplies the palette, period and motion preferences via CSS. */

"use strict";

import type { Regional, Fixed } from "../domain/types";
import type { svg as factory } from "../ui/dom";
type Attrs = Record<string, unknown>;
export function render(clock: Regional | Fixed, svg: typeof factory) {
  const canvas = svg("svg", {
    class: "atlas-sky atlas-zone-sky",
    viewBox: "0 0 360 105",
    preserveAspectRatio: "xMidYMax meet",
    "aria-hidden": "true",
    fill: "none",
    stroke: "currentColor",
    "stroke-width": 1.55,
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
  });
  function add<K extends keyof SVGElementTagNameMap>(
    parent: SVGElement,
    tag: K,
    attrs: Attrs,
  ) {
    const node = svg(tag, attrs);
    parent.append(node);
    return node;
  }
  const group = (parent: SVGElement, attrs: Attrs = {}) =>
    add(parent, "g", attrs);
  const path = (parent: SVGElement, d: string, attrs?: Attrs) =>
    add(parent, "path", { d, ...attrs });
  const circle = (
    parent: SVGElement,
    cx: number,
    cy: number,
    r: number,
    attrs?: Attrs,
  ) => add(parent, "circle", { cx, cy, r, ...attrs });
  // Card-coloured silhouettes mask previous layers without per-instance fragment IDs.
  const paper = { class: "atlas-zone-paper" };
  const ink = { fill: "currentColor", stroke: "none" };
  const sky = group(canvas, { "stroke-width": 1.1 });
  const terrain = group(canvas, { "stroke-width": 1.15, opacity: 0.58 });
  const front = group(canvas);
  const ridge = (d: string) => path(terrain, d, paper);
  const shape = (d: string) => path(front, d, paper);
  const line = (d: string) => path(front, d);
  const detail = (d: string) =>
    path(front, d, { "stroke-width": 1, opacity: 0.87 });
  const range = (n: number, draw: (i: number) => string) =>
    Array.from({ length: n }, (_, i) => draw(i)).join("");

  function atmosphere(x: number, y: number) {
    // A faint graduated arc ties the different landscapes to the instrument.
    const band = group(sky, { opacity: 0.38 });
    path(band, "M12 66Q180 -46 348 66");
    path(
      band,
      range(25, (i) => {
        const t = i / 24,
          h = i % 3 ? 2.5 : 5;
        return (
          "M" +
          (12 + 14 * i) +
          " " +
          (66 - 224 * t * (1 - t)).toFixed(2) +
          "l" +
          ((1 - 2 * t) * h * 0.65).toFixed(2) +
          " " +
          h
        );
      }),
    );
    path(
      sky,
      "M12 32q6-6 14-4q9-11 20-1q8-2 14 5M292 33q7-7 15-5q10-12 22-1q9-1 15 6",
      { class: "atlas-clouds" },
    );
    // Without geographic coordinates, do not depict an invented sun or moon.
    const night = group(sky, { class: "atlas-night-art" });
    for (const [sx, sy] of [
      [24, 12],
      [115, 9],
      [242, 10],
      [332, 16],
      [282, 41],
      [51, 46],
    ] as const) {
      if (Math.hypot(sx - x, sy - y) > 16)
        path(night, "M0 -2.5V2.5M-2.5 0H2.5", {
          class: "atlas-star",
          transform: "translate(" + sx + " " + sy + ")",
        });
    }
  }
  function motif(
    x: number,
    y: number,
    scale: number,
    outline: string,
    inside?: string,
  ) {
    const transform = "translate(" + x + " " + y + ") scale(" + scale + ")";
    path(front, outline, {
      ...paper,
      transform,
      "vector-effect": "non-scaling-stroke",
    });
    if (inside)
      path(front, inside, {
        transform,
        "stroke-width": 1,
        "vector-effect": "non-scaling-stroke",
      });
  }
  const pine = (x: number, y: number, s = 1) =>
    motif(
      x,
      y,
      s,
      "M0 -36L-7 -22H-4L-10 -12H-6L-13 -3H13L6 -12H10L4 -22H7ZM0 -3V0",
      "M0 -20V-3",
    );
  const palm = (x: number, y: number, s = 1) =>
    motif(
      x,
      y,
      s,
      "M-2 0Q3 -17 -4 -35Q8 -20 2 0ZM-4 -35Q-14 -36 -21 -28Q-17 -40 -4 -35Q-11 -45 -20 -42Q-10 -51 -4 -35Q-3 -52 9 -49Q0 -45 -4 -35Q11 -47 17 -35Q8 -39 -4 -35Q10 -35 9 -23Q4 -31 -4 -35Z",
    );
  const house = (x: number, y: number, s = 1) =>
    motif(
      x,
      y,
      s,
      "M-13 0V-15L0 -26L13 -15V0Z",
      "M-13 -15H13M-8 -10h5v5h-5ZM3 0v-10h5V0",
    );
  const sail = (x: number, y: number, s = 1) =>
    motif(
      x,
      y,
      s,
      "M-14 -6H14L9 0H-9ZM-2 -10V-34L-12 -10ZM2 -10V-27Q11 -19 11 -10Z",
    );
  function city(x: number, base: number, blocks: [number, number, string?][]) {
    for (const [w, h, roof = "flat"] of blocks) {
      const top = base - h,
        mid = x + w / 2;
      let crown = "h" + w;
      if (roof === "slope") crown = "l" + w + " -8";
      if (roof === "spire")
        crown = "h3v-6H" + (mid - 2) + "l2 -12 2 12H" + (x + w - 3) + "v6h3";
      if (roof === "arc") crown = "q" + w / 2 + " -13 " + w + " 0";
      shape("M" + x + " " + base + "V" + top + crown + "V" + base + "Z");
      const pane = roof === "slope" || w < 13;
      detail(
        pane
          ? range(
              Math.floor((w - 1) / 4),
              (i) => "M" + (x + 4 + i * 4) + " " + (top + 4) + "V" + (base - 3),
            )
          : range(
              Math.floor((h - 3) / 5),
              (i) => "M" + (x + 3) + " " + (top + 5 + i * 5) + "h" + (w - 6),
            ),
      );
      x += w;
    }
  }
  function water(y = 81) {
    line("M9 " + y + "H351");
    detail(
      "M63 86h31m18 0h11m17 0h46m30 0h14m24 0h28M89 91h19m21 0h36m33 0h54M154 96h19m12 0h22",
    );
  }
  function northAmerica(variant: string) {
    switch (variant) {
      case "pacific":
        atmosphere(115, 41);
        ridge(
          "M8 56Q44 39 77 65Q97 54 125 67Q154 36 198 48T266 53Q309 33 352 61V81",
        );
        city(142, 81, [
          [14, 17],
          [17, 31],
          [14, 44, "spire"],
          [10, 26],
          [21, 50, "slope"],
          [16, 35],
          [15, 18],
          [12, 25],
        ]);
        shape("M8 56Q66 47 113 76L138 81H8M352 63Q321 58 274 81H352");
        pine(73, 65, 0.78);
        pine(90, 70, 0.54);
        sail(121, 82, 0.5);
        water();
        break;
      case "rockies":
        atmosphere(250, 34);
        ridge("M8 80L68 32L110 55L161 22L214 60L242 48L263 55L307 29L352 79");
        shape("M12 83L93 46L118 52L194 14L237 54L256 48L340 83Z");
        detail(
          "M133 45L156 41L166 46L184 32L198 38L205 31L224 42M194 14L186 25L187 30M118 52L151 78M230 76L256 48",
        );
        shape("M8 71Q77 60 171 86Q249 58 352 71V91H8");
        for (const [x, s] of [
          [85, 0.65],
          [108, 1.25],
          [128, 0.8],
          [235, 0.72],
          [257, 1.08],
          [277, 0.55],
        ] as const)
          pine(x, 91, s);
        detail("M103 96H169M186 96H239");
        break;
      case "plains":
        atmosphere(172, 35);
        ridge("M8 70Q66 59 125 69T249 68T352 70");
        city(190, 74, [
          [14, 10],
          [11, 16],
          [16, 25],
          [9, 15],
          [12, 21],
          [23, 12],
        ]);
        line("M8 74H352M94 99L167 74H180L252 99M172 77l-1 3m-1 5l-3 10");
        for (const [x, y, s] of [
          [118, 74, 1],
          [148, 74, 0.62],
        ] as const) {
          motif(
            x,
            y,
            s,
            "M-2 0L0 -31L2 0ZM0 -31L-4 -51L1 -43ZM0 -31L18 -25L9 -25ZM0 -31L-14 -17L-10 -26Z",
          );
        }
        detail("M14 81H127M232 80H345M64 89H103M254 89H299");
        break;
      case "eastern":
        atmosphere(105, 40);
        ridge(
          "M12 81V62H53V51H82V65H120V44H149V55H177V38H204V47H256V62H289V50H334V81",
        );
        city(177, 81, [
          [14, 24],
          [15, 45],
          [12, 31],
          [19, 51, "spire"],
          [15, 38],
          [12, 27],
          [16, 41, "spire"],
          [19, 34],
          [10, 18],
          [16, 30],
          [16, 15],
        ]);
        line(
          "M26 69H178M26 73H178M28 68Q58 57 74 35Q108 81 142 35Q157 60 178 68",
        );
        for (const x of [74, 142])
          motif(x, 81, 1, "M-3 0V-50H3V0Z", "M-3 -43H3");
        detail(
          "M49 58V69M60 50V69M88 50V69M98 56V69M108 58V69M118 56V69M128 50V69M157 55V69",
        );
        water();
        break;
      case "lighthouse":
        atmosphere(226, 35);
        ridge("M8 74Q44 61 74 70T139 65V81H8M262 81Q300 60 352 72V81");
        shape("M16 81L68 73L82 66L112 67L132 57L162 62L186 81Z");
        motif(
          139,
          60,
          1,
          "M-11 0L-6 -30H6L11 0ZM-9 -30V-34H9V-30ZM-6 -34V-44L0 -50L6 -44V-34Z",
          "M-6 -44H6M0 -50V-54M-8 -20H8M-9 -13H9M-2 0V-7H2V0",
        );
        detail(
          "M150 21L199 15M150 23L205 31M127 22L84 29M104 73L136 66L151 69",
        );
        sail(239, 81, 0.94);
        sail(271, 81, 0.5);
        water();
        break;
      case "alaska":
        atmosphere(98, 38);
        ridge("M8 81L51 45L96 70L128 29L150 47L204 22L241 44L277 20L352 81");
        shape("M28 81L106 57L128 59L183 8L211 37L225 33L274 68L295 62L334 81Z");
        detail(
          "M139 49L167 33L166 42L181 31L194 43L192 30L211 37L221 48L227 44L243 55M183 8L178 19L181 24L165 54L145 71M185 43L203 68",
        );
        shape("M8 69Q72 57 139 77T268 71L352 63V86H8");
        house(233, 86, 0.58);
        house(213, 86, 0.44);
        pine(256, 86, 0.75);
        detail("M75 90H182M104 95H151M183 94H237");
        break;
      case "volcanic":
        atmosphere(138, 34);
        ridge("M28 81Q116 73 155 51L194 35H213Q252 67 339 81");
        shape("M57 81Q133 78 188 47L208 32H229Q255 66 334 81Z");
        detail(
          "M208 32L194 54L166 67M221 40L246 65M18 89q6 -5 12 0t12 0t12 0M278 85q6 -5 12 0t12 0t12 0",
        );
        shape("M9 81Q101 60 150 81Z");
        palm(112, 77, 0.78);
        palm(87, 77, 1.28);
        water();
        break;
      case "mesas":
        atmosphere(169, 36);
        ridge(
          "M8 71L60 54L65 44H105L115 62L159 74H223L246 54H315L325 65L352 72V82H8",
        );
        shape(
          "M8 82L87 68L112 56L119 31H145L151 62L187 77L209 59L216 42H232L238 18H250L254 42H263L272 62L352 82Z",
        );
        detail(
          "M118 37H146M126 43L121 58M216 49H265M229 53L226 61M242 24L241 36M251 55L255 67M112 89H224M171 95H262",
        );
        for (const [x, s] of [
          [89, 1.2],
          [190, 0.72],
          [293, 0.85],
        ] as const)
          motif(
            x,
            85,
            s,
            "M-3 0V-12Q-13 -12 -13 -20V-26Q-10 -30 -8 -26V-20Q-8 -17 -3 -17V-35Q0 -40 3 -35V-23Q9 -23 9 -27V-31Q12 -35 14 -31V-26Q14 -18 3 -18V0Z",
          );
        break;
      case "fishing":
        atmosphere(176, 34);
        ridge(
          "M8 81L53 53L100 61L116 71L172 81M231 81L291 39L316 45L352 28V81",
        );
        shape(
          "M193 81L214 71L235 67L242 49L267 45L276 31L294 27L300 33L326 30L352 51V81Z",
        );
        detail(
          "M264 61L272 48L282 45L286 37M281 57L298 44L307 45M318 63L334 55",
        );
        house(92, 74, 0.8);
        house(117, 74, 1);
        house(143, 74, 0.72);
        line("M48 74H174M78 74V81M104 74V81M134 74V81M160 74V81");
        motif(
          189,
          86,
          1,
          "M-20 -10H22L14 0H-12ZM-11 -10V-21H4V-10Z",
          "M-14 -21H7M-6 -20V-11M13 -10V-41L-4 -28M13 -36L20 -20",
        );
        line("M9 81H172M207 81H351");
        detail("M94 86H145M119 92H184M198 91H267M174 96H223");
        break;
      default:
        return false;
    }
  }

  function arcade(x: number, base: number, n: number, width: number) {
    const h = width * 0.46;
    shape(
      "M" +
        x +
        " " +
        base +
        "v-" +
        h +
        "h" +
        n * width +
        "v" +
        h +
        range(
          n,
          () =>
            "h-3q-" +
            (width - 6) / 2 +
            " -" +
            h * 1.64 +
            " -" +
            (width - 6) +
            " 0h-3",
        ) +
        "Z",
    );
    detail("M" + x + " " + (base - h - 3) + "h" + n * width);
  }
  const dome = (x: number, y: number, s = 1) =>
    motif(
      x,
      y,
      s,
      "M-20 0V-26H-17Q-25 -40 -6 -49L0 -55L6 -49Q25 -40 17 -26H20V0Z",
      "M0 -55V-62M-17 -26H17M-20 -22H20M-9 -26Q-14 -42 0 -55Q14 -42 9 -26M-8 0V-10A8 8 0 0 1 8 -10V0",
    );
  const steeple = (x: number, y: number, s = 1) =>
    motif(
      x,
      y,
      s,
      "M-8 0V-40H-11L-5 -51L0 -78L5 -51L11 -40H8V0Z",
      "M-8 -35H8M-3 -14V-25Q0 -31 3 -25V-14ZM0 -59V-41",
    );
  function europe(variant: string) {
    switch (variant) {
      case "clock":
        atmosphere(211, 34);
        ridge(
          "M9 81V66H45V58H92V48H164V60H184V52H207V69H253V53H271V47H284V65H352V81",
        );
        shape("M43 81V59H62V46L67 34L72 46V59H91V52H144V58H172V81Z");
        detail(range(13, (i) => "M" + (51 + 8 * i) + " 65v11"));
        motif(
          130,
          81,
          1,
          "M-12 0V-43H-15V-47H-11V-56H-8L0 -73L8 -56H11V-47H15V-43H12V0Z",
          "M0 -73V-77M-11 -47H11M-12 -21H12M-6 -17V0M0 -17V0M6 -17V0",
        );
        circle(front, 130, 49, 8);
        line("M130 43V49L135 51");
        arcade(151, 81, 4, 38);
        water();
        break;
      case "coast":
        atmosphere(209, 34);
        ridge("M9 81V37Q78 24 177 73L223 81M275 81Q299 57 352 64V81");
        for (const [x, y, s] of [
          [73, 59, 0.84],
          [96, 61, 1],
          [120, 67, 0.9],
          [148, 73, 0.88],
        ] as const)
          house(x, y, s);
        shape("M8 48L54 52L98 63L173 72L210 81H8");
        for (const [x, s] of [
          [83, 1.05],
          [109, 0.9],
          [137, 1.22],
          [165, 0.88],
          [187, 0.75],
        ] as const)
          house(x, 81, s);
        detail("M70 61H96M99 65H119M122 57H152M154 65H176M178 67H196");
        sail(244, 81, 1.18);
        sail(288, 81, 0.64);
        water();
        break;
      case "arches":
        atmosphere(70, 16);
        ridge("M9 80L49 53L112 68L209 32L242 51L277 40L352 69V81");
        for (const [x, y, s] of [
          [114, 68, 1.13],
          [145, 68, 1.3],
          [176, 68, 1],
          [205, 68, 1.2],
          [239, 68, 1.4],
          [272, 68, 1.08],
        ] as const)
          house(x, y, s);
        steeple(162, 68, 0.77);
        shape("M47 81V65H123V81ZM244 81V65H322V81Z");
        arcade(108, 81, 3, 48);
        detail("M56 71H93M270 71H310M59 76H81M285 76H301");
        water();
        break;
      case "spires":
        atmosphere(289, 16);
        ridge("M10 81V63L64 44L112 68L177 38L245 51L295 38L347 61V81");
        dome(119, 81, 0.76);
        steeple(153, 81, 0.93);
        steeple(240, 81, 0.78);
        dome(270, 81, 0.54);
        shape(
          "M56 81V72L82 59L105 72L141 58L160 68H226L253 63L292 70L309 60L333 73V81Z",
        );
        dome(194, 81, 1.1);
        dome(163, 81, 0.56);
        dome(225, 81, 0.56);
        detail("M82 87H275M120 92H241M156 97H203");
        break;
      default:
        return false;
    }
  }
  function eastAsia(variant: string) {
    switch (variant) {
      case "towers":
        atmosphere(70, 16);
        ridge(
          "M8 81L51 48L68 56L109 47L139 61L180 39L230 64L269 37L298 54L315 45L352 68V81",
        );
        city(74, 81, [
          [19, 16],
          [14, 25],
          [17, 38, "arc"],
          [14, 27],
          [26, 55, "slope"],
          [17, 34],
          [27, 63, "arc"],
          [11, 25],
          [20, 42],
          [12, 29],
          [18, 19],
        ]);
        detail("M214 18Q200 44 222 81M125 63L133 58M232 42V78M239 42V78");
        line("M16 81H344");
        detail("M60 87H151M173 87H301M123 93H242");
        break;
      case "harbour":
        atmosphere(250, 34);
        ridge(
          "M8 81V54L33 49L71 29L113 46L143 26L175 42L195 37L241 54L294 31L322 46L351 52V81",
        );
        city(38, 75, [
          [12, 17],
          [12, 24],
          [11, 14],
          [16, 29],
          [9, 24],
          [14, 19],
          [11, 31],
          [16, 20],
          [13, 30],
          [12, 23],
          [18, 46, "arc"],
          [14, 31],
          [12, 22],
          [11, 32],
          [14, 26],
          [10, 16],
          [16, 23],
          [12, 20],
          [15, 14],
          [16, 22],
        ]);
        shape("M119 75V32L141 46V75ZM110 75V53L119 46V75Z");
        line("M119 32V21M124 35V24M119 46L141 65M141 46L119 65");
        detail(
          "M15 75H350M109 78H148M165 78H186M233 78H281M108 84H160M233 87H268M132 92H210M179 97H202",
        );
        motif(
          205,
          86,
          0.85,
          "M-21 -6H21L16 0H-16ZM-15 -6V-12H15V-6ZM-9 -12V-17H9V-12Z",
          "M-11 -9H11M0 -17V-21",
        );
        break;
      case "volcano":
        atmosphere(289, 16);
        ridge("M10 81L83 51L157 67L194 47L254 61L297 48L350 72V81");
        shape("M44 81Q141 55 162 20L183 20Q215 61 313 81Z");
        detail(
          "M136 45L154 37L151 46L171 33L183 41L184 34L205 46M158 53L122 68M210 54L242 69",
        );
        city(79, 81, [
          [16, 14],
          [10, 21],
          [16, 11],
          [13, 18],
          [14, 15],
          [17, 22],
          [17, 13],
          [10, 18],
          [18, 11],
          [12, 17],
          [13, 23],
          [18, 14],
          [20, 10],
        ]);
        motif(
          243,
          81,
          0.68,
          "M-16 0L-8 -28H-12V-34H-6L0 -71L6 -34H12V-28H8L16 0Z",
          "M-7 0L9 -23M7 0L-9 -23M0 -71V-82",
        );
        line("M28 81H332");
        detail("M91 87H161M180 87H266M136 93H222");
        break;
      case "river":
        atmosphere(124, 34);
        ridge(
          "M9 81L55 40L74 55L108 48L148 62L201 29L246 55L269 46L324 32L351 56V81",
        );
        ridge("M8 81Q115 28 195 67Q297 39 352 66V81");
        city(108, 73, [
          [17, 12],
          [15, 23],
          [11, 18],
          [16, 31],
          [12, 17],
          [23, 29, "slope"],
          [19, 21],
          [11, 26],
          [14, 13],
        ]);
        motif(
          263,
          64,
          0.7,
          "M-4 0L-2 -36H-8L-10 -46H10L8 -36H2L4 0Z",
          "M0 -46V-71M-8 -41H8",
        );
        shape("M223 79Q246 44 293 58L352 69V81H223");
        line(
          "M8 72H306M8 76H318M85 76V83M117 76V83M149 76V83M181 76V83M213 76V83",
        );
        detail(
          "M32 85H116M131 85H198M214 85H304M99 91H175M199 91H266M146 96H204",
        );
        break;
      default:
        return false;
    }
  }

  function groves(x: number, y: number, s = 1) {
    motif(
      x,
      y,
      s,
      "M-23 -5Q-30 -18 -16 -20Q-17 -35 -4 -32Q4 -42 12 -30Q26 -30 22 -17Q31 -6 15 -6Z",
      "M-11 0V-16L-18 -21M-11 -10L-5 -18M6 0V-24M6 -13L14 -21",
    );
  }
  function southeastAsia(variant: string) {
    if (variant !== "gardens") return false;
    atmosphere(70, 16);
    ridge("M8 81V67Q84 46 162 67Q233 45 351 65V81");
    city(198, 81, [
      [12, 33],
      [17, 48, "arc"],
      [11, 24],
      [18, 39, "slope"],
      [12, 20],
      [10, 27],
    ]);
    for (const x of [147, 166, 185])
      motif(x, 81, 1, "M-6 0Q-1 -28 -7 -42H6L8 0Z", "M0 -38L3 -3");
    shape("M129 39Q150 29 205 33L194 39Z");
    for (const [x, s] of [
      [77, 0.7],
      [101, 1.15],
      [124, 0.85],
    ] as const) {
      motif(
        x,
        81,
        s,
        "M-3 0Q-1 -29 -17 -37Q0 -34 17 -37Q1 -29 3 0Z",
        "M-16 -37Q0 -32 16 -37M-9 -36L0 -23L9 -36M0 -24V-36",
      );
    }
    groves(293, 81, 0.67);
    palm(273, 81, 0.86);
    shape("M18 81Q42 64 77 78Q93 66 116 81Z");
    water();
  }
  function southAsia(variant: string) {
    if (variant !== "domes") return false;
    atmosphere(289, 16);
    ridge("M8 81Q61 44 119 67T224 65T351 67V81");
    for (const x of [114, 246])
      motif(
        x,
        81,
        1,
        "M-6 0L-4 -41H-8V-45H-5V-51Q-8 -58 0 -63Q8 -58 5 -51V-45H8V-41H4L6 0Z",
        "M0 -63V-69M-5 -51H5M-5 -19H5M-5 -23H5",
      );
    dome(142, 79, 0.61);
    dome(218, 79, 0.61);
    dome(180, 78, 1.1);
    shape("M122 81V59H156V46H204V59H238V81Z");
    detail(
      "M156 59V81M204 59V81M165 81V62Q180 39 195 62V81M172 81V65Q180 52 188 65V81" +
        range(
          2,
          (i) =>
            "M" + (128 + 82 * i) + " 81v-12q4 -9 8 0v12m6 0v-12q4 -9 8 0v12",
        ),
    );
    groves(73, 81, 0.87);
    palm(91, 81, 0.88);
    groves(287, 81, 0.95);
    palm(270, 81, 1.04);
    line("M34 81H323M95 86H265");
    detail("M134 91H167L156 99M226 91H193L204 99");
  }
  function australia(variant: string) {
    switch (variant) {
      case "west":
        atmosphere(158, 39);
        ridge("M8 74Q72 64 112 70T199 71Q271 52 352 68V81H8");
        city(195, 75, [
          [12, 14],
          [15, 28],
          [17, 18],
          [14, 38, "slope"],
          [21, 26],
          [10, 17],
          [18, 12],
        ]);
        shape("M352 59Q328 58 288 71L147 82H352");
        sail(109, 79, 0.91);
        line("M9 79H181");
        detail(
          "M68 84H149M116 90H167M232 85H311M151 96Q198 84 245 88M206 97L274 93",
        );
        break;
      case "inland":
        atmosphere(202, 36);
        ridge("M8 75Q91 6 184 64Q216 43 260 56Q306 30 352 60V78");
        ridge("M8 74Q97 39 163 70Q226 44 352 69V83H8");
        city(122, 79, [
          [17, 12],
          [17, 23],
          [10, 14],
          [16, 29],
          [12, 16],
          [12, 20],
          [11, 24],
          [24, 11],
        ]);
        shape("M8 83Q62 65 172 83T352 74");
        motif(
          101,
          83,
          1,
          "M-1 0L-2 -20L-18 -31L-4 -26L-7 -38L1 -25L17 -34L4 -19L2 0ZM-32 -29Q-45 -41 -22 -42Q-15 -58 5 -47Q24 -53 26 -42Q45 -37 31 -29Q9 -26 3 -34Q-9 -25 -32 -29Z",
        );
        detail(
          "M76 93Q158 78 231 95M179 86Q250 99 294 87M261 82l-6 -11m6 11l1 -17m0 17l8 -9M135 87l-4 -7m4 7l3 -6",
        );
        break;
      case "sails":
        atmosphere(241, 33);
        ridge(
          "M8 81V61L42 51L59 59L77 46L125 66L174 54L201 68L243 58L292 66L328 45L352 49V81",
        );
        line("M51 66H225M51 70H225M70 66Q139 -19 208 66M70 66Q139 0 208 66");
        for (const x of [70, 208])
          motif(x, 81, 1, "M-6 0L-5 -28H5L6 0Z", "M-5 -24H5");
        detail(
          range(11, (i) => {
            const x = 84 + 11 * i;
            return (
              "M" + x + " 66V" + (33 + 33 * ((x - 139) / 69) ** 2).toFixed(2)
            );
          }),
        );
        shape(
          "M185 79Q182 56 159 49Q198 47 218 79ZM207 79Q212 55 187 35Q224 39 238 79ZM231 79Q246 48 277 49Q255 57 252 79Z",
        );
        shape("M171 81L179 75H264L272 81Z");
        water();
        break;
      case "tropics":
        atmosphere(191, 42);
        ridge("M8 74Q57 63 78 74H212Q258 50 352 58V81H8");
        shape("M8 67Q82 55 163 83H8M352 62Q268 61 226 81H352");
        palm(85, 73, 1.29);
        palm(118, 77, 0.87);
        groves(283, 73, 0.68);
        palm(260, 75, 0.95);
        palm(305, 70, 1.12);
        line("M141 76H238M85 84H233");
        detail(
          "M83 89Q160 83 196 92T288 88M140 97Q179 91 215 97M181 81H208M219 87H261",
        );
        break;
      case "bend":
        atmosphere(160, 32);
        ridge("M8 81Q64 28 167 65Q295 32 351 68V81");
        city(214, 72, [
          [16, 28],
          [15, 39, "arc"],
          [13, 24],
          [17, 40, "slope"],
          [12, 21],
        ]);
        shape(
          "M8 79Q98 61 190 74Q234 82 160 99L102 99Q190 84 164 80Q139 76 8 93M186 99Q265 85 230 74Q306 56 352 75V92Q288 75 186 99",
        );
        line(
          "M77 62H252M77 66H252M95 62L116 41H148L169 62L190 41H214L235 62M116 41V80M148 41V78M190 41V75M214 41V76",
        );
        detail(
          "M116 62L132 41L148 62M190 62L202 41L214 62M111 89L151 84M198 91L213 85M182 95L171 98",
        );
        groves(92, 81, 0.82);
        groves(265, 78, 0.97);
        groves(289, 81, 0.68);
        break;
      default:
        return false;
    }
  }
  function oceania(variant: string) {
    if (variant !== "fjord") return false;
    atmosphere(183, 33);
    ridge("M8 81L76 28L104 53L127 37L169 62L202 45L216 52L261 24L339 81");
    shape(
      "M8 25L52 47L79 23L111 34L147 71L182 81H8M352 43L312 56L272 14L257 32L239 39L209 72L184 81H352",
    );
    detail(
      "M79 23L91 55L111 68M111 34L109 50L133 66M272 14L282 43L278 53L301 68M264 39L236 63",
    );
    shape("M8 50Q47 55 74 69L151 85H8M352 54Q286 60 250 77L204 86H352");
    pine(84, 81, 0.64);
    pine(97, 82, 0.46);
    pine(264, 81, 0.74);
    line("M141 81H228");
    detail("M77 90H150M171 86H195M141 95H224M211 90H287M172 99H190");
  }

  // Zero is straight up. One hour occupies ten degrees, leaving an open
  // sector between the range endpoints. Quarter-hours never snap to a tick.
  function instrument(minutes: number) {
    const angle = minutes / 6;
    const at = (degrees: number, radius: number) => {
      const radians = (degrees * Math.PI) / 180;
      return [
        (radius * Math.sin(radians)).toFixed(3),
        (-radius * Math.cos(radians)).toFixed(3),
      ].join(" ");
    };
    const dial = group(front, { transform: "translate(184 52)" });
    const scale = group(dial, { "stroke-width": 1.1 });
    path(
      scale,
      "M-155 0H-49M49 0H155M-130 -5H-75M75 -5H130M-116 5H-83M83 5H116",
      { opacity: 0.45 },
    );
    // Both ends keep a sign. The active side receives a ring and a stronger stroke.
    for (const sign of [-1, 1]) {
      const active = sign === Math.sign(minutes);
      const marker = group(dial, {
        transform: "translate(" + sign * 65 + " 0)",
      });
      circle(marker, 0, 0, 11, paper);
      if (active) circle(marker, 0, 0, 14, { "stroke-width": 1.2 });
      path(marker, "M-5 0H5" + (sign > 0 ? "M0 -5V5" : ""), {
        "stroke-width": active ? 2.7 : 1.5,
        opacity: active ? 1 : 0.55,
      });
    }
    circle(scale, 0, 0, 47, { opacity: 0.45 });
    circle(scale, 0, 0, 33);
    const grid = group(scale, { opacity: 0.46 });
    for (const rx of [12, 23]) add(grid, "ellipse", { rx, ry: 33 });
    path(grid, "M-33 0H33M-28 -17Q0 -7 28 -17M-28 17Q0 7 28 17M0 -33V33");
    path(
      scale,
      range(27, (i) => {
        const a = (i - 12) * 10;
        return "M" + at(a, i % 3 ? 38 : 36) + "L" + at(a, 43);
      }),
    );
    path(dial, "M-3 -47L0 -43L3 -47Z", ink);
    if (minutes !== 0) {
      path(
        dial,
        "M0 -36A36 36 0 0 " + (minutes > 0 ? 1 : 0) + " " + at(angle, 36),
        { "stroke-width": 4, opacity: 0.42 },
      );
    }
    const hand = group(dial, { transform: "rotate(" + angle + ")" });
    path(hand, "M0 5V-36", { "stroke-width": 2.4 });
    circle(hand, 0, -36, 3.2, ink);
    circle(dial, 0, 0, 4, paper);
    circle(dial, 0, 0, 1.65, ink);
    // A centred zero mark stays separate from the moving needle.
    add(dial, "ellipse", {
      cx: 0,
      cy: 40,
      rx: 3.3,
      ry: 4.5,
      "stroke-width": minutes === 0 ? 2.4 : 1.2,
    });
  }
  if (clock.type === "fixed") {
    instrument(clock.fixedOffset);
    return canvas;
  }

  const families = new Map([
    ["northAmerica", northAmerica],
    ["southeastAsia", southeastAsia],
    ["southAsia", southAsia],
    ["australia", australia],
    ["oceania", oceania],
    ["europe", europe],
    ["eastAsia", eastAsia],
  ]);
  const draw = families.get(clock.artFamily);
  if (!draw || draw(clock.artVariant) === false) {
    atmosphere(180, 36);
    ridge("M9 81Q105 28 192 64T351 62V81");
    water();
  }
  return canvas;
}
