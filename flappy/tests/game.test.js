import test from "node:test";
import assert from "node:assert/strict";
import { createGame, tap, tick, setBounds } from "../src/game.js";
import { PHYS } from "../src/physics.js";

const W = 400;
const H = 600;

function newGame() {
  return createGame({ width: W, height: H, rand: () => 0.5 });
}

test("тап из ready: фаза playing, vy отрицательный", () => {
  const g = newGame();
  assert.equal(g.phase, "ready");
  tap(g, 0);
  assert.equal(g.phase, "playing");
  assert.ok(g.flight.vy < 0);
});

test("тап-спам после смерти: 400 мс игнор, затем сброс в ready", () => {
  const g = newGame();
  tap(g, 0);
  // уроним мозг в пол: большой dt
  g.flight.y = H - 1;
  g.flight.vy = 100;
  const ev = tick(g, 0.016, 1000);
  assert.ok(ev.some((e) => e.type === "died"));
  assert.equal(g.phase, "dead");
  assert.equal(g.deadAt, 1000);
  tap(g, 1100); // 100 мс — рано
  assert.equal(g.phase, "dead");
  tap(g, 1400); // 400 мс — сброс
  assert.equal(g.phase, "ready");
  assert.equal(g.score, 0);
});

test("симуляция: тап-полёт через колонны приносит очки", () => {
  const g = newGame();
  tap(g, 0);
  let scored = 0;
  // держим мозг в центре зазора первой колонны: подкручиваем y вручную между тапами
  for (let i = 0; i < 400; i++) {
    const p = g.world.pipes[0];
    g.flight.y = p.gapY; // «бот-пилот» в центре разрыва
    g.flight.vy = 0;
    const ev = tick(g, 0.016, i * 16);
    scored += ev.filter((e) => e.type === "scored").length;
    if (g.phase !== "playing") break;
  }
  assert.equal(g.phase, "playing", "пилот жив");
  assert.ok(scored >= 1, "хотя бы одно очко за 400 тиков");
  assert.equal(g.score, scored);
});

test("столкновение с колонной: died, фаза dead", () => {
  const g = newGame();
  tap(g, 0);
  const p = g.world.pipes[0];
  p.x = g.bird.x - 10; // колонна на мозге
  p.gapY = 100; // разрыв высоко, мозг внизу — попадание в нижнюю часть
  g.flight.y = H - 100;
  const ev = tick(g, 0.016, 10);
  assert.ok(ev.some((e) => e.type === "died"));
  assert.equal(g.phase, "dead");
});

test("пол: died", () => {
  const g = newGame();
  tap(g, 0);
  g.flight.y = H; // за пол
  const ev = tick(g, 0.016, 10);
  assert.ok(ev.some((e) => e.type === "died"));
});

test("tick в ready/dead: мир не движется, событий нет", () => {
  const g = newGame();
  const x0 = g.world.pipes[0].x;
  const ev = tick(g, 0.1, 0);
  assert.deepEqual(ev, []);
  assert.equal(g.world.pipes[0].x, x0);
});

test("setBounds: границы обновляются без сброса рана", () => {
  const g = newGame();
  tap(g, 0);
  g.score = 5;
  setBounds(g, 800, 900);
  assert.equal(g.width, 800);
  assert.equal(g.height, 900);
  assert.equal(g.score, 5, "ран не сброшен");
  assert.equal(g.bird.x, 800 * 0.3);
});