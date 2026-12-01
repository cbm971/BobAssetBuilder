import {
  hitKickSeverity,
  hitKickOf,
  markHit,
  applyHitKick,
  hitShakeOffset,
  tickHitShake,
  HIT_KICK_MIN,
  HIT_KICK_PUSH_CELLS,
  HIT_KICK_SHAKE_CELLS,
} from "./App";

// 💥 HIT KICK (2026-12-01): a small shake + shove on every blow, bigger for bigger hits.
describe("hit kick", () => {
  test("severity is the share of max HP the hit took, floored for any hit, full at 70%", () => {
    expect(hitKickSeverity(0, 50)).toBe(0);
    expect(hitKickSeverity(-3, 50)).toBe(0);
    expect(hitKickSeverity(1, 1000)).toBe(HIT_KICK_MIN);       // a scratch on a big body still twitches
    expect(hitKickSeverity(14, 50)).toBeCloseTo(0.4, 9);        // 28% of its HP
    expect(hitKickSeverity(42, 60)).toBe(1);                    // 70% = full
    expect(hitKickSeverity(200, 60)).toBe(1);                   // never past full
  });

  test("weapons spread out across the kick against a 25 HP body (Tommy < M16 < RPG)", () => {
    const tommy = hitKickSeverity(5, 25), m16 = hitKickSeverity(10, 25), rpg = hitKickSeverity(75, 25);
    expect(tommy).toBeLessThan(m16);
    expect(m16).toBeLessThan(0.7);
    expect(rpg).toBe(1);
  });

  test("bigger hits kick harder, and the biggest is still small (under half a cell)", () => {
    const small = hitKickOf(2, 50, 30), big = hitKickOf(40, 50, 30);
    expect(big.push).toBeGreaterThan(small.push);
    expect(big.amp).toBeGreaterThan(small.amp);
    expect(big.dur).toBeGreaterThanOrEqual(small.dur);
    expect(big.push).toBeCloseTo(HIT_KICK_PUSH_CELLS[1] * 30, 9);
    expect(big.push).toBeLessThan(15);
    expect(big.amp).toBeCloseTo(HIT_KICK_SHAKE_CELLS[1] * 30, 9);
    expect(hitKickOf(0, 50, 30)).toBeNull();
  });

  test("markHit pushes away from the blow; dead centre pushes back from the facing", () => {
    const b = { face: 1 };
    markHit(b, 100, 140); expect(b.hitMark).toEqual({ dir: 1, push: true });
    markHit(b, 200, 140); expect(b.hitMark).toEqual({ dir: -1, push: true });
    markHit(b, 140, 140, false); expect(b.hitMark).toEqual({ dir: -1, push: false });
    const l = { face: -1 }; markHit(l, 140, 140); expect(l.hitMark.dir).toBe(1);
    expect(() => markHit(null, 0, 1)).not.toThrow();
  });

  test("only a marked body that really lost HP kicks; the mark is always used up", () => {
    const b = { face: 1 };
    expect(applyHitKick(b, 10, 50, 30)).toBe(false);            // a burn tick: no mark, no kick
    expect(b.hitShake).toBeUndefined();
    markHit(b, 0, 10);
    expect(applyHitKick(b, 0, 50, 30)).toBe(false);             // shrugged off / god mode
    expect(b.hitMark).toBeNull();
    expect(b.hitShake).toBeUndefined();
    markHit(b, 0, 10);
    expect(applyHitKick(b, 10, 50, 30)).toBe(true);
    expect(b.hitShake.dir).toBe(1);
    expect(b.hitPush.dir).toBe(1);
    expect(b.hitPush.left).toBeGreaterThan(0);
  });

  test("a chainsaw-style mark shakes without a shove", () => {
    const b = { face: 1 };
    markHit(b, 0, 10, false);
    applyHitKick(b, 5, 50, 30);
    expect(b.hitShake).toBeTruthy();
    expect(b.hitPush).toBeUndefined();
  });

  test("pushes never stack past the biggest single one (full auto nudges, it does not sweep)", () => {
    const b = { face: 1 };
    for (let i = 0; i < 10; i++) { markHit(b, 0, 10); applyHitKick(b, 5, 50, 30); }
    expect(b.hitPush.left).toBeCloseTo(hitKickOf(5, 50, 30).push, 9);
    markHit(b, 20, 10); applyHitKick(b, 5, 50, 30);              // hit from the other side: turns it round
    expect(b.hitPush.dir).toBe(-1);
  });

  test("a smaller hit never cuts short a bigger shake still running", () => {
    const b = { face: 1 };
    markHit(b, 0, 10); applyHitKick(b, 25, 50, 30);
    const big = b.hitShake;
    markHit(b, 0, 10); applyHitKick(b, 1, 50, 30);
    expect(b.hitShake).toBe(big);
  });

  test("the shake starts thrown the way of the blow, shrinks, and ends", () => {
    const b = { face: 1 };
    markHit(b, 0, 10); applyHitKick(b, 25, 50, 30);
    const first = hitShakeOffset(b.hitShake);
    expect(first.x).toBeGreaterThan(0);
    const peak = Math.abs(first.x);
    let frames = 0;
    while (b.hitShake && frames < 100) {
      expect(Math.abs(hitShakeOffset(b.hitShake).x)).toBeLessThanOrEqual(peak + 1e-9);
      tickHitShake(b, 1); frames++;
    }
    expect(b.hitShake).toBeNull();
    expect(frames).toBeLessThan(20);                            // a fifth of a second or so
    expect(hitShakeOffset(null)).toEqual({ x: 0, y: 0 });
  });
});
