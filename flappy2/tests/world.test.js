import test from "node:test";
import assert from "node:assert/strict";
import { WORLD, PICKUP_TYPES, createWorld, stepWorld, gapRange } from "../src/world.js";

// Детерминированный rand по последовательности; лишних вызовов не терпит.
const seq = (values) => {
  let i = 0;
  return () => {
    if (i >= values.length) throw new Error("rand: больше вызовов, чем в последовательности");
    return values[i++];
  };
};

test("createWorld: 3 колонны, x монотонно растёт, при score 0 все static", () => {
  const w = createWorld({ width: 400, height: 600, rand: () => 0.99 });
  assert.equal(w.pipes.length, 3);
  assert.ok(w.pipes[0].x < w.pipes[1].x && w.pipes[1].x < w.pipes[2].x);
  for (const p of w.pipes) assert.equal(p.kind, "static");
  const [, hi] = gapRange(w);
  assert.ok(w.pipes[0].gapY <= hi);
});

test("stepWorld: сдвиг влево на speed*dt, scrollX и t растут", () => {
  const w = createWorld({ width: 400, height: 600, rand: () => 0.5 });
  const x0 = w.pipes[0].x;
  stepWorld(w, { x: 100, y: 300 }, 0.1); // speed = 165 (score 0) → 16.5 px
  assert.equal(w.pipes[0].x, x0 - 16.5);
  assert.equal(w.scrollX, 16.5);
  assert.equal(w.t, 0.1);
});

test("рецикл: ушедшая колонна переносится вправо, count не меняется", () => {
  const w = createWorld({ width: 400, height: 600, rand: () => 0.5 });
  w.pipes[0].x = -100;
  stepWorld(w, { x: 100, y: 300 }, 0.01);
  assert.equal(w.pipes.length, 3);
  const maxX = Math.max(w.pipes[1].x, w.pipes[2].x);
  assert.equal(w.pipes[0].x, maxX + WORLD.spacing);
  assert.equal(w.pipes[0].passed, false);
});

test("очки: ровно одно событие scored на колонну, без дублей", () => {
  const w = createWorld({ width: 400, height: 600, rand: () => 0.5 });
  w.pipes[0].x = 0;
  const ev1 = stepWorld(w, { x: WORLD.pipeW + 1, y: 300 }, 0.001);
  assert.equal(ev1.filter((e) => e.type === "scored").length, 1);
  assert.equal(w.score, 1);
  const ev2 = stepWorld(w, { x: WORLD.pipeW + 1, y: 300 }, 0.001);
  assert.equal(ev2.filter((e) => e.type === "scored").length, 0, "дубля нет");
  assert.equal(w.score, 1);
});

test("osc: gapY колеблется вокруг gapBase и клампится границами", () => {
  const w = createWorld({ width: 400, height: 600, rand: () => 0.5 });
  const [lo] = gapRange(w);
  w.pipes = [
    { x: 500, gapBase: 300, gapY: 300, phase: 0, kind: "osc", passed: false, gapH: w.gapH0 },
    { x: 800, gapBase: 140, gapY: 140, phase: Math.PI, kind: "osc", passed: false, gapH: w.gapH0 },
  ];
  // t = π/(2*oscFreq) → sin(t*oscFreq + phase): для pipe1 = +1 (пик), для pipe2 = -1 (спад)
  stepWorld(w, { x: -1000, y: 300 }, Math.PI / (2 * WORLD.oscFreq));
  assert.ok(Math.abs(w.pipes[0].gapY - (300 + WORLD.oscAmp)) < 1e-9, "пик: gapBase + oscAmp");
  assert.equal(w.pipes[1].gapY, lo, "спад ниже lo → кламп по нижней границе");
});

test("narrow: gapH = max(baseGap * narrowFactor, narrowFloor)", () => {
  const w = createWorld({ width: 400, height: 600, rand: () => 0.5 });
  w.pipes[0].kind = "narrow";
  stepWorld(w, { x: -1000, y: 300 }, 0.01);
  const base = Math.max(WORLD.gapH, WORLD.gapMin); // score 0 → 175
  assert.equal(w.pipes[0].gapH, Math.max(base * WORLD.narrowFactor, WORLD.narrowFloor));
});

test("сложность при score 30: kind-микс osc/narrow/static, зазор в пределах", () => {
  // Расход rand на колонну при score>=25: gapY, phase, r1(kind), r2(narrow),
  // chance(пикап), [type если спавн]. При score<10 kind rand не тратит.
  const rand = seq([
    // createWorld (score 0): gapY+phase+chance ×3 (chance 0.5 ≥ 0.35 → без пикапов)
    0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5,
    // pipe1: gapY, phase, r1<0.35 → osc; chance 0.1 < 0.35 → спавн; type 0.5 → slowmo
    0.5, 0.5, 0.1, 0.1, 0.5,
    // pipe2: gapY, phase, r1≥0.35, r2<0.25 → narrow; chance 0.9 → без пикапа
    0.5, 0.5, 0.5, 0.1, 0.9,
    // pipe3: gapY, phase, r1, r2 ≥ → static; chance 0.1 → спавн; type 0.9 → phase
    0.5, 0.5, 0.5, 0.5, 0.1, 0.9,
  ]);
  const w = createWorld({ width: 400, height: 600, rand });
  w.score = 30;
  for (const p of w.pipes) p.x = -200;
  stepWorld(w, { x: -1000, y: 300 }, 0.001);
  assert.deepEqual(w.pipes.map((p) => p.kind), ["osc", "narrow", "static"]);
  assert.deepEqual(w.pickups.map((p) => p.type), ["slowmo", "phase"]);
  const speed = Math.min(WORLD.speed + 30 * WORLD.speedPerScore, WORLD.speedMax);
  assert.equal(speed, 213);
  const baseGap = Math.max(WORLD.gapH - 30 * WORLD.gapPerScore, WORLD.gapMin); // 142
  assert.equal(w.pipes[0].gapH, baseGap);
  assert.equal(w.pipes[1].gapH, Math.max(baseGap * WORLD.narrowFactor, WORLD.narrowFloor));
});

// --- Пикапы (Task 4) ---

test("спавн пикапов: rand 0.1 → по пикапу на колонну (shield), rand 0.9 → ноль", () => {
  const w1 = createWorld({ width: 400, height: 600, rand: () => 0.1 });
  assert.equal(w1.pickups.length, 3);
  for (const pu of w1.pickups) assert.equal(pu.type, "shield"); // floor(0.1*5) = 0
  const w2 = createWorld({ width: 400, height: 600, rand: () => 0.9 });
  assert.equal(w2.pickups.length, 0, "chance 0.9 ≥ PICKUP_CHANCE");
});

test("сбор: пикап в точке мозга → одно событие picked, пикап удалён", () => {
  const w = createWorld({ width: 400, height: 600, rand: () => 0.5 });
  w.pickups = [{ x: 100, y: 300, type: "shield", taken: false }];
  const ev = stepWorld(w, { x: 100, y: 300 }, 0.01);
  const picked = ev.filter((e) => e.type === "picked");
  assert.equal(picked.length, 1);
  assert.equal(picked[0].pickupType, "shield");
  assert.equal(w.pickups.length, 0, "собранный удалён из массива");
});

test("магнит: тянет пикап к мозгу со скоростью MAGNET_SPEED", () => {
  const w = createWorld({ width: 400, height: 600, rand: () => 0.5 });
  w.pickups = [{ x: 400, y: 300, type: "double", taken: false }];
  // скролл: 400 → 383.5; магнит (dist 83.5 < MAGNET_R): ещё 22 к мозгу → 361.5
  stepWorld(w, { x: 300, y: 300 }, 0.1, { magnet: true });
  assert.ok(Math.abs(w.pickups[0].x - 361.5) < 1e-6);
  assert.equal(w.pickups[0].y, 300, "по вертикали тяги нет (коллинеарно)");
});

test("без магнита пикап только скроллится; вне экрана и taken удаляются", () => {
  const w = createWorld({ width: 400, height: 600, rand: () => 0.5 });
  w.pickups = [
    { x: 400, y: 300, type: "double", taken: false },
    { x: -40, y: 300, type: "magnet", taken: false }, // x + 2*PICKUP_R < 0 → удалить
    { x: 200, y: 300, type: "phase", taken: true }, // taken → удалить
  ];
  stepWorld(w, { x: 300, y: 300 }, 0.1);
  assert.equal(w.pickups.length, 1);
  assert.ok(Math.abs(w.pickups[0].x - 383.5) < 1e-6, "только скролл-сдвиг");
  assert.equal(w.pickups[0].type, "double");
});

test("PICKUP_TYPES покрывает все пять усилений", () => {
  assert.deepEqual([...PICKUP_TYPES].sort(), ["double", "magnet", "phase", "shield", "slowmo"].sort());
});
