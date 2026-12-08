import test from "node:test";
import assert from "node:assert/strict";
import { createRng } from "../src/rng.js";
import {
  MOB_BASE,
  SPEED_SCALE,
  THOUGHT_PACK,
  isBossWave,
  scaleHp,
  scaleSpeed,
  waveCount,
  waveTypes,
  wavePlan,
} from "../src/waves.js";

const TAU = Math.PI * 2;

test("waves: скейл HP растёт, скорость имеет кап ×1.5", () => {
  assert.equal(scaleHp(1), 1);
  assert.ok(Math.abs(scaleHp(3) - 1.2544) < 1e-4, `scaleHp(3)=${scaleHp(3)}`);
  assert.equal(scaleSpeed(1), 1);
  assert.equal(scaleSpeed(26), 1.5);
  assert.equal(scaleSpeed(100), 1.5);
});

test("waves: количество = 6+2n с капом 40; босс-волна — половина как эскорт", () => {
  assert.equal(waveCount(1), 8);
  assert.equal(waveCount(17), 40);
  assert.equal(isBossWave(5), true);
  // обычный waveCount(5) = 16, эскорт = floor(16/2) = 8
  assert.equal(waveCount(5), 8);
});

test("waves: разблокировки типов по волнам", () => {
  assert.deepEqual(waveTypes(1), ["doom"]);
  assert.ok(waveTypes(2).includes("thought"));
  assert.ok(!waveTypes(1).includes("thought"));
  assert.ok(waveTypes(4).includes("sloth"));
  assert.ok(waveTypes(6).includes("noise"));
  assert.ok(!waveTypes(5).includes("noise"));
});

test("waves: детерминизм плана по (seed, wave); углы в [0,2π); at не убывает", () => {
  const p1 = wavePlan(3, createRng(11));
  const p2 = wavePlan(3, createRng(11));
  assert.deepEqual(p1, p2);
  const p3 = wavePlan(3, createRng(22));
  assert.notDeepEqual(p1.spawns.map((s) => s.angle), p3.spawns.map((s) => s.angle));
  for (const s of p1.spawns) {
    assert.ok(s.angle >= 0 && s.angle < TAU, `angle вне [0,2π): ${s.angle}`);
  }
  for (let i = 1; i < p1.spawns.length; i++) {
    assert.ok(p1.spawns[i].at >= p1.spawns[i - 1].at, "at убывает");
  }
});

test("waves: босс-волна — ровно один босс + эскорт; hp/speed скейлены; мысли пачками по 5", () => {
  const plan = wavePlan(5, createRng(5));
  assert.equal(plan.isBoss, true);
  const bosses = plan.spawns.filter((s) => s.type === "boss");
  assert.equal(bosses.length, 1);
  assert.equal(bosses[0].at, 0.5);
  // Эскорт-СЛОТЫ считаются по различным at (пачки мысли делят общий at;
  // джиттер интервала 0.4 < интервал 1.3 исключает совпадение at у разных слотов).
  const escortAts = new Set(plan.spawns.filter((s) => s.type !== "boss").map((s) => s.at));
  assert.equal(escortAts.size, waveCount(5));
  // скейл: hp и speed каждого моба = база × скейлы волны 5
  const hpS = scaleHp(5);
  const spS = scaleSpeed(5) * SPEED_SCALE;
  for (const s of plan.spawns) {
    assert.ok(Math.abs(s.hp - MOB_BASE[s.type].hp * hpS) < 1e-9, `hp ${s.type}`);
    assert.ok(Math.abs(s.speed - MOB_BASE[s.type].speed * spS) < 1e-9, `speed ${s.type}`);
  }
  // волны без босса: мысли спавнятся пачками THOUGHT_PACK с одинаковым at
  const plan2 = wavePlan(6, createRng(6));
  assert.equal(plan2.isBoss, false);
  const thoughts = plan2.spawns.filter((s) => s.type === "thought");
  assert.ok(thoughts.length > 0, "на волне 6 мысли должны выпасть");
  const atGroups = new Map();
  for (const t of thoughts) {
    if (!atGroups.has(t.at)) atGroups.set(t.at, []);
    atGroups.get(t.at).push(t);
  }
  for (const group of atGroups.values()) {
    assert.equal(group.length, THOUGHT_PACK, "пачка мысли ≠ 5");
  }
  // обычная волна 1: только doom, количество = waveCount(1)
  const plan3 = wavePlan(1, createRng(1));
  assert.equal(plan3.spawns.length, waveCount(1));
  assert.ok(plan3.spawns.every((s) => s.type === "doom"));
});