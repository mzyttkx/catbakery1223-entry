// The Midnight Bakery (no humans allowed)
//
// One square, wordless picture drawn with shapes only. A ginger cat
// in a chef's hat and apron is secretly running a Christmas bakery
// after hours: the window shows a snowy night and a crescent moon,
// the little hanging sign on the counter is flipped to its blank,
// moon-and-star side (closed, as far as any human knows), and yet
// the oven is glowing, the garland lights are on, and the counter is
// loaded with a gingerbread house, a tray of gingerbread folk, and
// cupcakes. The evidence trail is the flour: paw prints cross the
// floorboards, climb the counter, and dust the chef's own paw. One
// paw is raised mid-stir with a wooden spoon, caught in the act and
// entirely unrepentant. No readable text anywhere — the secret
// bakery does not advertise.

import * as fs from "node:fs";
import * as path from "node:path";
import * as zlib from "node:zlib";

const W = 1024;
const H = 1024;
const px = new Uint8Array(W * H * 4);
type Color = [number, number, number];

const clamp = (v: number, lo: number, hi: number) =>
  Math.max(lo, Math.min(hi, v));
const mix = (a: Color, b: Color, t: number): Color => [
  Math.round(a[0] + (b[0] - a[0]) * t),
  Math.round(a[1] + (b[1] - a[1]) * t),
  Math.round(a[2] + (b[2] - a[2]) * t),
];

function setPx(x: number, y: number, c: Color, alpha = 1): void {
  const xi = Math.round(x);
  const yi = Math.round(y);
  if (xi < 0 || xi >= W || yi < 0 || yi >= H) return;
  const i = (yi * W + xi) * 4;
  const a = clamp(alpha, 0, 1);
  px[i] = Math.round(px[i] * (1 - a) + c[0] * a);
  px[i + 1] = Math.round(px[i + 1] * (1 - a) + c[1] * a);
  px[i + 2] = Math.round(px[i + 2] * (1 - a) + c[2] * a);
  px[i + 3] = 255;
}
function rect(x: number, y: number, w: number, h: number, c: Color, alpha = 1): void {
  for (let yy = Math.floor(y); yy < y + h; yy++)
    for (let xx = Math.floor(x); xx < x + w; xx++) setPx(xx, yy, c, alpha);
}
function ellipse(cx: number, cy: number, rx: number, ry: number, c: Color, alpha = 1): void {
  for (let y = Math.floor(cy - ry); y <= cy + ry; y++)
    for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
      const dx = (x - cx) / rx;
      const dy = (y - cy) / ry;
      if (dx * dx + dy * dy <= 1) setPx(x, y, c, alpha);
    }
}
const circle = (cx: number, cy: number, r: number, c: Color, alpha = 1) =>
  ellipse(cx, cy, r, r, c, alpha);
function outlinedEllipse(cx: number, cy: number, rx: number, ry: number, c: Color, ink: Color, o = 6): void {
  ellipse(cx, cy, rx + o, ry + o, ink);
  ellipse(cx, cy, rx, ry, c);
}
function line(x0: number, y0: number, x1: number, y1: number, width: number, c: Color, alpha = 1): void {
  const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2));
  for (let i = 0; i <= steps; i++)
    circle(x0 + (x1 - x0) * (i / steps), y0 + (y1 - y0) * (i / steps), width / 2, c, alpha);
}
function polygon(points: Array<[number, number]>, c: Color, alpha = 1): void {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  for (let y = Math.floor(Math.min(...ys)); y <= Math.max(...ys); y++)
    for (let x = Math.floor(Math.min(...xs)); x <= Math.max(...xs); x++) {
      let inside = false;
      for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
        const [xi, yi] = points[i];
        const [xj, yj] = points[j];
        if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi)
          inside = !inside;
      }
      if (inside) setPx(x, y, c, alpha);
    }
}
function arc(cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, width: number, c: Color, alpha = 1): void {
  const steps = Math.max(8, Math.ceil(Math.abs(a1 - a0) * Math.max(rx, ry)));
  for (let i = 0; i <= steps; i++) {
    const a = a0 + (a1 - a0) * (i / steps);
    circle(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry, width / 2, c, alpha);
  }
}
/** Soft radial glow, layered translucent ellipses. */
function glow(cx: number, cy: number, r: number, c: Color, strength = 0.16): void {
  for (let i = 5; i >= 1; i--)
    ellipse(cx, cy, (r * i) / 5, (r * i) / 5, c, strength / i);
}
/** Flour paw print: pad plus four toes, rotated. */
function pawPrint(cx: number, cy: number, s: number, rot: number, c: Color, alpha: number): void {
  const place = (dx: number, dy: number, r: number) => {
    const x = cx + (dx * Math.cos(rot) - dy * Math.sin(rot)) * s;
    const y = cy + (dx * Math.sin(rot) + dy * Math.cos(rot)) * s;
    ellipse(x, y, r * s, r * 0.8 * s, c, alpha);
  };
  place(0, 6, 16);
  place(-22, -13, 7.5);
  place(-7, -21, 7.5);
  place(8, -21, 7.5);
  place(22, -12, 7.5);
}
/** A little gingerbread person with icing dots. */
function gingerbread(cx: number, cy: number, s: number, body: Color, icing: Color): void {
  const ink: Color = [74, 44, 26];
  circle(cx, cy - 34 * s, 20 * s, ink);
  circle(cx, cy - 34 * s, 17 * s, body);
  line(cx, cy - 16 * s, cx, cy + 26 * s, 34 * s, ink);
  line(cx, cy - 16 * s, cx, cy + 26 * s, 28 * s, body);
  line(cx - 34 * s, cy - 2 * s, cx + 34 * s, cy - 2 * s, 17 * s, ink);
  line(cx - 34 * s, cy - 2 * s, cx + 34 * s, cy - 2 * s, 12 * s, body);
  line(cx - 4 * s, cy + 24 * s, cx - 20 * s, cy + 52 * s, 17 * s, ink);
  line(cx + 4 * s, cy + 24 * s, cx + 20 * s, cy + 52 * s, 17 * s, ink);
  line(cx - 4 * s, cy + 24 * s, cx - 20 * s, cy + 52 * s, 12 * s, body);
  line(cx + 4 * s, cy + 24 * s, cx + 20 * s, cy + 52 * s, 12 * s, body);
  circle(cx - 6 * s, cy - 38 * s, 2.6 * s, icing);
  circle(cx + 6 * s, cy - 38 * s, 2.6 * s, icing);
  arc(cx, cy - 32 * s, 7 * s, 5 * s, Math.PI * 0.15, Math.PI * 0.85, 2.6 * s, icing);
  for (const dy of [-6, 6, 18]) circle(cx, cy + dy * s, 3.4 * s, icing);
}
/** Garland swag between two points, with baubles and warm lights. */
function garland(x0: number, y0: number, x1: number, y1: number, sag: number): void {
  const steps = 90;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = x0 + (x1 - x0) * t;
    const y = y0 + (y1 - y0) * t + Math.sin(t * Math.PI) * sag;
    circle(x, y, 13, C.pineDark);
    circle(x - 3, y - 4, 9, C.pine);
  }
  const baubles: Color[] = [C.red, C.gold, C.cream, C.red, C.gold];
  for (let k = 0; k < 5; k++) {
    const t = 0.12 + k * 0.19;
    const x = x0 + (x1 - x0) * t;
    const y = y0 + (y1 - y0) * t + Math.sin(t * Math.PI) * sag;
    glow(x, y + 16, 30, C.gold, 0.1);
    circle(x, y + 16, 11, C.ink);
    circle(x, y + 16, 9, baubles[k]);
    circle(x - 3, y + 12, 3, C.white, 0.9);
  }
}

/**
 * A curling steam wisp rising from something freshly baked. Three
 * offset sine strokes, fading as they climb — deterministic, so the
 * PNG stays byte-identical between runs.
 */
function steam(cx: number, cy: number, height: number, c: Color): void {
  for (const phase of [0, 2.1, 4.2]) {
    const steps = 42;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const x = cx + (phase - 2.1) * 14 + Math.sin(t * 5.2 + phase) * 13 * t;
      const y = cy - t * height;
      circle(x, y, 5.5 - 2.5 * t, c, 0.34 * (1 - t) + 0.05);
    }
  }
}

const C = {
  ink: [34, 30, 40] as Color,
  wallTop: [38, 52, 72] as Color,
  wallLow: [54, 66, 86] as Color,
  floor: [128, 86, 56] as Color,
  floorDark: [102, 66, 42] as Color,
  wood: [146, 98, 60] as Color,
  woodDark: [114, 74, 44] as Color,
  woodLight: [176, 126, 80] as Color,
  cream: [244, 234, 214] as Color,
  white: [255, 255, 255] as Color,
  sky: [22, 32, 64] as Color,
  skyLow: [44, 58, 102] as Color,
  moon: [246, 232, 178] as Color,
  snow: [232, 240, 248] as Color,
  pine: [46, 110, 72] as Color,
  pineDark: [32, 82, 54] as Color,
  red: [196, 56, 58] as Color,
  redDark: [152, 40, 46] as Color,
  gold: [242, 190, 84] as Color,
  ginger: [176, 108, 56] as Color,
  gingerDark: [140, 82, 40] as Color,
  brick: [150, 84, 66] as Color,
  brickDark: [118, 62, 48] as Color,
  fire: [246, 140, 44] as Color,
  fireHot: [252, 204, 92] as Color,
  cat: [232, 150, 76] as Color,
  catDark: [196, 112, 50] as Color,
  catLight: [248, 196, 140] as Color,
  pink: [240, 150, 158] as Color,
  nose: [214, 102, 116] as Color,
  eye: [96, 186, 110] as Color,
  flour: [250, 246, 238] as Color,
};

// --- Room: night wall and floorboards ----------------------------------------
for (let y = 0; y < 800; y++) rect(0, y, W, 1, mix(C.wallTop, C.wallLow, y / 800));
rect(0, 800, W, 224, C.floor);
for (let i = 0; i < 5; i++) line(0, 838 + i * 46, W, 832 + i * 46, 4, C.floorDark, 0.7);
for (const x of [150, 420, 700, 920]) line(x, 800, x - 60, 1024, 4, C.floorDark, 0.5);

// --- Window, left: snowy night outside ----------------------------------------
rect(64, 96, 292, 404, C.ink);
rect(80, 112, 260, 372, C.sky);
for (let y = 112; y < 484; y++) rect(80, y, 260, 1, mix(C.sky, C.skyLow, (y - 112) / 372));
// Moon crescent and stars (fixed positions, deterministic).
circle(272, 186, 40, C.moon);
circle(292, 172, 36, mix(C.sky, C.skyLow, 0.18));
for (const [x, y, r] of [[128, 150, 4], [182, 214, 3], [140, 268, 3], [306, 268, 4], [228, 140, 3], [116, 340, 3], [318, 340, 3]] as Array<[number, number, number]>)
  circle(x, y, r, C.white, 0.9);
// Snowy hills and pine silhouettes, kept inside the glass.
ellipse(158, 480, 84, 24, C.snow);
ellipse(292, 484, 66, 20, C.snow);
for (const [x, s] of [[128, 1], [196, 0.7], [300, 0.85]] as Array<[number, number]>) {
  polygon([[x - 34 * s, 452], [x, 452 - 96 * s], [x + 34 * s, 452]], C.pineDark);
  polygon([[x - 26 * s, 416], [x, 416 - 76 * s], [x + 26 * s, 416]], C.pine);
  rect(x - 5 * s, 448, 10 * s, 22 * s, C.woodDark);
}
// Snowfall dots and frosty corners.
for (const [x, y] of [[110, 180], [160, 300], [250, 320], [320, 200], [200, 380], [120, 420], [290, 420]] as Array<[number, number]>)
  circle(x, y, 4, C.white, 0.85);
// Frame cross, redrawn border, and sill with a candle.
rect(202, 112, 12, 372, C.woodDark);
rect(80, 288, 260, 12, C.woodDark);
rect(64, 96, 292, 14, C.ink);
rect(64, 486, 292, 14, C.ink);
rect(64, 96, 14, 404, C.ink);
rect(342, 96, 14, 404, C.ink);
rect(48, 500, 324, 22, C.ink);
rect(56, 502, 308, 14, C.wood);
glow(124, 462, 56, C.fireHot, 0.14);
rect(114, 462, 20, 40, C.cream);
ellipse(124, 450, 9, 16, C.fire);
ellipse(124, 454, 5, 9, C.fireHot);

// --- Shelf with jars, top centre ----------------------------------------------
rect(430, 150, 250, 16, C.ink);
rect(434, 152, 242, 10, C.wood);
for (const [x, h, c] of [[462, 62, C.red], [522, 78, C.gold], [586, 58, C.pine], [640, 72, C.cream]] as Array<[number, number, Color]>) {
  rect(x - 22, 150 - h, 44, h, C.ink);
  rect(x - 18, 150 - h + 4, 36, h - 8, mix(c, C.white, 0.25));
  rect(x - 24, 150 - h - 12, 48, 14, C.woodDark);
  circle(x, 150 - h / 2, 9, c);
}

// --- Oven, right: brick, glowing mouth, cookies inside -------------------------
glow(838, 470, 300, C.fire, 0.13);
rect(806, 120, 64, 120, C.brickDark); // chimney
rect(796, 106, 84, 20, C.ink);
ellipse(838, 104, 48, 13, C.snow); // snow cap the oven heat hasn't reached
ellipse(822, 98, 26, 9, C.white, 0.9);
rect(696, 236, 284, 420, C.ink);
rect(706, 246, 264, 400, C.brick);
for (let r = 0; r < 8; r++)
  for (let cx = 0; cx < 4; cx++)
    rect(716 + cx * 64 + (r % 2) * 30, 258 + r * 48, 54, 8, C.brickDark, 0.65);
rect(688, 224, 300, 26, C.ink);
rect(696, 228, 284, 16, C.wood); // mantel
// Arched mouth.
ellipse(838, 470, 104, 118, C.ink);
rect(734, 470, 208, 150, C.ink);
ellipse(838, 478, 90, 104, [52, 26, 20] as Color);
rect(748, 478, 180, 132, [52, 26, 20] as Color);
glow(838, 540, 150, C.fire, 0.22);
ellipse(838, 586, 82, 34, C.fire);
ellipse(838, 592, 56, 24, C.fireHot);
// Logs and flames.
line(772, 606, 904, 592, 22, C.woodDark);
line(780, 588, 896, 608, 20, [86, 54, 34] as Color);
for (const [x, h, w] of [[800, 74, 20], [838, 98, 26], [876, 66, 18]] as Array<[number, number, number]>) {
  polygon([[x - w, 600], [x, 600 - h], [x + w, 600]], C.fire);
  polygon([[x - w / 2, 600], [x, 600 - h * 0.62], [x + w / 2, 600]], C.fireHot);
}
// Ember sparks drifting up from the logs (fixed spots, no randomness).
for (const [x, y, r] of [[806, 548, 4], [834, 522, 3], [862, 556, 4], [848, 488, 3], [820, 500, 2.5], [884, 528, 3]] as Array<[number, number, number]>)
  circle(x, y, r, C.fireHot, 0.9);
// Tray of cookies baking above the fire.
rect(764, 500, 148, 12, C.ink);
for (const x of [788, 824, 860, 892]) {
  circle(x, 494, 15, C.ginger);
  circle(x - 4, 490, 3, C.gingerDark);
  circle(x + 5, 498, 3, C.gingerDark);
}
// Hearth stones and a wood pile.
ellipse(838, 668, 170, 30, [92, 88, 96] as Color);
for (const [x, y] of [[716, 700], [716, 668], [770, 684]] as Array<[number, number]>) {
  circle(x, y, 24, C.ink);
  circle(x, y, 20, C.woodLight);
  circle(x, y, 11, C.wood);
  circle(x, y, 4, C.woodDark);
}

// --- Garland swags across the top ----------------------------------------------
garland(30, 52, 400, 40, 74);
garland(400, 40, 700, 48, 70);
garland(700, 48, 1000, 44, 66);
// Wreath on the wall between window and shelf.
arc(420, 300, 52, 52, 0, Math.PI * 2, 30, C.pineDark);
arc(420, 300, 52, 52, 0, Math.PI * 2, 18, C.pine);
for (let k = 0; k < 8; k++) {
  const a = (k / 8) * Math.PI * 2;
  circle(420 + Math.cos(a) * 52, 300 + Math.sin(a) * 52, 7, k % 2 ? C.gold : C.red);
}
polygon([[404, 352], [420, 338], [436, 352], [428, 384], [420, 372], [412, 384]], C.red);

// --- The chef cat, behind where the counter will be ----------------------------
const catX = 470;
// Tail curling up on the left, tip flicking.
arc(catX - 196, 560, 66, 150, Math.PI * 0.5, Math.PI * 1.72, 52, C.ink);
arc(catX - 196, 560, 66, 150, Math.PI * 0.5, Math.PI * 1.72, 40, C.cat);
circle(catX - 160, 420, 27, C.ink);
circle(catX - 160, 420, 21, C.catLight);
for (const a of [0.95, 1.3, 1.65])
  line(catX - 196 + Math.cos(a) * 50, 560 + Math.sin(a) * 128, catX - 196 + Math.cos(a) * 82, 560 + Math.sin(a) * 172, 12, C.catDark);
// Body and apron.
outlinedEllipse(catX, 640, 168, 170, C.cat, C.ink, 8);
polygon([[catX - 104, 560], [catX + 104, 560], [catX + 128, 800], [catX - 128, 800]], C.ink);
polygon([[catX - 96, 568], [catX + 96, 568], [catX + 118, 800], [catX - 118, 800]], C.cream);
polygon([[catX - 96, 568], [catX + 96, 568], [catX + 100, 606], [catX - 100, 606]], C.red, 0.9);
// Apron pocket with a tiny gingerbread peeking out.
rect(catX - 52, 700, 104, 76, C.redDark);
rect(catX - 46, 706, 92, 64, mix(C.cream, C.red, 0.18));
gingerbread(catX, 716, 0.42, C.ginger, C.white);
// Flour smudges on the apron.
ellipse(catX - 70, 646, 30, 16, C.flour, 0.8);
ellipse(catX + 76, 668, 24, 13, C.flour, 0.7);
pawPrint(catX + 58, 742, 0.55, 0.4, C.flour, 0.85);
// Raised paw holding a wooden spoon, mid-stir.
line(catX + 128, 600, catX + 216, 486, 58, C.ink);
line(catX + 128, 600, catX + 216, 486, 44, C.cat);
line(catX + 216, 486, catX + 246, 364, 16, C.woodDark);
ellipse(catX + 254, 340, 25, 34, C.ink);
ellipse(catX + 254, 340, 19, 28, C.woodLight);
ellipse(catX + 254, 346, 11, 17, C.wood);
outlinedEllipse(catX + 216, 486, 38, 34, C.catLight, C.ink, 6);
for (const [dx, dy] of [[-18, -16], [2, -22], [20, -14]] as Array<[number, number]>)
  circle(catX + 216 + dx, 486 + dy, 9, C.pink);
// Ears, poking out sideways from under the hat.
polygon([[catX - 142, 408], [catX - 168, 262], [catX - 40, 332]], C.ink);
polygon([[catX - 128, 392], [catX - 152, 288], [catX - 56, 338]], C.cat);
polygon([[catX - 116, 366], [catX - 132, 308], [catX - 76, 342]], C.pink);
polygon([[catX + 142, 408], [catX + 168, 262], [catX + 40, 332]], C.ink);
polygon([[catX + 128, 392], [catX + 152, 288], [catX + 56, 338]], C.cat);
polygon([[catX + 116, 366], [catX + 132, 308], [catX + 76, 342]], C.pink);
// Head.
outlinedEllipse(catX, 440, 152, 138, C.cat, C.ink, 8);
ellipse(catX, 502, 92, 68, C.catLight);
for (const [dx, len] of [[-52, 40], [0, 52], [52, 40]] as Array<[number, number]>)
  line(catX + dx, 322, catX + dx, 322 + len, 12, C.catDark);
for (const s of [-1, 1]) {
  arc(catX + s * 132, 470, 22, 40, Math.PI * 1.2, Math.PI * 1.8, 11, C.catDark, 0.9);
}
// Eyes: bright, caught, unbothered.
for (const dx of [-58, 58]) {
  outlinedEllipse(catX + dx, 440, 34, 38, C.eye, C.ink, 5);
  ellipse(catX + dx, 440, 9, 28, C.ink);
  circle(catX + dx - 11, 424, 7, C.white);
  circle(catX + dx + 10, 456, 4, C.white, 0.9);
}
polygon([[catX - 16, 496], [catX + 16, 496], [catX, 514]], C.nose);
arc(catX - 24, 522, 24, 15, Math.PI * 0.1, Math.PI * 0.95, 7, C.ink);
arc(catX + 26, 518, 26, 17, Math.PI * 0.05, Math.PI * 0.85, 7, C.ink);
circle(catX - 104, 508, 22, C.pink, 0.45);
circle(catX + 104, 508, 22, C.pink, 0.45);
// A dusting of flour on one cheek.
ellipse(catX + 96, 470, 20, 12, C.flour, 0.85);
circle(catX + 78, 486, 7, C.flour, 0.8);
for (const s of [-1, 1]) {
  line(catX + s * 56, 498, catX + s * 158, 480, 5, C.ink, 0.7);
  line(catX + s * 56, 518, catX + s * 160, 522, 5, C.ink, 0.7);
  line(catX + s * 54, 536, catX + s * 148, 560, 5, C.ink, 0.7);
}
// Chef hat: band plus three puffs, tilted with confidence.
polygon([[catX - 104, 348], [catX + 112, 330], [catX + 116, 272], [catX - 100, 290]], C.ink);
polygon([[catX - 96, 342], [catX + 104, 324], [catX + 108, 280], [catX - 92, 296]], C.white);
rect(catX - 96, 330, 200, 8, mix(C.white, C.red, 0.35));
for (const [dx, dy, r] of [[-78, 258, 56], [2, 224, 70], [82, 250, 58]] as Array<[number, number, number]>) {
  circle(catX + dx, dy, r + 6, C.ink);
  circle(catX + dx, dy, r, C.white);
  arc(catX + dx, dy + 8, r * 0.62, r * 0.5, Math.PI * 0.15, Math.PI * 0.85, 7, mix(C.white, C.ink, 0.16));
}
circle(catX + 2, 224, 70, C.white);
arc(catX + 2, 232, 44, 36, Math.PI * 0.15, Math.PI * 0.85, 7, mix(C.white, C.ink, 0.16));
// Red neckerchief.
polygon([[catX - 74, 556], [catX + 74, 556], [catX, 640]], C.redDark);
polygon([[catX - 64, 556], [catX + 64, 556], [catX, 624]], C.red);
circle(catX, 562, 14, C.redDark);

// --- Counter across the front ---------------------------------------------------
rect(56, 742, 912, 206, C.ink);
rect(66, 752, 892, 186, C.woodDark);
for (let i = 0; i < 5; i++) {
  const x = 96 + i * 176;
  rect(x, 786, 140, 122, C.ink);
  rect(x + 8, 794, 124, 106, C.wood);
  rect(x + 20, 806, 100, 82, C.woodDark, 0.55);
}
// Counter top slab.
rect(36, 714, 952, 40, C.ink);
rect(44, 718, 936, 30, C.cream);
rect(44, 740, 936, 8, mix(C.cream, C.wood, 0.4));
// Garland along the counter front.
garland(80, 764, 512, 758, 44);
garland(512, 758, 944, 764, 44);

// Cat's other paw planted on the counter, floury.
line(catX - 132, 626, catX - 196, 706, 56, C.ink);
line(catX - 132, 626, catX - 196, 706, 42, C.cat);
outlinedEllipse(catX - 204, 714, 46, 26, C.catLight, C.ink, 6);
for (const dx of [-22, 0, 22]) line(catX - 204 + dx, 700, catX - 204 + dx, 726, 5, C.catDark);
ellipse(catX - 204, 706, 30, 12, C.flour, 0.75);
pawPrint(catX - 300, 730, 0.6, -0.5, C.flour, 0.8);
pawPrint(catX - 128, 736, 0.55, 0.3, C.flour, 0.7);

// --- Goods on the counter --------------------------------------------------------
// Gingerbread house, left.
const hx = 168;
rect(hx - 72, 612, 144, 106, C.ink);
rect(hx - 64, 620, 128, 98, C.ginger);
polygon([[hx - 88, 624], [hx, 532], [hx + 88, 624]], C.ink);
polygon([[hx - 78, 620], [hx, 544], [hx + 78, 620]], C.gingerDark);
polygon([[hx - 78, 620], [hx, 544], [hx + 78, 620], [hx + 60, 620], [hx, 560], [hx - 60, 620]], C.white);
for (const dx of [-48, -16, 16, 48]) circle(hx + dx, 612 - Math.abs(dx) * 0.55, 8, dx % 32 === 0 ? C.red : C.gold);
rect(hx - 24, 656, 48, 62, C.ink);
rect(hx - 18, 662, 36, 56, C.gingerDark);
arc(hx, 664, 18, 14, Math.PI, Math.PI * 2, 6, C.white);
circle(hx + 10, 692, 4, C.gold);
for (const dx of [-46, 46]) {
  rect(hx + dx - 16, 640, 32, 32, C.ink);
  rect(hx + dx - 11, 645, 22, 22, C.fireHot);
  line(hx + dx, 645, hx + dx, 667, 4, C.ink);
}
ellipse(hx, 724, 96, 14, C.snow);
gingerbread(hx - 104, 668, 0.62, C.ginger, C.white);
// Mixing bowl with dough and a rolling pin, centre-left.
ellipse(352, 700, 74, 30, C.ink);
ellipse(352, 694, 68, 26, C.red);
ellipse(352, 688, 56, 20, C.cream);
circle(330, 676, 16, C.cream);
circle(366, 672, 13, C.cream);
steam(352, 664, 86, C.white); // warm dough, proof the oven has been busy
line(196, 724, 300, 724, 26, C.ink);
line(196, 724, 300, 724, 20, C.woodLight);
line(172, 724, 198, 724, 13, C.woodDark);
line(298, 724, 324, 724, 13, C.woodDark);
// Tray of gingerbread folk, right of the cat.
rect(636, 700, 216, 18, C.ink);
rect(644, 702, 200, 10, [176, 182, 192] as Color);
gingerbread(688, 640, 0.95, C.ginger, C.white);
gingerbread(756, 634, 1.05, C.gingerDark, C.cream);
gingerbread(822, 642, 0.9, C.ginger, C.white);
// Cake stand with cupcakes, far right.
line(920, 716, 920, 664, 14, C.ink);
ellipse(920, 720, 52, 12, C.ink);
ellipse(920, 662, 78, 16, C.ink);
ellipse(920, 658, 72, 13, C.cream);
for (const [dx, c] of [[-44, C.pink], [0, C.white], [44, C.pink]] as Array<[number, Color]>) {
  polygon([[920 + dx - 24, 656], [920 + dx + 24, 656], [920 + dx + 16, 622], [920 + dx - 16, 622]], C.redDark);
  ellipse(920 + dx, 618, 26, 16, c);
  circle(920 + dx, 600, 8, C.red);
  circle(920 + dx - 3, 597, 3, C.white, 0.9);
}
steam(920, 588, 74, C.white); // cupcakes still warm from the tray
// Flour sack on the floor, spilling.
polygon([[96, 948], [110, 846], [196, 846], [212, 948]], C.ink);
polygon([[104, 942], [116, 854], [190, 854], [204, 942]], mix(C.cream, C.wood, 0.25));
ellipse(153, 852, 42, 14, C.flour);
circle(153, 900, 26, C.red, 0.85);
circle(153, 900, 17, mix(C.cream, C.wood, 0.25));
pawPrint(153, 900, 0.5, 0.2, C.redDark, 0.9);
ellipse(250, 956, 84, 20, C.flour, 0.9);
ellipse(238, 948, 56, 14, C.white, 0.9);

// --- The flipped sign: moon and star, no words. Closed. (Allegedly.) ------------
const signX = 756;
const signY = 848;
line(signX - 58, 792, signX - 66, signY - 44, 5, C.ink);
line(signX + 58, 792, signX + 66, signY - 44, 5, C.ink);
polygon([[signX - 92, signY - 46], [signX + 96, signY - 58], [signX + 92, signY + 52], [signX - 96, signY + 64]], C.ink);
polygon([[signX - 84, signY - 38], [signX + 88, signY - 50], [signX + 84, signY + 44], [signX - 88, signY + 56]], C.woodLight);
polygon([[signX - 72, signY - 28], [signX + 76, signY - 39], [signX + 72, signY + 34], [signX - 76, signY + 45]], mix(C.woodLight, C.cream, 0.45));
// Crescent moon and one star painted on the sign.
circle(signX - 26, signY + 2, 30, C.ink, 0.85);
circle(signX - 14, signY - 6, 26, mix(C.woodLight, C.cream, 0.45));
polygon(
  [[signX + 40, signY - 26], [signX + 47, signY - 8], [signX + 66, signY - 8], [signX + 51, signY + 3], [signX + 57, signY + 22], [signX + 40, signY + 11], [signX + 23, signY + 22], [signX + 29, signY + 3], [signX + 14, signY - 8], [signX + 33, signY - 8]],
  C.redDark,
  0.9,
);
for (const dx of [-64, 64]) circle(signX + dx, signY - 34, 5, C.ink);

// --- Flour paw-print trail across the floor to the counter -----------------------
pawPrint(330, 990, 0.95, -0.35, C.flour, 0.85);
pawPrint(424, 962, 0.9, 0.25, C.flour, 0.8);
pawPrint(512, 992, 0.95, -0.2, C.flour, 0.75);
pawPrint(604, 960, 0.85, 0.4, C.flour, 0.65);
pawPrint(880, 978, 0.9, 0.15, C.flour, 0.55);
ellipse(430, 936, 60, 12, C.flour, 0.35);

// Warm light wash from the oven side, cool shade from the window side.
for (let i = 0; i < 16; i++) {
  rect(W - (i + 1) * 26, 0, 26, H, C.fire, 0.028 * (1 - i / 16));
  rect(i * 22, 0, 22, H, C.sky, 0.05 * (1 - i / 16));
}
// Vignette.
for (let i = 0; i < 22; i++) {
  const t = i / 22;
  rect(0, i * 4, W, 4, C.ink, 0.1 * (1 - t));
  rect(0, H - (i + 1) * 4, W, 4, C.ink, 0.14 * (1 - t));
}

// --- PNG encoding (zlib + CRC32, standard library only) --------------------------
const crcTable = new Int32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  crcTable[n] = c;
}
function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++)
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Buffer): Buffer {
  const typeBuf = Buffer.from(type, "ascii");
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  typeBuf.copy(out, 4);
  data.copy(out, 8);
  out.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 8 + data.length);
  return out;
}
function encodePng(): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const raw = Buffer.alloc(H * (1 + W * 4));
  for (let y = 0; y < H; y++) {
    const row = y * (1 + W * 4);
    raw[row] = 0; // filter: none
    raw.set(px.subarray(y * W * 4, (y + 1) * W * 4), row + 1);
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

/** Fail loudly rather than ship a malformed or oversized picture. */
function validatePng(png: Buffer): void {
  const signature = [137, 80, 78, 71, 13, 10, 26, 10];
  if (png.length < 33 || signature.some((b, i) => png[i] !== b))
    throw new Error("encoded output is missing the PNG signature");
  if (png.toString("ascii", 12, 16) !== "IHDR")
    throw new Error("first PNG chunk is not IHDR");
  const width = png.readUInt32BE(16);
  const height = png.readUInt32BE(20);
  if (width !== W || height !== H)
    throw new Error(`PNG is ${width}x${height}, expected ${W}x${H}`);
  if (png[24] !== 8 || png[25] !== 6)
    throw new Error("PNG must be 8-bit RGBA");
  if (png.toString("ascii", png.length - 8, png.length - 4) !== "IEND")
    throw new Error("PNG is missing its IEND trailer");
  if (png.length > 1048576)
    throw new Error(`entry.png is ${png.length} bytes, over 1 MiB`);
}

function main(): void {
  const png = encodePng();
  validatePng(png);
  const outputDir =
    process.env.OUTPUT_DIR || process.env.MAKEFUN_OUTPUT_DIR || "/output";
  fs.mkdirSync(outputDir, { recursive: true });
  const outputPath = path.join(outputDir, "entry.png");
  const tmpPath = path.join(outputDir, `.entry.png.tmp-${process.pid}`);
  try {
    fs.writeFileSync(tmpPath, png);
    fs.renameSync(tmpPath, outputPath);
  } catch (err) {
    fs.rmSync(tmpPath, { force: true });
    throw err;
  }
  // Round-trip: the file on disk is byte-for-byte the validated PNG.
  if (!fs.readFileSync(outputPath).equals(png))
    throw new Error("entry.png on disk differs from the validated PNG");
  console.log(`Wrote ${outputPath} (${W}x${H}, ${png.length} bytes)`);
}

main();
