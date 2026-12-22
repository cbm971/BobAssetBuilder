import { enemyMaxHP, allyBaseHP, unitMaxHP, maxPlayerHP, lookBossHP, talkOpensItself, BOSS_HP_MAX } from "./App";

// 2026-12-22: the Demon Lord died in 1.4 s, because a dressed look's HP stops at what the sliders give.
test("Boss HP is a look's pool against you, and never yours or your ally's", () => {
  const look = { type: "character", stats: { hp: 10 } }, boss = { ...look, bossHp: 400 };
  const own = maxPlayerHP(look);
  expect(enemyMaxHP(look)).toBe(own);
  expect(enemyMaxHP(boss)).toBe(400);
  expect(unitMaxHP(boss, {}, 0)).toBe(400);
  expect(unitMaxHP(boss, { friendly: true }, 5)).toBe(own + 5);
  expect(allyBaseHP(boss)).toBe(own);
  expect(maxPlayerHP(boss)).toBe(own);
  expect(lookBossHP({ ...look, bossHp: 1e9 })).toBe(BOSS_HP_MAX);
  expect(allyBaseHP({ type: "enemy", hp: 70 })).toBe(70);
});
test("somebody who talks first does it once per approach, and never again once heard out or recruited", () => {
  expect(talkOpensItself({}, true)).toBe(true);
  expect(talkOpensItself({}, false)).toBe(false);
  for (const ep of [{ talkNear: true }, { talkDone: true }, { friendly: true }]) expect(talkOpensItself(ep, true)).toBe(false);
});
