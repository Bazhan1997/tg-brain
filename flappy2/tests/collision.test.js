import test from "node:test";
import assert from "node:assert/strict";
import { circleRect, checkHit } from "../src/collision.js";

const PIPE_W = 72;
const HEIGHT = 600;

test("пол: y + r >= height → ground", () => {
  const hit = checkHit({ x: 100, y: 590, r: 16 }, [], PIPE_W, HEIGHT);
  assert.deepEqual(hit, { kind: "ground" });
});

test("верхняя часть колонны → pipe", () => {
  const pipes = [{ x: 100, gapY: 300, gapH: 175 }]; // верх: [0, 212.5]
  const hit = checkHit({ x: 110, y: 100, r: 16 }, pipes, PIPE_W, HEIGHT);
  assert.deepEqual(hit, { kind: "pipe" });
});

test("нижняя часть колонны → pipe", () => {
  const pipes = [{ x: 100, gapY: 300, gapH: 175 }]; // низ: [387.5, 600]
  const hit = checkHit({ x: 110, y: 500, r: 16 }, pipes, PIPE_W, HEIGHT);
  assert.deepEqual(hit, { kind: "pipe" });
});

test("центр разрыва → null", () => {
  const pipes = [{ x: 100, gapY: 300, gapH: 175 }];
  const hit = checkHit({ x: 110, y: 300, r: 16 }, pipes, PIPE_W, HEIGHT);
  assert.equal(hit, null);
});

test("osc: коллизия по ТЕКУЩЕМУ gapY, а не по gapY спавна", () => {
  const pipes = [{ x: 100, gapY: 300, gapH: 175 }];
  const bird = { x: 110, y: 240, r: 16 }; // между верхом (212.5) и низом (387.5)
  assert.equal(checkHit(bird, pipes, PIPE_W, HEIGHT), null, "при gapY 300 безопасно");
  pipes[0].gapY = 320; // osc сдвинул разрыв вниз: верхняя часть легла на мозг
  assert.deepEqual(checkHit(bird, pipes, PIPE_W, HEIGHT), { kind: "pipe" });
});

test("circleRect: касание границы считается пересечением", () => {
  assert.equal(circleRect(50, 50, 10, 60, 50, 20, 20), true, "касание по x");
  assert.equal(circleRect(50, 50, 9.9, 60, 50, 20, 20), false, "чуть мимо");
});
