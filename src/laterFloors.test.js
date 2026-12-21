// The floors after the demo (2026-12-21): what is built for them never shows in the two-floor game.
import { floorAssets, floorLootAssets, pedestalItemPool, shopStock, enemyGearTagPool, enemyTagPool, gameKillableIds, runFloors, buildRun, migrateLevel } from "./App";
import { GAME_FLOORS, playFloors, floorIsHidden, gameNextFloor, menuLevelLineup, unlockPool, levelOffRun } from "./gameFront";
import { floorEndAnim, migrateAnim } from "./anim";

const item = (id, over) => ({ id, name: id, type: "item", rank: "common", categories: ["T1", "Heal", ""], effect: { kind: "heal", amount: 5 }, ...over });
const LIB = [
  item("cola"), item("t2cloak", { type: "equipment", slot: "jacket", categories: ["T2", "Hat", ""] }),
  item("potion", { homeFloor: "Fantasy", categories: ["T2", "Heal", ""] }),
  item("sword", { type: "weapon", wtype: "melee", homeFloor: "Fantasy", categories: ["T2", "Meelee", "Sword"] }),
  { id: "slime", name: "Slime", type: "enemy", homeFloor: "Fantasy" }, { id: "rat", name: "Rat", type: "enemy" },
];
const ids = (l) => l.map((a) => a.id);

test("the demo is his first two floors, and the switch adds the later ones", () => {
  expect(GAME_FLOORS).toEqual(["Trailer Park", "Vietnam"]);
  expect(playFloors(false)).toEqual(GAME_FLOORS);
  expect(playFloors(true)).toEqual(["Trailer Park", "Vietnam", "Fantasy"]);
  expect(gameNextFloor("Vietnam", false)).toBe("");
  expect(gameNextFloor("Vietnam", true)).toBe("Fantasy");
  expect(gameNextFloor("Fantasy", true)).toBe("");
  expect([floorIsHidden("Fantasy", false), floorIsHidden("Fantasy", true), floorIsHidden("Template", true), floorIsHidden("", false), floorIsHidden("Vietnam", false)]).toEqual([true, false, true, false, false]);
});
test("an item with a home floor rolls there and nowhere else; everything else rolls everywhere", () => {
  const demo = floorAssets(LIB, "Trailor Park"), fant = floorAssets(LIB, "Fantasy");
  expect(ids(demo)).toEqual(["cola", "t2cloak", "rat"]);
  expect(ids(fant)).toEqual(ids(LIB));
  expect(ids(floorAssets(LIB, ""))).toEqual(ids(LIB));      // a level with no floor filters nothing
  expect(floorAssets(LIB, "Vietnam")).toBe(floorAssets(LIB, "Vietnam")); // kept, not rebuilt per roll
  expect(ids(pedestalItemPool(demo, ["Heal"], "or"))).toEqual(["cola"]);
  expect(ids(shopStock(demo, "T2"))).toEqual(["t2cloak"]);
  expect(ids(enemyGearTagPool(demo, "Meelee"))).toEqual([]);
  expect(ids(enemyTagPool(demo, "Enemies"))).toEqual(["rat"]);
  expect(ids(shopStock(fant, "T2"))).toEqual(["t2cloak", "potion", "sword"]);
});
test("bodies on a floor with consumables of its own drop those alone", () => {
  expect(ids(floorLootAssets(LIB, "Fantasy")).sort()).toEqual(["potion"]);
  expect(ids(floorLootAssets(LIB, "Vietnam"))).toEqual(["cola", "t2cloak", "rat"]);
});
test("no menu, medal, Unlocks tile or run of the demo reaches a later floor", () => {
  const lv = (id, floor, west, east) => { const l = migrateLevel({ id, name: id, floor, cols: 160, rows: 46 }); for (const k of Object.keys(l.conns)) l.conns[k] = { open: false, accepts: "" }; if (west) l.conns.W2 = { open: true, accepts: "" }; if (east) l.conns.E2 = { open: true, accepts: "" }; return l; };
  const levels = [lv("in", "Vietnam", 0, 1), lv("mid", "Vietnam", 1, 1), lv("out", "Vietnam", 1, 0), lv("fin", "Fantasy", 0, 1), lv("fmid", "Fantasy", 1, 1), lv("fout", "Fantasy", 1, 0), lv("tpl", "Template", 1, 1)];
  expect(ids(menuLevelLineup(levels, false))).not.toEqual(expect.arrayContaining(["fin"]));
  expect(ids(menuLevelLineup(levels, true))).toEqual(expect.arrayContaining(["fin"]));
  expect(ids(menuLevelLineup(levels, true))).not.toContain("tpl");
  expect(runFloors(levels)).toEqual(["Fantasy", "Vietnam"]);
  for (let s = 0; s < 30; s++) {
    const v = buildRun(levels, "s" + s, { floor: "Vietnam" }), f = buildRun(levels, "s" + s, { floor: "Fantasy" });
    expect(v.order.map((k) => v.nodes[k].level.floor).every((x) => x === "Vietnam")).toBe(true);
    expect(f.order.map((k) => f.nodes[k].level.id)).not.toContain("tpl");
    expect(f.order.map((k) => f.nodes[k].level.id)[0]).toBe("fin");
  }
  expect(levelOffRun({ floor: "Sewer" }, "Fantasy")).toBe(false);
  expect(ids(unlockPool(LIB, "items"))).toEqual(["cola", "t2cloak"]);
  const room = { isRoom: true, floor: "Fantasy", enemies: { "1,1": { enemyId: "slime" } } }, other = { isRoom: true, floor: "", enemies: { "1,1": { enemyTag: "Enemies" } } };
  expect([...gameKillableIds(LIB, [room, other])]).toEqual(["rat"]);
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
