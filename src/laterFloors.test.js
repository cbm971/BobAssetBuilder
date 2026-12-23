// The Fantasy floor (2026-12-21), third of the game's three since 2026-12-23, its Dungeon, and the switch
// that keeps a floor still being built out of what players get.
import { floorAssets, floorLootAssets, pedestalItemPool, shopStock, enemyGearTagPool, enemyTagPool, gameKillableIds, runFloors, buildRun, migrateLevel, runRole, editorReachIssues, multiLegPivot, itemRank } from "./App";
import { GAME_FLOORS, playFloors, floorIsHidden, gameNextFloor, menuLevelLineup, unlockPool, levelOffRun, LATER_FLOORS, fullGameOn } from "./gameFront";
import { floorEndAnim, migrateAnim } from "./anim";

const item = (id, over) => ({ id, name: id, type: "item", rank: "common", categories: ["T1", "Heal", ""], effect: { kind: "heal", amount: 5 }, ...over });
const LIB = [
  item("cola"), item("t2cloak", { type: "equipment", slot: "jacket", categories: ["T2", "Hat", ""] }),
  item("potion", { homeFloor: "Fantasy", categories: ["T2", "Heal", ""] }),
  item("sword", { type: "weapon", wtype: "melee", homeFloor: "Fantasy", categories: ["T2", "Meelee", "Sword"] }),
  { id: "slime", name: "Slime", type: "enemy", homeFloor: "Fantasy" }, { id: "rat", name: "Rat", type: "enemy" },
];
const ids = (l) => l.map((a) => a.id);

test("the game is three floors with no switch, and a floor still being built stays hidden without one", () => {
  expect(GAME_FLOORS).toEqual(["Trailer Park", "Vietnam", "Fantasy"]);
  expect(LATER_FLOORS).toEqual([]);
  expect(fullGameOn()).toBe(false);
  expect(playFloors()).toEqual(GAME_FLOORS);
  expect(["Trailer Park", "Vietnam", "Fantasy"].map((f) => gameNextFloor(f))).toEqual(["Vietnam", "Fantasy", ""]);
  expect(["Fantasy", "Dungeon", "Vietnam", "", "Template"].map((f) => floorIsHidden(f))).toEqual([false, false, false, false, true]);
  expect(playFloors(true, ["Moon"])).toEqual([...GAME_FLOORS, "Moon"]);
  expect(playFloors(false, ["Moon"])).toEqual(GAME_FLOORS);
  expect([floorIsHidden("Moon", false, ["Moon"]), floorIsHidden("Moon", true, ["Moon"])]).toEqual([true, false]);
});
test("an item with a home floor rolls there and nowhere else; everything else rolls everywhere", () => {
  const tp = floorAssets(LIB, "Trailor Park"), fant = floorAssets(LIB, "Fantasy");
  expect(ids(tp)).toEqual(["cola", "t2cloak", "rat"]);
  expect(ids(fant)).toEqual(ids(LIB));
  expect(ids(floorAssets(LIB, "Dungeon"))).toEqual(ids(LIB)); // its sub-floor, tried on its own
  expect(ids(floorAssets(LIB, ""))).toEqual(ids(LIB));      // a level with no floor filters nothing
  expect(floorAssets(LIB, "Vietnam")).toBe(floorAssets(LIB, "Vietnam")); // kept, not rebuilt per roll
  expect(ids(pedestalItemPool(tp, ["Heal"], "or"))).toEqual(["cola"]);
  expect(ids(shopStock(tp, "T2"))).toEqual(["t2cloak"]);
  expect(ids(enemyGearTagPool(tp, "Meelee"))).toEqual([]);
  expect(ids(enemyTagPool(tp, "Enemies"))).toEqual(["rat"]);
  expect(ids(shopStock(fant, "T2"))).toEqual(["t2cloak", "potion", "sword"]);
});
test("bodies on a floor with consumables of its own drop those alone", () => {
  expect(ids(floorLootAssets(LIB, "Fantasy")).sort()).toEqual(["potion"]);
  expect(ids(floorLootAssets(LIB, "Vietnam"))).toEqual(["cola", "t2cloak", "rat"]);
});
test("a run of one floor never reaches another's sealed levels, and the menus know all three", () => {
  const lv = (id, floor, west, east) => { const l = migrateLevel({ id, name: id, floor, cols: 160, rows: 46 }); for (const k of Object.keys(l.conns)) l.conns[k] = { open: false, accepts: "" }; if (west) l.conns.W2 = { open: true, accepts: "" }; if (east) l.conns.E2 = { open: true, accepts: "" }; return l; };
  const levels = [lv("in", "Vietnam", 0, 1), lv("mid", "Vietnam", 1, 1), lv("out", "Vietnam", 1, 0), lv("fin", "Fantasy", 0, 1), lv("fmid", "Fantasy", 1, 1), lv("fout", "Fantasy", 1, 0), lv("tpl", "Template", 1, 1)];
  expect(ids(menuLevelLineup(levels))).toEqual(expect.arrayContaining(["fin"]));
  expect(ids(menuLevelLineup(levels))).not.toContain("tpl");
  expect(runFloors(levels)).toEqual(["Fantasy", "Vietnam"]);
  for (let s = 0; s < 30; s++) {
    const v = buildRun(levels, "s" + s, { floor: "Vietnam" }), f = buildRun(levels, "s" + s, { floor: "Fantasy" });
    expect(v.order.map((k) => v.nodes[k].level.floor).every((x) => x === "Vietnam")).toBe(true);
    expect(f.order.map((k) => f.nodes[k].level.id)).not.toContain("tpl");
    expect(f.order.map((k) => f.nodes[k].level.id)[0]).toBe("fin");
  }
  expect(levelOffRun({ floor: "Sewer" }, "Fantasy")).toBe(false);
  expect(["Fantasy", "Vietnam", "Trailer Park", ""].map((f) => levelOffRun({ floor: "Dungeon" }, f))).toEqual([false, true, true, false]);
  expect(runRole(lv("d", "Dungeon", 1, 1))).toBe("side");
  expect(ids(unlockPool(LIB, "items"))).toEqual(["cola", "potion", "sword", "t2cloak"]);
  const room = { isRoom: true, floor: "Fantasy", enemies: { "1,1": { enemyId: "slime" } } }, other = { isRoom: true, floor: "", enemies: { "1,1": { enemyTag: "Enemies" } } };
  expect([...gameKillableIds(LIB, [room, other])].sort()).toEqual(["rat", "slime"]);
});
test("a closing scene that leads to a floor plays only on the way there", () => {
  const a = (id, over) => migrateAnim({ id, trigger: "floor", floor: "Vietnam", ...over }, () => "x");
  const beta = a("beta"), isekai = a("isekai", { toFloor: "Fantasy" });
  for (const list of [[beta, isekai], [isekai, beta]]) {
    expect(floorEndAnim(list, "Vietnam", "").id).toBe("beta");
    expect(floorEndAnim(list, "Vietnam", "Fantasy").id).toBe("isekai");
  }
  expect("toFloor" in beta).toBe(false);
});

// 🎁 A conversation can hand you an item (the System's class choice).
describe("the give act", () => {
  const { migrateDialogue, dialogueAdvance, giveableItems, dialogueActNeedsPerson } = require("./App");
  const tree = { id: "d", name: "d", start: "n", nodes: { n: { id: "n", speaker: "S", text: "Pick.", choices: [{ id: "a", text: "Sword.", to: "", act: "give", giveId: "sword1" }, { id: "b", text: "Nothing.", to: "", act: "" }] } } };
  it("carries the item through a load and out of the choice, and only when one is set", () => {
    const d = migrateDialogue(tree);
    expect(dialogueAdvance(d, "n", 0)).toMatchObject({ ok: true, act: "give", giveId: "sword1" });
    expect("giveId" in d.nodes.n.choices[1]).toBe(false);
    expect("giveId" in dialogueAdvance(d, "n", 1)).toBe(false);
    expect(dialogueActNeedsPerson("give")).toBe(false);
  });
  it("offers gear, weapons and consumables, never skins, people or props", () => {
    const list = [{ id: "1", type: "weapon", name: "B" }, { id: "2", type: "equipment", slot: "skin", name: "S" }, { id: "3", type: "item", name: "A" }, { id: "4", type: "prop", name: "P" }, { id: "5", type: "equipment", slot: "hat", name: "C" }, { id: "6", type: "character", name: "D" }];
    expect(giveableItems(list).map((a) => a.id)).toEqual(["3", "1", "5"]);
  });
});

describe("a shop tag's or-sides may each ask for several tags", () => {
  const it2 = (id, cats) => item(id, { categories: cats });
  const stock = [it2("ale", ["T2", "Drink", ""]), it2("cola2", ["T1", "Drink", ""]), it2("pie", ["T2", "Food", ""]), it2("hat", ["T2", "Hat", ""])];
  const names = (tag) => shopStock(stock, tag).map((a) => a.id).sort();
  it("T2 and Drink or T2 and Food", () => expect(names("T2 and Drink or T2 and Food")).toEqual(["ale", "pie"]));
  it("plain or / and are as before", () => {
    expect(names("Drink or Food")).toEqual(["ale", "cola2", "pie"]);
    expect(names("T2 and Drink")).toEqual(["ale"]);
  });
});

describe("the REAL library's Fantasy floor", () => {
  const lib = require("./libraryFiles").readLibraryFile(require("path").join(__dirname, "..", "asset-data", "library.json"));
  const levels = lib.levels.filter((l) => l.floor === "Fantasy" && !l.isRoom);
  const own = lib.assets.filter((a) => a.homeFloor === "Fantasy");
  it("has levels, and every run on it is a whole run", () => {
    expect(levels.length).toBeGreaterThan(8);
    for (let i = 0; i < 40; i++) expect(buildRun(lib.levels, "f" + i, { floor: "Fantasy" }).order.length).toBe(8);
  });
  it("rolls none of its things on the first two floors", () => {
    const ids = new Set(own.map((a) => a.id));
    for (const floor of ["Trailer Park", "Vietnam"]) for (const cats of [[], ["T2"], ["Rare"], ["Good"], ["Heal"]]) {
      expect(pedestalItemPool(floorAssets(lib.assets, floor), cats, "and").filter((a) => ids.has(a.id))).toEqual([]);
    }
  });
  it("has a dungeon under it, and every way down comes back up", () => {
    const base = lib.levels.filter((l) => l.floor === "Fantasy" && !l.isRoom && runRole(l) === "middle");
    expect(base.length).toBeGreaterThanOrEqual(25);
    let runs = 0; const seen = new Set();
    for (let i = 0; i < 80; i++) {
      const r = buildRun(lib.levels, "d" + i, { floor: "Fantasy" }), all = Object.values(r.nodes), down = all.filter((n) => n.level.floor === "Dungeon");
      expect(r.order.length).toBe(8);
      expect(all.every((n) => ["Fantasy", "Dungeon"].includes(n.level.floor))).toBe(true);
      if (!down.length) continue;
      runs++; for (const n of down) seen.add(n.level.id);
      const gate = (n, k) => n.level.conns[k] && n.level.conns[k].open;
      expect(down.some((n) => gate(n, "N1"))).toBe(true); expect(down.some((n) => gate(n, "N2"))).toBe(true);
    }
    expect(runs).toBeGreaterThan(5); expect(seen.size).toBeGreaterThan(3);
    for (let i = 0; i < 20; i++) for (const floor of ["Trailer Park", "Vietnam"]) expect(Object.values(buildRun(lib.levels, "d" + i, { floor }).nodes).some((n) => ["Fantasy", "Dungeon"].includes(n.level.floor))).toBe(false);
  });
  it("has no pedestal that can roll a Legendary, or that rolls nothing", () => {
    const pool = floorAssets(lib.assets, "Fantasy");
    const rooms = new Set(levels.flatMap((l) => Object.values(l.markers || {}).filter((m) => m.kind === "door").map((m) => m.tag)));
    for (const l of lib.levels.filter((x) => levels.includes(x) || x.floor === "Dungeon" || rooms.has(x.roomTag))) for (const m of Object.values(l.markers || {})) if (m.kind === "pedestal") {
      const got = pedestalItemPool(pool, m.cats, m.logic);
      expect([l.name, got.length > 0, got.filter((a) => itemRank(a) === "mystic").map((a) => a.name)]).toEqual([l.name, true, []]);
    }
  });
  it("is made of things his editor can make", () => {
    for (const a of own) expect([a.name, editorReachIssues(a)]).toEqual([a.name, []]);
  });
  it("walks every creature on two legs or more, never on its whole body", () => {
    for (const a of own.filter((x) => x.type === "enemy" && x.enemyKind !== "look" && !x.flies)) {
      const side = (a.angles && a.angles.side) || [];
      const legs = new Set(side.filter((p) => p.limb === "leg").map((p) => p.id));
      expect([a.name, !!multiLegPivot(side, legs, 10)]).toEqual([a.name, true]);
    }
  });
  it("keeps each keeper's version of a room the same room", () => {
    const same = ({ id, name, savedAt, editedFrom, enemies, markers, ...rest }) => rest;
    for (const n of ["Cottage", "Tavern", "Dungeon"]) {
      const base = lib.levels.find((l) => l.name === n);
      for (const v of [" Shop Keeper", " Evil Shop Keeper"]) expect(same(lib.levels.find((l) => l.name === n + v))).toEqual(same(base));
    }
  });
  it("has three starts and three endings on the same ground, and only those change between seeds", () => {
    const shell = ({ conns, cols, fg, front, climb }) => ({ conns, cols, fg, front, climb });
    for (const [ids, end] of [[["fnts001", "fnts002", "fnts003"], false], [["fnte001", "fnte002", "fnte003"], true]]) {
      const [one, ...rest] = ids.map((id) => lib.levels.find((l) => l.id === id));
      const anim = (l) => Object.entries(l.markers).filter(([, m]) => m.kind === "anim");
      const ground = (l) => Object.fromEntries(Object.entries(shell(l)).map(([k, v]) => [k, k === "fg" ? Object.keys(v).sort() : v]));
      for (const v of rest) { expect(ground(v)).toEqual(ground(one)); expect(anim(v)).toEqual(anim(one)); }
      const seen = new Set(), only = lib.levels.filter((l) => !rest.includes(l));
      for (let i = 0; i < 60; i++) {
        const a = buildRun(only, "fv" + i, { floor: "Fantasy" }), b = buildRun(lib.levels, "fv" + i, { floor: "Fantasy" });
        const A = a.order.map((k) => a.nodes[k].level.id), B = b.order.map((k) => b.nodes[k].level.id), at = end ? A.length - 1 : 0;
        seen.add(B[at]);
        const cut = (x) => x.slice(1, -1);
        expect(cut(B)).toEqual(cut(A));
      }
      expect([...seen].sort()).toEqual([...ids].sort());
    }
  });
});
