import test from "node:test";
import assert from "node:assert/strict";
import { WORLD, createWorld, stepWorld, gapRange } from "../src/world.js";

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
  stepWorld(w, 100, 0.1); // speed = 165 (score 0) → 16.5 px
  assert.equal(w.pipes[0].x, x0 - 16.5);
  assert.equal(w.scrollX, 16.5);
  assert.equal(w.t, 0.1);
});

test("рецикл: ушедшая колонна переносится вправо, count не меняется", () => {
  const w = createWorld({ width: 400, height: 600, rand: () => 0.5 });
  w.pipes[0].x = -100;
  stepWorld(w, 100, 0.01);
  assert.equal(w.pipes.length, 3);
  const maxX = Math.max(w.pipes[1].x, w.pipes[2].x);
  assert.equal(w.pipes[0].x, maxX + WORLD.spacing);
  assert.equal(w.pipes[0].passed, false);
});

test("очки: ровно одно событие scored на колонну, без дублей", () => {
  const w = createWorld({ width: 400, height: 600, rand: () => 0.5 });
  w.pipes[0].x = 0;
  const ev1 = stepWorld(w, WORLD.pipeW + 1, 0.001);
  assert.equal(ev1.filter((e) => e.type === "scored").length, 1);
  assert.equal(w.score, 1);
  const ev2 = stepWorld(w, WORLD.pipeW + 1, 0.001);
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
  stepWorld(w, -1000, Math.PI / (2 * WORLD.oscFreq));
  assert.ok(Math.abs(w.pipes[0].gapY - (300 + WORLD.oscAmp)) < 1e-9, "пик: gapBase + oscAmp");
  assert.equal(w.pipes[1].gapY, lo, "спад ниже lo → кламп по нижней границе");
});

test("narrow: gapH = max(baseGap * narrowFactor, narrowFloor)", () => {
  const w = createWorld({ width: 400, height: 600, rand: () => 0.5 });
  w.pipes[0].kind = "narrow";
  stepWorld(w, -1000, 0.01);
  const base = Math.max(WORLD.gapH, WORLD.gapMin); // score 0 → 175
  assert.equal(w.pipes[0].gapH, Math.max(base * WORLD.narrowFactor, WORLD.narrowFloor));
});

test("сложность при score 30: kind-микс osc/narrow/static, зазор в пределах", () => {
  // Расход rand на колонну при score>=25: gapY, phase, r1(kind), r2(narrow-ветка).
  // При score<10 kind не расходует rand.
  const rand = seq([
    0.5, 0.5, 0.5, 0.5, 0.5, 0.5, // createWorld (score 0): gapY+phase ×3
    0.5, 0.5, 0.1, // pipe1: gapY, phase, r1 < 0.35 → osc
    0.5, 0.5, 0.5, 0.1, // pipe2: r1 ≥ 0.35, r2 < 0.25 → narrow
    0.5, 0.5, 0.5, 0.5, // pipe3: r1 ≥ 0.35, r2 ≥ 0.25 → static
  ]);
  const w = createWorld({ width: 400, height: 600, rand });
  w.score = 30;
  for (const p of w.pipes) p.x = -200;
  stepWorld(w, -1000, 0.001);
  assert.deepEqual(w.pipes.map((p) => p.kind), ["osc", "narrow", "static"]);
  const speed = Math.min(WORLD.speed + 30 * WORLD.speedPerScore, WORLD.speedMax);
  assert.equal(speed, 213);
  const baseGap = Math.max(WORLD.gapH - 30 * WORLD.gapPerScore, WORLD.gapMin); // 142
  assert.equal(w.pipes[0].gapH, baseGap);
  assert.equal(w.pipes[1].gapH, Math.max(baseGap * WORLD.narrowFactor, WORLD.narrowFloor));
});
