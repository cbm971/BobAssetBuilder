import { creatureShowsAttack } from "./App";

// 2026-12-22: the Elder Dragon breathed fire without opening its mouth.
describe("when a creature's drawn Attack pose shows", () => {
  const art = { side: [{ id: "s" }], attack: [{ id: "a" }] };
  const beast = { type: "enemy", angles: art }, breather = { ...beast, holdPoint: { side: { x: 25, y: 103 } } };
  it("shows through a melee swing, as always", () => {
    expect(creatureShowsAttack(beast, { swingT: 5 }, false)).toBe(true);
    expect(creatureShowsAttack(beast, { swingT: 0 }, false)).toBe(false);
  });
  it("shows while a ranged weapon at its hold point fires, and between the rounds of a stream", () => {
    expect(creatureShowsAttack(breather, { swingT: 5 }, true)).toBe(true);
    expect(creatureShowsAttack(breather, { swingT: 0, autoFire: true }, true)).toBe(true);
    expect(creatureShowsAttack(breather, { swingT: 0 }, true)).toBe(false);
  });
  it("leaves alone an animal just handed a gun, a person, and a creature with no Attack drawn", () => {
    expect(creatureShowsAttack(beast, { swingT: 5 }, true)).toBe(false);
    expect(creatureShowsAttack({ ...breather, type: "character" }, { swingT: 5 }, false)).toBe(false);
    expect(creatureShowsAttack({ ...breather, angles: { side: art.side, attack: [] } }, { swingT: 5 }, true)).toBe(false);
  });
});
