// Offline rasteriser for a Bob Okay piece list -> PNG, in plain Node with no dependencies.
//
// WHY THIS EXISTS: the only way to actually SEE an asset in a session where the Browser pane cannot
// screenshot is to draw it yourself and Read the PNG. This file had been rebuilt from a paragraph of
// notes in four separate sessions (trailers, dress shirt, cassock, the 1960s cars) before it was
// committed. Do not rebuild it again — extend it here.
//
// Reimplements the small, stable subset of App.js shapeStyle / shapeFillStyle / cutter rules:
//   * box x,y,w,h are canvas units on the 200x260 authoring canvas
//   * circle -> ellipse in the box; roundrect -> 22% elliptical corners; stadium -> r = min(w,h)/2
//   * poly -> p.points (fractions of the box); named kinds -> SHAPE_POINTS; rect -> whole box
//   * mirror:true -> the exact reflection of the (rotated) original about x=100
//   * rot -> about originFrac(p), a copy of App.js pieceOriginFrac: the box centre for ordinary
//     pieces, the SHOULDER (armPivotFrac, top-centre by default) for role:"weaponArm" / limb:"arm".
//     Every block drawn in the weapon editor is arm-flagged, so without this a bow or a sleeve
//     renders offset by (I - R(rot))·(centre→edge) — exactly the bug the app itself once had.
//   * a cutter clears pixels of every EARLIER piece that is not noCut and shares its layer
//     (`_src || _slot || "__body"`, as the app groups cutter runs) — so a body composed under a
//     weapon or a garment is not punched through by that item's own cutters
//   * outline -> the same silhouette ~1.4 units bigger in outlineColor (default #000) under the fill
//   * fx.bright multiplies the colour; fx.opacity alpha-blends; text/emoji pieces are skipped
//   * seepCut holes (App.js underwearSeepCuts / hatHairCuts) are skipped, fill and ring alike, and a baked
//     twin (`_m`, x stored reflected, as bake() emits it) draws as the reflection of its original box
//   * opts.alpha is the WHOLE asset's 👻 Translucent (App.js assetAlpha): the finished picture is
//     blended back toward the background as one, the way the app fades a fadeGroup. --asset and
//     --level read it off the asset.
//
// Usage:
//   node tools/rasterize-pieces.js --asset <id> out.png [zoom=4] [bg=#6b7b3a] [cropX cropY cropW cropH]
//       draws frames[0].front (or angles.front) of that asset from asset-data/library.json
//   node tools/rasterize-pieces.js <pieces.json> out.png [zoom] [bg] [crop...]
//       draws a raw piece-list file
//   node tools/rasterize-pieces.js --level <id or name> out.png [pxPerCell=6] [c0 c1 r0 r1] [--lib file] [--play] [--grid]
//       draws a whole LEVEL: Background cells at the app's 42%, objects on their layer in z order,
//       Foreground, Front, open gates (cyan), enemy spawns as 2x7 boxes (green = has a dialogue),
//       pedestals/doors (magenta/white), climb and hazard cells. --play hides hideInPlay cells (the
//       way Playtest draws), --lib reads another library file (his `saves` branch copy, say), and
//       the window crops to columns c0..c1, rows r0..r1. Textures draw as their base colour.
//   require("./tools/rasterize-pieces.js") gives { render, png, sheet, hit, renderLevel } for building contact
//   sheets (render several, then sheet(renders, gutter, bg)). Always render one of Blake's own
//   assets first as the control — if Trailer 1 does not come out as a trailer, distrust the rest.
const fs = require("fs"), zlib = require("zlib");
const W = 200, H = 260;
const semicirclePoints = (n) => { const pts = []; for (let i = 0; i <= n; i++) { const t = Math.PI * (1 - i / n); pts.push([+(0.5 + 0.5 * Math.cos(t)).toFixed(4), +(1 - Math.sin(t)).toFixed(4)]); } return pts; };
const curlyTrianglePoints = (n) => { // a copy of App.js curlyTrianglePoints
  const len = Math.hypot(0.5, 1), steps = 6, left = [], tip = Math.pow(0.5, 1 / 1.9);
  for (let i = 0; i < n; i++) for (let j = 0; j < steps; j++) {
    const s = j / steps, t = (i + s) / (n - 1 + tip);
    if (i === n - 1 && s > tip) break;
    const out = 0.75 * (len / n) * Math.sin(Math.PI * Math.pow(s, 1.9)) * Math.min(1, (i + s) / 1.5) * (0.6 + 0.4 * t);
    left.push([0.5 - 0.5 * t - out / len, t - 0.5 * out / len]);
  }
  left.push([left[left.length - 1][0], 1]);
  const x0 = Math.min(...left.map(([x]) => x)), y0 = Math.min(...left.map(([, y]) => y));
  const l = left.map(([x, y]) => [+((x - x0) / (1 - 2 * x0)).toFixed(4), +((y - y0) / (1 - y0)).toFixed(4)]);
  return [...l, ...l.slice(1).reverse().map(([x, y]) => [+(1 - x).toFixed(4), y])];
};
const SHAPE_POINTS = {
  tri: [[0.5, 0], [0, 1], [1, 1]],
  curlytri: curlyTrianglePoints(6),
  halfcircle: semicirclePoints(32),
  tri2: [[0, 0], [1, 1], [0, 1]],
  diamond: [[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]],
  pentagon: [[0.5, 0], [1, 0.38], [0.82, 1], [0.18, 1], [0, 0.38]],
  hexagon: [[0.25, 0], [0.75, 0], [1, 0.5], [0.75, 1], [0.25, 1], [0, 0.5]],
  star: [[0.5, 0], [0.61, 0.35], [0.98, 0.35], [0.68, 0.57], [0.79, 0.91], [0.5, 0.7], [0.21, 0.91], [0.32, 0.57], [0.02, 0.35], [0.39, 0.35]],
  trapezoid: [[0.2, 0], [0.8, 0], [1, 1], [0, 1]],
};
const hex = (s) => { s = String(s || "#000").trim(); if (s[0] === "#") s = s.slice(1); if (s.length === 3) s = s.split("").map((c) => c + c).join(""); const n = parseInt(s.slice(0, 6), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
// Is the point (px,py) (canvas units) inside piece p's UNROTATED local box shape? Local coords u,v in [0,1].
function insideLocal(p, u, v, grow) {
  const g = grow || 0; // expand the silhouette by g canvas units (for outlines)
  const w = p.w, h = p.h;
  if (g) { // remap into the grown box
    u = (u * w + g) / (w + 2 * g); v = (v * h + g) / (h + 2 * g);
    return insideLocal({ ...p, w: w + 2 * g, h: h + 2 * g }, u, v, 0);
  }
  if (u < 0 || u > 1 || v < 0 || v > 1) return false;
  if (p.kind === "circle") { const dx = u - 0.5, dy = v - 0.5; return dx * dx + dy * dy <= 0.25; }
  if (p.kind === "roundrect") { const rx = 0.22 * w, ry = 0.22 * h; return inRounded(u * w, v * h, w, h, rx, ry); }
  if (p.kind === "stadium") { const r = Math.min(w, h) / 2; return inRounded(u * w, v * h, w, h, r, r); }
  const pts = p.kind === "poly" && p.points ? p.points : SHAPE_POINTS[p.kind];
  if (!pts) return true; // rect and anything unknown
  return pointInPoly(u, v, pts);
}
function inRounded(x, y, w, h, rx, ry) {
  const cx = x < rx ? rx : x > w - rx ? w - rx : x;
  const cy = y < ry ? ry : y > h - ry ? h - ry : y;
  const dx = (x - cx) / rx, dy = (y - cy) / ry;
  return dx * dx + dy * dy <= 1;
}
function pointInPoly(x, y, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i][0], yi = pts[i][1], xj = pts[j][0], yj = pts[j][1];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
// App.js pieceOriginFrac / armPivotFrac, restated: the point a piece turns about, as box fractions.
const armPivotFrac = (pv) => pv === "left" ? [0, 0.5] : pv === "right" ? [1, 0.5] : pv === "bottom" ? [0.5, 1] : [0.5, 0];
function originFrac(p) {
  if (p.role === "weaponArm" || (p.limb === "arm" && !p._isShoe)) return armPivotFrac(p.armPivot);
  if (p._animPivotTop) return [0.5, 0];
  return [0.5, 0.5];
}
// Where the box centre lands once the piece is turned about its origin (the renderer's bbox needs it).
function turnedCentre(p) {
  const o = originFrac(p), ox = p.x + o[0] * p.w, oy = p.y + o[1] * p.h;
  const vx = p.x + p.w / 2 - ox, vy = p.y + p.h / 2 - oy, r = (p.rot || 0) * Math.PI / 180;
  return [ox + vx * Math.cos(r) - vy * Math.sin(r), oy + vx * Math.sin(r) + vy * Math.cos(r)];
}
// Canvas point -> is it inside piece p (rotated about its origin, optionally mirrored)?
function localFrac(p, px, py, mirrored) {
  if (mirrored) px = W - px; // a twin is the exact reflection of the rotated original about x=100
  const o = originFrac(p), ox = p.x + o[0] * p.w, oy = p.y + o[1] * p.h;
  let lx = px - ox, ly = py - oy;
  const r = -(p.rot || 0) * Math.PI / 180;
  if (r) { const c = Math.cos(r), s = Math.sin(r); const nx = lx * c - ly * s, ny = lx * s + ly * c; lx = nx; ly = ny; }
  return [lx / p.w + o[0], ly / p.h + o[1]];
}
function hit(p, px, py, grow, mirrored) {
  const [u, v] = localFrac(p, px, py, mirrored);
  return insideLocal(p, u, v, grow);
}
function render(pieces, opts) {
  const zoom = opts.zoom || 4, bg = hex(opts.bg || "#6b7b3a");
  const crop = opts.crop || [0, 0, W, H];
  const ow = Math.round(crop[2] * zoom), oh = Math.round(crop[3] * zoom);
  const img = new Float32Array(ow * oh * 3);
  for (let i = 0; i < ow * oh; i++) { img[i * 3] = bg[0]; img[i * 3 + 1] = bg[1]; img[i * 3 + 2] = bg[2]; }
  // expand mirror twins in place (twin drawn right after its original, like the app)
  const list = [];
  // A piece already baked as a twin (`_m`, x stored reflected, as App.js bake() emits it) is drawn as
  // the reflection of its original box and not expanded again.
  pieces.forEach((p, idx) => { if (p._m) { list.push({ p: { ...p, x: W - (p.x + p.w) }, idx, m: true }); return; } list.push({ p, idx, m: false }); if (p.mirror) list.push({ p, idx, m: true }); });
  const drawn = list.filter((e) => !e.p.isHitbox && !e.p.isMuzzle && !e.p.isCutter);
  const cutters = list.filter((e) => e.p.isCutter);
  for (const e of drawn) {
    const p = e.p;
    const layerOf = (q) => q._src || q._slot || "__body";
    const cutBy = p.noCut ? [] : cutters.filter((c) => c.idx > e.idx && layerOf(c.p) === layerOf(p));
    const fx = p.fx || {};
    // × the piece's own 👻 Translucent (App.js pieceAlpha) — on the FILL only. The outline is drawn
    // only where the fill is not, at its own outline Fade, as the app's ring-only outline is (2026-10-31).
    const bright = fx.bright === undefined ? 1 : fx.bright, alpha = (fx.opacity === undefined ? 1 : fx.opacity) * assetAlpha(p);
    const fill = hex(p.color).map((c) => Math.max(0, Math.min(255, c * bright)));
    const oc = p.outline ? hex(p.outlineColor || "#000") : null;
    const olAlpha = p.outlineFx && typeof p.outlineFx.opacity === "number" ? p.outlineFx.opacity : 1;
    // bounding box in output pixels (generous: the rotated box's diagonal)
    const [cx, cy] = turnedCentre(p), rad = Math.hypot(p.w, p.h) / 2 + 3;
    const bx0 = e.m ? W - cx - rad : cx - rad, bx1 = e.m ? W - cx + rad : cx + rad;
    const x0 = Math.max(0, Math.floor((bx0 - crop[0]) * zoom)), x1 = Math.min(ow - 1, Math.ceil((bx1 - crop[0]) * zoom));
    const y0 = Math.max(0, Math.floor((cy - rad - crop[1]) * zoom)), y1 = Math.min(oh - 1, Math.ceil((cy + rad - crop[1]) * zoom));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const px = crop[0] + (x + 0.5) / zoom, py = crop[1] + (y + 0.5) / zoom;
      let col = null, a = alpha;
      if (hit(p, px, py, 0, e.m)) col = fill;
      else if (oc && hit(p, px, py, 1.4, e.m)) { col = oc; a = olAlpha; }
      if (!col) continue;
      let cut = false;
      for (const c of cutBy) if (hit(c.p, px, py, 0, c.m)) { cut = true; break; }
      if (cut) continue;
      // App.js seepCut (underwearSeepCuts / hatHairCuts): holes as fractions of the piece's own box,
      // fill and ring alike. A twin's holes are in its own (reflected) box, i.e. the original's fractions.
      if (p.seepCut && p.seepCut.length) { const [u, v] = localFrac(p, px, py, e.m); if (p.seepCut.some((poly) => pointInPoly(u, v, poly))) continue; }
      const i = (y * ow + x) * 3;
      img[i] = img[i] * (1 - a) + col[0] * a; img[i + 1] = img[i + 1] * (1 - a) + col[1] * a; img[i + 2] = img[i + 2] * (1 - a) + col[2] * a;
    }
  }
  // The canvas started as flat background, so fading the finished picture as one is a blend of
  // every pixel back toward it.
  const ga = opts.alpha === undefined ? 1 : opts.alpha;
  if (ga < 1) for (let i = 0; i < ow * oh; i++) for (let k = 0; k < 3; k++) img[i * 3 + k] = bg[k] * (1 - ga) + img[i * 3 + k] * ga;
  return { w: ow, h: oh, img };
}
// App.js assetAlpha / pieceAlpha, restated: 1 - translucency, clamped to 0..0.9. Takes an asset or a
// piece; both carry the same `translucency` field.
function assetAlpha(a) { return alphaOfTranslucency(a); }
const alphaOfTranslucency = (a) => 1 - Math.max(0, Math.min(0.9, (a && typeof a.translucency === "number" && isFinite(a.translucency)) ? a.translucency : 0));
// --- PNG encoder -----------------------------------------------------------------------
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = (buf) => { let c = 0xffffffff; for (const b of buf) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function chunk(type, data) { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td)); return Buffer.concat([len, td, crc]); }
function png({ w, h, img }) {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 3 + 1)] = 0; for (let x = 0; x < w; x++) for (let k = 0; k < 3; k++) raw[y * (w * 3 + 1) + 1 + x * 3 + k] = Math.round(img[(y * w + x) * 3 + k]); }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}
// Side-by-side sheet of several renders (same height), separated by a gutter.
function sheet(renders, gutter, bg) {
  const g = gutter || 8, b = hex(bg || "#222");
  const h = Math.max(...renders.map((r) => r.h)), w = renders.reduce((s, r) => s + r.w, 0) + g * (renders.length - 1);
  const img = new Float32Array(w * h * 3);
  for (let i = 0; i < w * h; i++) { img[i * 3] = b[0]; img[i * 3 + 1] = b[1]; img[i * 3 + 2] = b[2]; }
  let ox = 0;
  for (const r of renders) { for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) for (let k = 0; k < 3; k++) img[((y) * w + ox + x) * 3 + k] = r.img[(y * r.w + x) * 3 + k]; ox += r.w + g; }
  return { w, h, img };
}
// --- A whole level --------------------------------------------------------------------------
// Added for Trailor Park M14 (2026-10-09): laying out 40+ props and a lab across a 160x46 level by
// screenshot alone costs a browser round trip per look, and the pane often cannot paint at all. The
// rules restated from App.js: a cell is a colour or { c, slope, run, step, rise, rstep, upsideDown,
// hideInPlay, more } (fgFills / fgRampH / fgRampD); Background draws at opacity .42 over #0e1018
// (.lcell.bg); objects sit in their lay's rung (objectLay: lay, else inFront → front, solid → fg,
// else bg) and in z order within it (levelObjectsInDrawOrder); a fitArt prop is cropped to its
// visible art and scaled so `size` is the longer side (levelObjectFootprint), keyed by its top-left
// cell plus ox/oy. Translucent prop pieces are recovered by rendering on black and on white.
const lvFills = (cell) => { if (cell == null) return []; if (typeof cell !== "object") return [{ c: cell }]; const { more, ...f } = cell; return [f, ...(Array.isArray(more) ? more : [])]; };
const lvDiag = (f) => f.slope === 1 || f.slope === -1;
const lvCovers = (f, u, v) => {
  if (!lvDiag(f)) return true;
  const run = f.run > 0 ? f.run : 1, step = f.step >= 0 ? f.step : 0, rise = f.rise > 0 ? f.rise : 1, rstep = f.rstep >= 0 ? f.rstep : 0;
  const low = f.slope > 0 ? step + u : run - step - u;
  return f.upsideDown ? v <= (low / run) * rise - rstep : (1 - v) <= (low / run) * rise - (rise - 1 - rstep);
};
const propArtBox = (a) => {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const fr of ((a.frames && a.frames.length) ? a.frames : [a.angles].filter(Boolean))) for (const p of ((fr && fr.front) || [])) {
    if (p.isHitbox || p.isMuzzle || p.isCutter) continue;
    for (const x of p.mirror ? [p.x, W - (p.x + p.w)] : [p.x]) { minX = Math.min(minX, x); minY = Math.min(minY, p.y); maxX = Math.max(maxX, x + p.w); maxY = Math.max(maxY, p.y + p.h); }
  }
  return minX === Infinity ? { w: 44, h: 44, minX: 78, minY: 108 } : { w: Math.max(6, maxX - minX), h: Math.max(6, maxY - minY), minX, minY };
};
const lvLay = (o) => (o && ["bg", "fg", "front"].includes(o.lay)) ? o.lay : (o && o.inFront) ? "front" : (o && o.solid) ? "fg" : "bg";
function renderLevel(lib, lv, s, win, opts = {}) {
  const [c0, c1, r0, r1] = win || [0, lv.cols, 0, lv.rows];
  const w = (c1 - c0) * s, h = (r1 - r0) * s, img = new Float32Array(w * h * 3), base = hex("#0e1018");
  for (let i = 0; i < w * h; i++) img.set(base, i * 3);
  const put = (x, y, col, a) => { if (x < 0 || y < 0 || x >= w || y >= h) return; const i = (y * w + x) * 3; for (let k = 0; k < 3; k++) img[i + k] = img[i + k] * (1 - a) + col[k] * a; };
  const cellXY = (k) => k.split(",").map(Number);
  const box = (r, c, cw, ch, col, a, hollow) => { for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) if (!hollow || x < 2 || y < 2 || x >= cw - 2 || y >= ch - 2) put((c - c0) * s + x, (r - r0) * s + y, col, a); };
  const layer = (name, alpha) => {
    for (const [k, cell] of Object.entries(lv[name] || {})) {
      const [r, c] = cellXY(k); if (r < r0 || r >= r1 || c < c0 || c >= c1) continue;
      // One fill per pixel, the topmost: a layer is dimmed as a whole, so blending each stacked fill in
      // turn drew pale rims on Background ramps that the game does not have.
      const fills = lvFills(cell).filter((f) => !(opts.play && f.hideInPlay)).map((f) => [f, hex(f.c || "#888")]);
      for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
        const top = fills.find(([f]) => lvCovers(f, (x + 0.5) / s, (y + 0.5) / s));
        if (top) put((c - c0) * s + x, (r - r0) * s + y, top[1], alpha);
      }
    }
  };
  const assets = new Map((lib.assets || []).map((a) => [a.id, a]));
  const objs = [];
  for (const [k, stack] of Object.entries(lv.fx || {})) { const [r, c] = cellXY(k); for (const o of stack) objs.push({ r, c, o, seq: objs.length }); }
  objs.sort((a, b) => ((typeof a.o.z === "number" ? a.o.z : a.seq) - (typeof b.o.z === "number" ? b.o.z : b.seq)) || a.seq - b.seq);
  const objects = (lay) => {
    for (const { r, c, o } of objs) {
      if (lvLay(o) !== lay) continue;
      const a = o.kind === "prop" && assets.get(o.propId);
      if (!a) { box(r, c, (o.size || 1) * s, (o.size || 1) * s, [255, 200, 0], 1, true); continue; }   // emoji / shape: an outline
      const pb = propArtBox(a), size = Math.max(1, o.size || 1);
      const k = !o.fitArt ? size / Math.max(W, H) : o.canvasScale ? size / Math.max(W, H) : size / Math.max(pb.w, pb.h);
      const crop = o.fitArt ? [pb.minX, pb.minY, pb.w, pb.h] : [0, 0, W, H];
      const pieces = (a.frames && a.frames[0] && a.frames[0].front) || (a.angles && a.angles.front) || [];
      const zoom = (crop[2] * k * s) / crop[2];
      const dark = render(pieces, { zoom, bg: "#000000", crop, alpha: assetAlpha(a) }), light = render(pieces, { zoom, bg: "#ffffff", crop, alpha: assetAlpha(a) });
      const left = (c + (o.ox || 0) - c0) * s, top = (r + (o.oy || 0) - r0) * s;
      for (let y = 0; y < dark.h; y++) for (let x = 0; x < dark.w; x++) {
        const i = (y * dark.w + x) * 3, al = 1 - (light.img[i] - dark.img[i]) / 255;
        if (al < 0.02) continue;
        put(Math.round(left + (o.flip ? dark.w - 1 - x : x)), Math.round(top + y), [dark.img[i] / al, dark.img[i + 1] / al, dark.img[i + 2] / al], Math.min(1, al));
      }
    }
  };
  layer("bg", 0.42); objects("bg"); layer("fg", 1); objects("fg");
  for (const [k, v] of Object.entries(lv.climb || {})) { const [r, c] = cellXY(k); box(r, c, s, s, v && v.kind === "topdown" ? [120, 200, 255] : [200, 150, 60], 0.5); }
  for (const k of Object.keys(lv.hazard || {})) { const [r, c] = cellXY(k); box(r, c, s, s, [255, 80, 0], 0.7); }
  for (const [k, m] of Object.entries(lv.markers || {})) { const [r, c] = cellXY(k); box(r, c, s, s, m.kind === "door" ? [255, 255, 255] : [255, 0, 255], 0.9); }
  for (const [k, e] of Object.entries(lv.enemies || {})) { const [r, c] = cellXY(k); box(r - 6, c, 2 * s, 7 * s, e.dialogueId ? [80, 255, 120] : [255, 40, 40], 1, true); }
  objects("front"); layer("front", 1);
  const GATE = { N1: [30, 0], N2: [70, 0], S1: [30, 100], S2: [70, 100], W1: [0, 35], W2: [0, 70], E1: [100, 35], E2: [100, 70] };   // App.js CONN_POS
  for (const [k, g] of Object.entries(lv.conns || {})) { if (!g || !g.open || !GATE[k]) continue; const gx = Math.round(GATE[k][0] / 100 * lv.cols * s - c0 * s), gy = Math.round(GATE[k][1] / 100 * lv.rows * s - r0 * s); for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) put(gx + x, gy + y, [0, 255, 255], 1); }
  if (opts.grid) for (let r = r0; r < r1; r++) for (let c = c0; c < c1; c++) { if (c % 10 === 0) for (let y = 0; y < s; y++) put((c - c0) * s, (r - r0) * s + y, [255, 255, 255], 0.25); if (r % 10 === 0) for (let x = 0; x < s; x++) put((c - c0) * s + x, (r - r0) * s, [255, 255, 255], 0.25); }
  return { w, h, img };
}
module.exports = { render, png, sheet, hit, originFrac, SHAPE_POINTS, renderLevel, assetAlpha };
if (require.main === module) {
  let argv = process.argv.slice(2), pieces, alpha = 1;
  if (argv[0] === "--level") {
    const flag = (f) => { const i = argv.indexOf(f); if (i < 0) return false; argv.splice(i, 1); return true; };
    const play = flag("--play"), grid = flag("--grid"), li = argv.indexOf("--lib");
    const libFile = li >= 0 ? argv.splice(li, 2)[1] : require("path").join(__dirname, "..", "asset-data", "library.json");
    const lib = require("../src/libraryFiles").readLibraryFile(libFile);   // an index + parts, or one old file
    const lv = (lib.levels || []).find((l) => l.id === argv[1] || l.name === argv[1]);
    if (!lv) { console.error("no level with id or name " + argv[1]); process.exit(1); }
    const [outFile, px, ...win] = argv.slice(2);
    const r = renderLevel(lib, lv, +(px || 6), win.length === 4 ? win.map(Number) : null, { play, grid });
    fs.writeFileSync(outFile, png(r));
    console.log("wrote", outFile, r.w + "x" + r.h);
    process.exit(0);
  }
  if (argv[0] === "--asset") {
    const lib = require("../src/libraryFiles").readLibraryFile(require("path").join(__dirname, "..", "asset-data", "library.json"));
    const a = lib.assets.find((x) => x.id === argv[1]);
    if (!a) { console.error("no asset with id " + argv[1]); process.exit(1); }
    pieces = (a.frames && a.frames[0] && a.frames[0].front) || (a.angles && a.angles.front) || [];
    alpha = assetAlpha(a);
    argv = argv.slice(2);
  } else { pieces = JSON.parse(fs.readFileSync(argv[0], "utf8")); argv = argv.slice(1); }
  const [outFile, zoom, bg, cx, cy, cw, ch] = argv;
  const crop = cx !== undefined ? [+cx, +cy, +cw, +ch] : undefined;
  fs.writeFileSync(outFile, png(render(pieces, { zoom: +(zoom || 4), bg, crop, alpha })));
  console.log("wrote", outFile);
}
