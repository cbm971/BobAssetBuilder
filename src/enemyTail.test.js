import { withTailSwing, tailSwingOf, normalizeAssetJson, editorReachIssues } from "./App";

describe("a creature's Tail Swing and Defense, as the Enemy creator sets them", () => {
  const beast = { id: "b1", name: "Beast", type: "enemy", hp: 30, defense: 12, effects: [{ id: "z", type: "poisonAura" }] };
  it("ticking it on starts on the ability's own defaults and leaves other effects alone", () => {
    const on = withTailSwing(beast, {});
    expect(tailSwingOf(on)).toEqual({ damage: 10, reach: 1.5, push: 2 });
    expect(on.effects[0]).toBe(beast.effects[0]);
    expect(beast.effects).toHaveLength(1);
  });
  it("a slider changes one number and keeps the same effect", () => {
    const on = withTailSwing(beast, {}), more = withTailSwing(on, { reach: 3 });
    expect(tailSwingOf(more)).toEqual({ damage: 10, reach: 3, push: 2 });
    expect(more.effects).toHaveLength(2);
    expect(more.effects[1].id).toBe(on.effects[1].id);
  });
  it("ticking it off takes only the tail away", () => {
    expect(withTailSwing(withTailSwing(beast, {}), null).effects).toEqual(beast.effects);
  });
  it("both survive a save being loaded back", () => {
    const back = normalizeAssetJson(JSON.parse(JSON.stringify(withTailSwing(beast, { damage: 14 }))));
    expect(back.defense).toBe(12);
    expect(tailSwingOf(back).damage).toBe(14);
    expect(editorReachIssues(back)).toEqual([]);
  });
});
