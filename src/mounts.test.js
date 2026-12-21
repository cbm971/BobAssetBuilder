// 🐎 Mounts (Blake, 2026-12-21: rideable horses, and the giraffe once it is a pet).
import { creatureRideable, mountSeat, mountLiftCells, mountWalkSpeed, canMount, dismount, cleanRidePoint, playerWalkSpeed, playerPoseKey, normalizeAssetJson, newAsset, mountedPoseBlocks, isFollower, MOUNT_MAX_SPEED } from "./App";

const box = (id, x, y, w, h, o = {}) => ({ id, kind: "rect", x, y, w, h, color: "#855", rot: 0, ...o });
const horse = (o = {}) => ({ id: "h", type: "enemy", scale: 1.4, rideable: true, hostile: false, stats: { speed: 11, agility: 6 }, angles: { side: [
  box("body", 40, 60, 120, 40), box("neck", 10, 10, 30, 60), box("l1", 45, 98, 12, 52, { limb: "leg" }), box("l2", 140, 98, 12, 52, { limb: "leg" }),
] }, ...o });

test("only a ticked creature can be ridden, and only when it is alive, awake and not an enemy", () => {
  expect(creatureRideable(horse())).toBe(true);
  expect(creatureRideable(horse({ rideable: false }))).toBe(false);
  expect(creatureRideable({ ...horse(), type: "character" })).toBe(false);
  expect(canMount(horse(), {}, undefined)).toBe(true); // undefined HP = nothing has hurt it yet
  expect(canMount(horse(), {}, 0)).toBe(false);
  expect(canMount(horse(), { down: 5 }, 10)).toBe(false);
  expect(canMount(horse(), { ride: { mount: true } }, 10)).toBe(false);
  const wild = horse({ hostile: true });
  expect(canMount(wild, {}, 10)).toBe(false);
  expect(canMount(wild, { friendly: true }, 10)).toBe(true); // the giraffe, once caught
});

test("the seat is the saddle you set, or the top of the back over the legs", () => {
  expect(mountSeat(horse())).toEqual({ x: 98.5, y: 60 });
  expect(mountSeat(horse({ ridePoint: { x: 80, y: 55 } }))).toEqual({ x: 80, y: 55 });
  expect(cleanRidePoint({ x: null, y: 4 })).toBe(null);
  expect(cleanRidePoint({ x: 900, y: -4 })).toEqual({ x: 200, y: 0 });
  const small = mountLiftCells(horse()), tall = mountLiftCells(horse({ scale: 2.4 }));
  expect(tall).toBeGreaterThan(small);
  expect(mountLiftCells(horse({ scale: 0.5 }))).toBe(0); // a pony shorter than your legs never sinks you
});

test("a mount walks at its own Speed past a person's 10, and never slower than you", () => {
  const at = (speed, foot = 0) => mountWalkSpeed(horse({ stats: { speed } }), foot);
  expect(at(5)).toBeCloseTo(playerWalkSpeed(5, false));
  expect(at(13)).toBeGreaterThan(at(10));
  expect(at(99)).toBe(at(MOUNT_MAX_SPEED));
  expect(at(2, playerWalkSpeed(10, false))).toBe(playerWalkSpeed(10, false));
});

test("getting off puts your feet where the animal's are and frees it", () => {
  const ep = { ride: { mount: true }, friendly: true }, p = { y: 100, mount: { ep, lift: 75 } };
  expect(isFollower(ep)).toBe(true); // a ridden animal still goes through a gate with you
  expect(isFollower({ friendly: true, ride: { car: 1 } })).toBe(false);
  expect(dismount(p)).toBe(true);
  expect(p).toEqual({ y: 175, mount: null }); expect(ep.ride).toBe(null);
  expect(dismount(p)).toBe(false);
});

test("in the saddle you are side-on, and both legs turn one way", () => {
  expect(playerPoseKey({ mount: {}, aiming: true, aimDir: -1 })).toBe("side");
  const body = [box("t", 80, 60, 40, 80), box("a", 88, 170, 12, 90, { limb: "leg" }), box("b", 104, 170, 12, 90, { limb: "leg" })];
  const out = mountedPoseBlocks(body, { arm: 40, legSwing: -34 }, true, true).filter((b) => b.limb === "leg");
  expect(out).toHaveLength(2);
  expect(Math.sign(out[0].rot)).toBe(Math.sign(out[1].rot));
  expect(out[0].rot).not.toBe(0);
});

test("Rideable and the saddle survive a save", () => {
  const m = normalizeAssetJson({ ...newAsset("enemy"), rideable: true, ridePoint: { x: 112, y: 124 } });
  expect(m.rideable).toBe(true); expect(m.ridePoint).toEqual({ x: 112, y: 124 });
  expect(normalizeAssetJson({ ...newAsset("enemy") }).rideable).toBe(false);
});
