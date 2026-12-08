import test from "node:test";
import assert from "node:assert/strict";
import { createRng } from "../src/rng.js";
import {
  CHAIN,
  SPLASH,
  SHIELD_FACTOR,
  CRIT,
  GOLD_FACTOR,
  SLOW,
  DRONE,
  HEALER,
  dist,
  targetsInRadius,
  nearestToCenter,
  rollHit,
  chainTargets,
  splashTargets,
  coreHitDamage,
  killGold,
  lifestealHeal,
  droneDamage,
  dronePosition,
  slowFactor,
  healTick,
  HITSTOP_MOB_MS,
  HITSTOP_BOSS_MS,
  hitstopFor,
} from "../src/combat.js";

function mob(overrides = {}) {
  return { id: 1, type: "doom", x: 0, y: 0, hp: 10, maxHp: 10, speed: 0.25, coreDmg: 3, gold: 5, ...overrides };
}

test("combat: targetsInRadius фильтрует; nearestToCenter — ближайший к центру или null", () => {
  const near = mob({ id: 1, x: 0.1, y: 0 });
  const mid = mob({ id: 2, x: 0.2, y: 0 });
  const far = mob({ id: 3, x: 0.9, y: 0 });
  const inR = targetsInRadius([near, mid, far], 0, 0, 0.35);
  assert.equal(inR.length, 2);
  assert.ok(!inR.includes(far));
  assert.equal(nearestToCenter([near, mid, far], 0, 0, 0.35).id, 1);
  assert.equal(nearestToCenter([far], 0, 0, 0.35), null);
  assert.equal(nearestToCenter([], 0, 0, 0.35), null);
});

test("combat: hitstopFor — 35 мс моб, 60 мс босс по ближайшему к точке удара", () => {
  const doom = mob({ id: 1, x: 0.5, y: 0 });
  const boss = mob({ id: 2, type: "boss", x: 0.55, y: 0 });
  // Босс дальше доорма — берём ближайшего (доорма): 35 мс.
  assert.equal(hitstopFor([doom, boss], 0.5, 0), HITSTOP_MOB_MS);
  // Босс ближайший — 60 мс.
  assert.equal(hitstopFor([doom, boss], 0.55, 0), HITSTOP_BOSS_MS);
  // Никого в радиусе 0.15 — дефолт 35 мс (летальный удар: цель уже удалена).
  assert.equal(hitstopFor([mob({ id: 3, x: 0.9, y: 0.9 })], 0, 0), HITSTOP_MOB_MS);
  assert.equal(hitstopFor([], 0, 0), HITSTOP_MOB_MS);
  // Граница радиуса включительно: точно 0.15 считается.
  const edge = mob({ id: 4, type: "boss", x: 0.15, y: 0 });
  assert.equal(hitstopFor([edge], 0, 0), HITSTOP_BOSS_MS);
  assert.equal(HITSTOP_MOB_MS, 35);
  assert.equal(HITSTOP_BOSS_MS, 60);
});

test("combat: rollHit — базовый урон, guaranteed крит ×3, частота ~15%", () => {
  assert.deepEqual(rollHit(10, createRng(1)), { damage: 10, crit: false });
  assert.deepEqual(rollHit(10, createRng(1), { critChance: 1 }), { damage: 30, crit: true });
  const rng = createRng(5);
  let crits = 0;
  for (let i = 0; i < 2000; i++) {
    if (rollHit(10, rng, { critChance: CRIT.chance }).crit) crits++;
  }
  assert.ok(crits > 0, "критов нет вовсе");
  assert.ok(crits <= 500, `критов слишком много: ${crits}`);
});

test("combat: chainTargets — до count ближайших в radius, цель исключена", () => {
  const hit = mob({ id: 1, x: 0, y: 0 });
  const near1 = mob({ id: 2, x: 0.1, y: 0 });
  const near2 = mob({ id: 3, x: -0.1, y: 0 });
  const edge = mob({ id: 4, x: 0, y: 0.2 });
  const out = mob({ id: 5, x: 0, y: 0.9 });
  const res = chainTargets([hit, near1, near2, edge, out], hit, CHAIN.radius, CHAIN.count, createRng(1));
  assert.equal(res.length, 2);
  assert.ok(!res.includes(hit), "цель не должна входить");
  assert.ok(!res.includes(out), "дальняя не должна входить");
  // ближайшая пара: near1/near2 (dist 0.1) ближе edge (0.2)
  assert.deepEqual(new Set(res.map((m) => m.id)), new Set([2, 3]));
});

test("combat: splashTargets — в radius от цели, цель исключена", () => {
  const hit = mob({ id: 1, x: 0, y: 0 });
  const inside = mob({ id: 2, x: 0.15, y: 0 });
  const outside = mob({ id: 3, x: 0.5, y: 0 });
  const res = splashTargets([hit, inside, outside], hit, SPLASH.radius);
  assert.deepEqual(res.map((m) => m.id), [2]);
});

test("combat: coreHitDamage — щит ×0.8", () => {
  assert.equal(coreHitDamage(10), 10);
  assert.equal(coreHitDamage(10, { shield: true }), 10 * SHIELD_FACTOR);
});

test("combat: killGold — ×1.3 с перком", () => {
  assert.equal(killGold(10), 10);
  assert.equal(killGold(10, { gold: true }), 10 * GOLD_FACTOR);
});

test("combat: lifestealHeal — 1 с перком, 0 без", () => {
  assert.equal(lifestealHeal(["chain"]), 0);
  assert.equal(lifestealHeal(["chain", "lifesteal"]), 1);
});

test("combat: dronePosition на окружности; droneDamage = 50%", () => {
  const p = dronePosition(1, DRONE.orbit, DRONE.angularSpeed);
  assert.ok(Math.abs(Math.hypot(p.x, p.y) - DRONE.orbit) < 1e-9);
  // угол = angularSpeed * t = 1.5 при t=1
  assert.ok(Math.abs(p.x - DRONE.orbit * Math.cos(1.5)) < 1e-9);
  assert.equal(droneDamage(10), 10 * DRONE.factor);
});

test("combat: slowFactor — 0.75 внутри ауры с перком, иначе 1", () => {
  assert.equal(slowFactor(0.1, SLOW.radius, true), SLOW.factor);
  assert.equal(slowFactor(0.5, SLOW.radius, true), 1);
  assert.equal(slowFactor(0.1, SLOW.radius, false), 1);
});

test("combat: healTick — лечит соседей в радиусе на rate×dt, кап maxHp, себя не лечит", () => {
  const healer = mob({ id: 1, type: "noise", x: 0, y: 0, hp: 4, maxHp: 8 });
  const ally = mob({ id: 2, x: 0.1, y: 0, hp: 2, maxHp: 10 });
  const hurtAlly = mob({ id: 3, x: -0.1, y: 0, hp: 9.5, maxHp: 10 });
  const farAlly = mob({ id: 4, x: 0.9, y: 0, hp: 1, maxHp: 10 });
  const dt = 0.5;
  const healed = healTick([healer, ally, hurtAlly, farAlly], healer, dt, HEALER.rate);
  // rate×dt = 1 за тик
  assert.equal(ally.hp, 3);
  assert.equal(hurtAlly.hp, 10, "кап maxHp");
  assert.equal(farAlly.hp, 1, "дальний не лечился");
  assert.equal(healer.hp, 4, "себя не лечит");
  assert.ok(healed >= 1.5, `суммарное лечение ${healed}`);
});
