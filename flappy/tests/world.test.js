import test from "node:test";
import assert from "node:assert/strict";
import { WORLD, createWorld, stepWorld, gapRange } from "../src/world.js";

test("createWorld: 3 колонны, x монотонно растёт, gapY в диапазоне", () => {
  const w = createWorld({ width: 400, height: 600, rand: () => 0 });
  assert.equal(w.pipes.length, 3);
  assert.ok(w.pipes[0].x < w.pipes[1].x && w.pipes[1].x < w.pipes[2].x);
  const [lo, hi] = gapRange(w);
  assert.equal(w.pipes[0].gapY, lo, "rand=0 → нижняя граница");
  const w1 = createWorld({ width: 400, height: 600, rand: () => 1 });
  assert.equal(w1.pipes[0].gapY, hi, "rand=1 → верхняя граница");
  assert.ok(w1.pipes[0].gapY <= hi && w1.pipes[0].gapY >= lo);
});

test("stepWorld: сдвиг влево на speed*dt", () => {
  const w = createWorld({ width: 400, height: 600, rand: () => 0.5 });
  const x0 = w.pipes[0].x;
  stepWorld(w, 100, 0.1); // speed = 165 (score 0) → 16.5 px
  assert.equal(w.pipes[0].x, x0 - 16.5);
});

test("рецикл: ушедшая за левый край колонна переносится вправо, count не меняется", () => {
  const w = createWorld({ width: 400, height: 600, rand: () => 0.5 });
  w.pipes[0].x = -100; // x + pipeW = -28 < 0
  stepWorld(w, 100, 0.01);
  assert.equal(w.pipes.length, 3);
  const maxX = Math.max(w.pipes[1].x, w.pipes[2].x);
  assert.equal(w.pipes[0].x, maxX + WORLD.spacing, "колонна — справа от остальных");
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

test("сложность: при score=20 скорость ≤ speedMax, gapH ≥ gapMin", () => {
  const w = createWorld({ width: 400, height: 600, rand: () => 0.5 });
  w.score = 20;
  const x0 = w.pipes[0].x;
  stepWorld(w, 100, 0.1);
  const speed = (x0 - w.pipes[0].x) / 0.1; // 165 + 20*1.5 = 195 ≤ 230
  assert.equal(speed, Math.min(WORLD.speed + 20 * WORLD.speedPerScore, WORLD.speedMax));
  assert.ok(speed <= WORLD.speedMax);
  const gap = Math.max(WORLD.gapH - 20 * WORLD.gapPerScore, WORLD.gapMin); // 155
  assert.equal(w.pipes[0].gapH, gap);
  assert.ok(w.pipes[0].gapH >= WORLD.gapMin);
});