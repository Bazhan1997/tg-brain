import test from "node:test";
import assert from "node:assert/strict";
import { circleRect, checkDeath } from "../src/collision.js";

test("circleRect: пересечение, отсутствие и касание", () => {
  // прямоугольник [0,0]-[10,10]
  assert.equal(circleRect(5, 5, 2, 0, 0, 10, 10), true, "центр внутри");
  assert.equal(circleRect(12, 5, 3, 0, 0, 10, 10), true, "круг пересекает правый край");
  assert.equal(circleRect(13, 5, 3, 0, 0, 10, 10), false, "круг левее края на 0");
  assert.equal(circleRect(15, 5, 5, 0, 0, 10, 10), true, "ближайшая точка в углу — касание по расстоянию 0... строго > не пересечение");
});

test("checkDeath: смерть в верхнюю колонну", () => {
  const pipes = [{ x: 100, gapY: 300, gapH: 175 }]; // верх: [100,0]-[172,212.5]
  const bird = { x: 136, y: 200, r: 16 }; // внутри верхнего прямоугольника
  assert.equal(checkDeath(bird, pipes, 72, 600), true);
});

test("checkDeath: смерть в нижнюю колонну", () => {
  const pipes = [{ x: 100, gapY: 300, gapH: 175 }]; // низ: [100,387.5]-[172,600]
  const bird = { x: 136, y: 400, r: 16 };
  assert.equal(checkDeath(bird, pipes, 72, 600), true);
});

test("checkDeath: полёт в зазор — жив", () => {
  const pipes = [{ x: 100, gapY: 300, gapH: 175 }]; // зазор [212.5, 387.5]
  const bird = { x: 136, y: 300, r: 16 };
  assert.equal(checkDeath(bird, pipes, 72, 600), false);
});

test("checkDeath: пол — смерть", () => {
  const bird = { x: 100, y: 590, r: 16 }; // y + r = 606 >= 600
  assert.equal(checkDeath(bird, [], 72, 600), true);
  const bird2 = { x: 100, y: 580, r: 16 }; // y + r = 596 < 600
  assert.equal(checkDeath(bird2, [], 72, 600), false);
});

test("checkDeath: достаточно одной попадающей колонны из нескольких", () => {
  const pipes = [
    { x: 500, gapY: 300, gapH: 175 }, // далеко, мимо
    { x: 100, gapY: 300, gapH: 175 }, // попадает
  ];
  const bird = { x: 136, y: 450, r: 16 };
  assert.equal(checkDeath(bird, pipes, 72, 600), true);
});