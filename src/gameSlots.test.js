import { GAME_KEYS, GAME_SLOTS, slotKey, normalizeGameSlot, stepGameSlot } from "./gameFront";

describe("save files", () => {
  test("file 1 is the keys the game always used, so old progress is file 1", () => {
    expect(slotKey(GAME_KEYS.record, 1)).toBe("game:record");
    expect(slotKey(GAME_KEYS.saves, 1)).toBe("game:saves");
    expect(slotKey(GAME_KEYS.record, 2)).toBe("game:record@2");
    expect(slotKey(GAME_KEYS.saves, 3)).toBe("game:saves@3");
  });
  test("a bad slot reads as file 1", () => {
    for (const v of [null, undefined, 0, -1, GAME_SLOTS + 1, "x", 1.2]) expect(normalizeGameSlot(v)).toBe(1);
    expect(normalizeGameSlot("2")).toBe(2);
  });
  test("left/right wraps through every file", () => {
    expect(stepGameSlot(1, 1)).toBe(2);
    expect(stepGameSlot(GAME_SLOTS, 1)).toBe(1);
    expect(stepGameSlot(1, -1)).toBe(GAME_SLOTS);
  });
});
