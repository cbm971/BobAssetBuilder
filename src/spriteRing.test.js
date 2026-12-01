import { spriteRingK, spriteRingVars, SPRITE_RING_UNITS, SPRITE_RING_STOCK_PX } from "./App";

// 🖍 A worn sprite's outline is the same share of the art as in the builder (2026-12-01, the 60s
// Cowboy Hat's band ring showing as a black bar across the hat in play).
describe("sprite outline ring", () => {
  test("BoB's in-play sprite (161.5px across 200 units) gets the builder's ~0.93-unit ring", () => {
    const k = spriteRingK(161.538);
    const ringPx = k * SPRITE_RING_STOCK_PX;
    expect(ringPx / (161.538 / 200)).toBeCloseTo(SPRITE_RING_UNITS, 5); // in design units
    expect(k).toBeLessThan(0.5);
  });

  test("the Cowboy Hat's band ring now stays under the rect and brim laid over it (1.5 units)", () => {
    const unitsOfRing = spriteRingK(161.538) * SPRITE_RING_STOCK_PX / (161.538 / 200);
    expect(unitsOfRing).toBeLessThan(1.5);
  });

  test("never thicker than the stock ring; junk widths leave it alone", () => {
    expect(spriteRingK(5000)).toBe(1);
    expect(spriteRingK(0)).toBe(1);
    expect(spriteRingK(NaN)).toBe(1);
    expect(spriteRingVars(161.538)["--olk"]).toBeCloseTo(spriteRingK(161.538), 3);
  });
});
