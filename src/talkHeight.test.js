import { talkHeightY, enemyStandH, TALK_RANGE_ROWS } from "./App";

// 2026-12-22: the 1.5x Demon Lord stood on your own floor and could not be talked to.
test("a talker of any size on your floor is in talking height, and one a storey away is not", () => {
  const cell = 30, floor = 36 * cell, you = floor - 7 * cell / 2;
  const off = (scale, feet) => { const top = feet - enemyStandH({ scale }, cell); return Math.abs(talkHeightY(top + enemyStandH({ scale }, cell), cell) - you); };
  for (const scale of [0.5, 1, 1.5, 2.6, 4]) expect(off(scale, floor)).toBeLessThan(1);
  expect(off(1, floor - 9 * cell)).toBeGreaterThan(TALK_RANGE_ROWS * cell);
});
