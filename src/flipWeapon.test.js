// ⇋ FLIP WHOLE WEAPON / FLIP ENDS (2026-12-22): one press turns a weapon over in every pose, state and body.
// Fixtures built here, never his weapons.
import { flipWeaponAsset, flipPiecesAcrossLine, weaponLongAxis, editorReachIssues, pieceOriginPoint, SHAPE_POINTS } from "./App";

const HAND = { front: { x: 150, y: 170 }, back: { x: 150, y: 170 }, side: { x: 100, y: 170 }, up: { x: 143, y: 36 }, crouch: { x: 149, y: 182 } };
const HAND2 = { front: { x: 140, y: 160 }, back: { x: 140, y: 160 }, side: { x: 96, y: 160 }, up: { x: 143, y: 40 }, crouch: { x: 146, y: 160 } };
const handsFor = (k) => (k === "small" ? HAND2 : HAND);
const POSES = ["back", "side", "up", "crouch"];
const centre = (p) => {
  const o = pieceOriginPoint(p), r = ((p.rot || 0) * Math.PI) / 180, dx = p.x + p.w / 2 - o.x, dy = p.y + p.h / 2 - o.y;
  return { x: o.x + dx * Math.cos(r) - dy * Math.sin(r), y: o.y + dx * Math.sin(r) + dy * Math.cos(r) };
};
// A block whose CENTRE is `along` past the hand and `out` to its side, the whole weapon turned to `tilt`
// (0 = hanging straight down), as the editor stores it: an arm block, turning about its top edge.
const put = (h, tilt, out, along, w, hh, more = {}) => {
  const r = tilt * Math.PI / 180, cx = h.x + out * Math.cos(r) - along * Math.sin(r), cy = h.y + out * Math.sin(r) + along * Math.cos(r);
  const rot = ((tilt + (more.turn || 0)) % 360 + 360) % 360, a = rot * Math.PI / 180;
  const { turn, ...rest } = more; void turn;
  const x = cx + (hh / 2) * Math.sin(a) - w / 2, y = cy - (hh / 2) * Math.cos(a); // top-centre pivot, back from the centre
  return { id: "p" + out + "_" + along + "_" + w, kind: "rect", x: Math.round(x * 1000) / 1000, y: Math.round(y * 1000) / 1000, w, h: hh, color: "#8a929c", limb: "arm", rot, ...rest };
};
// An axe: haft in the fist, a head on ONE side, a hitbox and a cutter on that side too.
const axe = (h, tilt) => [
  put(h, tilt, 0, 22, 5, 60, { id: "haft" }),
  put(h, tilt, -9, 44, 14, 16, { id: "head" }),
  put(h, tilt, 6, 44, 6, 10, { id: "spike", kind: "tri2" }),
  put(h, tilt, -14, 44, 4, 4, { id: "hole", isCutter: true }),
  put(h, tilt, -10, 40, 20, 24, { id: "hit", isHitbox: true }),
];
const poses = (hands, make) => ({ front: [], ...Object.fromEntries(POSES.map((k) => [k, make(hands[k], k === "side" ? 324 : k === "up" ? 182 : 352)])) });
const axeAsset = () => {
  const st = (hands) => ({ rest: poses(hands, axe), fire: poses(hands, axe), fire2: poses(hands, axe) });
  const variants = { default: { states: st(HAND) }, small: { states: st(HAND2) } };
  return { id: "axe", name: "Axe", type: "weapon", wtype: "melee", damage: 9, guideId: "default", variants, states: variants.default.states, angles: variants.default.states.rest };
};
const everyList = (a) => Object.entries(a.variants).flatMap(([fit, v]) => Object.entries(v.states).flatMap(([st, ps]) => POSES.map((pose) => ({ fit, st, pose, list: ps[pose] }))));
const by = (list, id) => list.find((p) => p.id === id);
// which side of the haft a block is on (sign), and how far along it
const place = (list, id) => {
  const haft = by(list, "haft"), h = centre(haft), c = centre(by(list, id)), r = haft.rot * Math.PI / 180;
  return { out: (c.x - h.x) * Math.cos(r) + (c.y - h.y) * Math.sin(r), along: -(c.x - h.x) * Math.sin(r) + (c.y - h.y) * Math.cos(r) };
};
const same = (a, b) => {
  expect(b.length).toBe(a.length);
  a.forEach((p, i) => {
    const q = b[i];
    for (const k of ["x", "y", "w", "h", "rot"]) expect(q[k] || 0).toBeCloseTo(p[k] || 0, 6);
    expect(q.kind).toBe(p.kind); expect(q.points).toEqual(p.points); expect(q.id).toBe(p.id);
  });
};

describe("flipWeaponAsset", () => {
  test("the head changes sides in every pose, state and body, and the haft stays in the fist", () => {
    const a = axeAsset(), b = flipWeaponAsset(a, { handsFor });
    const before = everyList(a), after = everyList(b);
    expect(after.length).toBe(24);
    before.forEach(({ list }, i) => {
      const next = after[i].list;
      const h0 = centre(by(list, "haft")), h1 = centre(by(next, "haft"));
      expect(h1.x).toBeCloseTo(h0.x, 2); expect(h1.y).toBeCloseTo(h0.y, 2);
      expect(((by(next, "haft").rot - by(list, "haft").rot) % 180 + 180) % 180).toBeCloseTo(0, 6);
      for (const id of ["head", "spike", "hole", "hit"]) { // the hitbox and the cutter ride with the head
        const p = place(list, id), q = place(next, id);
        expect(q.out).toBeCloseTo(-p.out, 2); expect(q.along).toBeCloseTo(p.along, 2);
      }
    });
  });
  test("Flip ends brings the far end to the near side of the hand and leaves the edge where it faces", () => {
    const a = axeAsset(), b = flipWeaponAsset(a, { handsFor, side: "ends" });
    everyList(a).forEach(({ list, fit, pose }, i) => {
      const next = everyList(b)[i].list, h = handsFor(fit)[pose];
      const r = by(list, "haft").rot * Math.PI / 180;
      const rel = (l, id) => { const c = centre(by(l, id)); return { out: (c.x - h.x) * Math.cos(r) + (c.y - h.y) * Math.sin(r), along: -(c.x - h.x) * Math.sin(r) + (c.y - h.y) * Math.cos(r) }; };
      for (const id of ["haft", "head", "hit"]) { const p = rel(list, id), q = rel(next, id); expect(q.along).toBeCloseTo(-p.along, 2); expect(q.out).toBeCloseTo(p.out, 2); }
    });
  });
  test.each(["edge", "ends"])("a second press gives the drawing back exactly (%s)", (side) => {
    const a = axeAsset(), c = flipWeaponAsset(flipWeaponAsset(a, { handsFor, side }), { handsFor, side });
    everyList(a).forEach(({ list }, i) => same(list, everyList(c)[i].list));
    expect(c.angles).toBe(c.states.rest);
  });
  test("a handle held off its middle still comes back on the second press", () => {
    const a = axeAsset();
    const off = (h, tilt) => [put(h, tilt, 7, 0, 8, 24, { id: "grip" }), put(h, tilt, -4, 10, 6, 40, { id: "barrel" }), put(h, tilt, -12, 30, 5, 34, { id: "tube" })];
    const v = { rest: poses(HAND, off), fire: poses(HAND, off) };
    const g = { ...a, variants: { default: { states: v } }, states: v, angles: v.rest };
    const twice = flipWeaponAsset(flipWeaponAsset(g, { handsFor }), { handsFor });
    everyList(g).forEach(({ list }, i) => same(list, everyList(twice)[i].list));
  });
  test("live edits not yet flushed into the state are flipped, not lost", () => {
    const a = axeAsset(), added = { id: "new", kind: "rect", x: 60, y: 200, w: 6, h: 6, color: "#ffffff" };
    const edited = { ...a, angles: { ...a.states.fire, side: [...a.states.fire.side, added] } };
    const b = flipWeaponAsset(edited, { handsFor, wState: "fire" });
    expect(by(b.angles.side, "new")).toBeTruthy();
    expect(b.angles).toBe(b.states.fire);
    expect(b.variants.default.states.fire).toBe(b.states.fire);
    expect(by(b.states.rest.side, "new")).toBeUndefined();
  });
  test("a gun: the trigger side changes, the muzzle stays at its end; ends sends the muzzle back", () => {
    const gun = (h) => [put(h, 0, 0, 20, 8, 60, { id: "haft" }), put(h, 0, -10, 6, 12, 5, { id: "trigger" }), put(h, 0, 0, 54, 4, 4, { id: "muzzle", isMuzzle: true })];
    const fire = (h) => [...gun(h), put(h, 0, 5, 62, 20, 14, { id: "flash", kind: "tri" })];
    const st = { rest: poses(HAND, gun), fire: poses(HAND, fire) }, a = { ...axeAsset(), wtype: "ranged", variants: { default: { states: st } }, states: st, angles: st.rest };
    const e = flipWeaponAsset(a, { handsFor }), n = flipWeaponAsset(a, { handsFor, side: "ends" });
    for (const s of ["rest", "fire"]) {
      expect(centre(by(e.states[s].side, "trigger")).x).toBeCloseTo(110, 3);
      expect(centre(by(e.states[s].side, "muzzle"))).toEqual({ x: 100, y: 224 });
      expect(centre(by(n.states[s].side, "muzzle")).y).toBeCloseTo(116, 3);
      expect(centre(by(n.states[s].side, "trigger")).x).toBeCloseTo(90, 3);
    }
  });
  test("a bow turns about its arrow, not along its own limb", () => {
    const h = HAND.side, bow = [put(h, 0, 0, 0, 90, 20, { id: "limb", kind: "halfcircle" }), put(h, 0, 0, -10, 3, 50, { id: "arrow" })];
    expect(weaponLongAxis(bow, h, false).deg).toBe(90);
  });
  test("the editor could have made the result", () => {
    for (const side of ["edge", "ends"]) expect(editorReachIssues(flipWeaponAsset(axeAsset(), { handsFor, side }))).toEqual([]);
  });
  test("stats, name and id are untouched, the input is not mutated, and an empty weapon is refused", () => {
    const a = axeAsset(), was = JSON.stringify(a), b = flipWeaponAsset(a, { handsFor });
    expect(JSON.stringify(a)).toBe(was);
    expect([b.id, b.name, b.damage, b.wtype, b.guideId]).toEqual(["axe", "Axe", 9, "melee", "default"]);
    const none = { rest: { side: [] }, fire: {} };
    expect(flipWeaponAsset({ type: "weapon", states: none, angles: {}, variants: { default: { states: none } } }, { handsFor })).toBeNull();
    expect(flipWeaponAsset({ type: "prop", angles: {} }, { handsFor })).toBeNull();
  });
});

describe("flipPiecesAcrossLine", () => {
  const down = { x: 100, y: 100, deg: 90 };
  test("a half triangle is really mirrored, and is a half triangle again when turned back", () => {
    const p = { id: "t", kind: "tri2", x: 90, y: 90, w: 10, h: 12, color: "#fff" }, [q] = flipPiecesAcrossLine([p], down);
    expect(q.kind).toBe("poly");
    expect(q.points).toEqual(SHAPE_POINTS.tri2.map(([x, y]) => [1 - x, y]));
    expect(flipPiecesAcrossLine([q], down)[0]).toEqual(p);
  });
  test("letters and emoji keep the right way up", () => {
    for (const kind of ["text", "emoji"]) for (const deg of [90, 0]) {
      const p = { id: "w", kind, text: "HI", x: 110, y: 104, w: 20, h: 10, color: "#fff" }, [q] = flipPiecesAcrossLine([p], { ...down, deg });
      expect(q.kind).toBe(kind); expect(q.rot || 0).toBe(0);
    }
  });
  test("an old negative turn comes back as it was", () => {
    const p = { id: "n", kind: "rect", x: 90, y: 90, w: 4, h: 30, rot: -5, color: "#fff" };
    expect(flipPiecesAcrossLine(flipPiecesAcrossLine([p], down), down)[0]).toEqual(p);
  });
});

describe("Redo survives the press on its own button", () => {
  const { undoneKey, redoSurvives } = require("./App");
  const rec = { id: "a", angles: { side: [{ id: "p", x: 1 }] }, savedAt: 5, editedFrom: 4 };
  it("the record an Undo put back still counts as untouched after an autosave re-stamps it", () => {
    expect(redoSurvives({ ...rec, savedAt: 9, editedFrom: 5 }, undoneKey(rec))).toBe(true);
    expect(redoSurvives({ id: "a", angles: rec.angles }, undoneKey(rec))).toBe(true);
  });
  it("a real change ends the redo list, and so does never having undone anything", () => {
    expect(redoSurvives({ ...rec, angles: { side: [{ id: "p", x: 2 }] } }, undoneKey(rec))).toBe(false);
    expect(redoSurvives(rec, null)).toBe(false);
  });
});
