import test from "node:test";
import assert from "node:assert/strict";
import { layoutFor, hitZone } from "../src/input.js";

const W = 390;
const H = 700;

test("input: layoutFor(390,700) — все зоны на месте, в границах холста", () => {
  const l = layoutFor(W, H);
  assert.equal(l.stats.length, 3);
  assert.deepEqual(l.stats.map((s) => s.id), ["clarity", "focus", "radius"]);
  assert.equal(l.draft.length, 3);
  assert.deepEqual(l.draft.map((d) => d.slot), [0, 1, 2]);
  for (const zone of [...l.stats, ...l.draft, l.skip, l.pause, l.speed, l.share, l.restart]) {
    assert.ok(zone.x >= 0 && zone.y >= 0, "зона слева/сверху холста");
    assert.ok(zone.x + zone.w <= W + 1e-9, "зона справа за холстом");
    assert.ok(zone.y + zone.h <= H + 1e-9, "зона снизу за холстом");
  }
  // stats — в нижних 72 px (h=56 + margin=8 + 8)
  for (const s of l.stats) {
    assert.ok(s.y >= H - 72, `стат-кнопка высоко: y=${s.y}`);
  }
});

test("input: hitZone — центр каждой зоны даёт верную строку", () => {
  const l = layoutFor(W, H);
  const center = (z) => ({ x: z.x + z.w / 2, y: z.y + z.h / 2 });
  assert.equal(hitZone(l, ...Object.values(center(l.stats[0]))), "stat:clarity");
  assert.equal(hitZone(l, ...Object.values(center(l.stats[1]))), "stat:focus");
  assert.equal(hitZone(l, ...Object.values(center(l.stats[2]))), "stat:radius");
  assert.equal(hitZone(l, ...Object.values(center(l.draft[0]))), "draft:0");
  assert.equal(hitZone(l, ...Object.values(center(l.draft[1]))), "draft:1");
  assert.equal(hitZone(l, ...Object.values(center(l.draft[2]))), "draft:2");
  assert.equal(hitZone(l, ...Object.values(center(l.skip))), "skip");
  assert.equal(hitZone(l, ...Object.values(center(l.pause))), "pause");
  assert.equal(hitZone(l, ...Object.values(center(l.speed))), "speed");
  assert.equal(hitZone(l, ...Object.values(center(l.share))), "share");
  assert.equal(hitZone(l, ...Object.values(center(l.restart))), "restart");
});

test("input: hitZone — пустое место и углы → null", () => {
  const l = layoutFor(W, H);
  // центр арены (середина холста) не занят: карточки драфта начинаются выше
  // (y = H/2 - 110), кнопки game over — ниже (y = H/2 + 90)
  assert.equal(hitZone(l, 5, 5), null, "левый верхний угол");
  assert.equal(hitZone(l, W - 5, H - 5), null, "правый нижний угол (под статами)");
  assert.equal(hitZone(l, W / 2, H / 4), null, "верхняя треть по центру");
  assert.equal(hitZone(l, 5, H / 2), null, "левый край посередине");
});