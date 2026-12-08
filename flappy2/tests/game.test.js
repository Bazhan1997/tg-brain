import test from "node:test";
import assert from "node:assert/strict";
import { createGame, tap, tick, setBounds } from "../src/game.js";
import { PHYS } from "../src/physics.js";
import { WORLD } from "../src/world.js";
import { applyPowerup } from "../src/powerups.js";

test("цикл фаз: ready → playing → dead; debounce 400 мс на рестарт", () => {
  const g = createGame({ width: 400, height: 600, rand: () => 0.5 });
  assert.equal(g.phase, "ready");
  assert.equal(g.flight.y, 600 * 0.45, "стартовая высота READY_Y");
  tap(g, 1000);
  assert.equal(g.phase, "playing");
  g.flight.y = 590;
  g.flight.vy = 400;
  const ev = tick(g, 0.05, 2000); // пол → смерть
  assert.equal(g.phase, "dead");
  assert.equal(g.deadAt, 2000);
  assert.ok(ev.some((e) => e.type === "died"));
  tap(g, 2300); // 300 мс < 400 — тап-спам игнорируется
  assert.equal(g.phase, "dead");
  tap(g, 2601); // 601 мс — рестарт
  assert.equal(g.phase, "ready");
  assert.equal(g.score, 0);
});

test("очки с комбо: chain 4 → pass даёт ×2, points 2, leveled true", () => {
  const g = createGame({ width: 400, height: 600, rand: () => 0.5 });
  g.phase = "playing";
  g.combo.chain = 4;
  g.world.pipes[0].x = g.bird.x - WORLD.pipeW - 1; // колонна позади мозга → pass
  const ev = tick(g, 0.001, 3000);
  const scored = ev.filter((e) => e.type === "scored");
  assert.equal(scored.length, 1);
  assert.equal(scored[0].mult, 2);
  assert.equal(scored[0].points, 2);
  assert.equal(scored[0].leveled, true);
  assert.equal(g.score, 2);
});

test("двойник удваивает очки за проход", () => {
  const g = createGame({ width: 400, height: 600, rand: () => 0.5 });
  g.phase = "playing";
  applyPowerup(g.powers, "double", 3000); // до 11000
  g.world.pipes[0].x = g.bird.x - WORLD.pipeW - 1;
  const ev = tick(g, 0.001, 3000);
  const scored = ev.find((e) => e.type === "scored");
  assert.equal(scored.mult, 1); // chain 0→1
  assert.equal(scored.points, 2); // ×2 за двойник
});

test("щит спасает от пола: отскок, invuln-окно, затем смерть без заряда", () => {
  const g = createGame({ width: 400, height: 600, rand: () => 0.5 });
  g.phase = "playing";
  applyPowerup(g.powers, "shield", 0);
  g.flight.y = 590;
  g.flight.vy = 400;
  const ev = tick(g, 0.05, 1000);
  assert.ok(ev.some((e) => e.type === "shieldBreak"));
  assert.equal(g.phase, "playing");
  assert.equal(g.flight.vy, PHYS.flapV, "отскок вверх");
  assert.equal(g.powers.charges.shield, 0, "заряд израсходован");
  // внутри invuln-окна (до 1500) пол не убивает
  g.flight.y = 595;
  g.flight.vy = 500;
  const ev2 = tick(g, 0.05, 1200);
  assert.equal(g.phase, "playing");
  assert.ok(!ev2.some((e) => e.type === "died"));
  // после окна — смерть
  g.flight.y = 595;
  g.flight.vy = 500;
  const ev3 = tick(g, 0.05, 1600);
  assert.equal(g.phase, "dead");
});

test("фаза спасает от колонны; без заряда — смерть", () => {
  const g = createGame({ width: 400, height: 600, rand: () => 0.5 });
  g.phase = "playing";
  g.world.pipes[0].x = g.bird.x - 10; // колонна накрывает мозг по x
  g.world.pipes[0].gapY = 100; // разрыв высоко, мозг на 270 — попадание
  applyPowerup(g.powers, "phase", 0);
  const ev = tick(g, 0.001, 2000);
  assert.ok(ev.some((e) => e.type === "phaseUsed"));
  assert.equal(g.phase, "playing");
  assert.equal(g.powers.charges.phase, 0);

  const g2 = createGame({ width: 400, height: 600, rand: () => 0.5 });
  g2.phase = "playing";
  g2.world.pipes[0].x = g2.bird.x - 10;
  g2.world.pipes[0].gapY = 100;
  const ev2 = tick(g2, 0.001, 2000);
  assert.ok(ev2.some((e) => e.type === "died"));
  assert.equal(g2.phase, "dead");
});

test("picked: применяет усилие и качает комбо", () => {
  const g = createGame({ width: 400, height: 600, rand: () => 0.5 });
  g.phase = "playing";
  g.world.pickups = [{ x: g.bird.x, y: g.flight.y, type: "shield", taken: false }];
  const ev = tick(g, 0.001, 1000);
  const picked = ev.find((e) => e.type === "picked");
  assert.ok(picked, "событие picked есть");
  assert.equal(picked.pickupType, "shield");
  assert.equal(g.powers.charges.shield, 1);
  assert.equal(g.combo.chain, 1);
});

test("setBounds в полёте: ран сохраняется, границы обновлены", () => {
  const g = createGame({ width: 400, height: 600, rand: () => 0.5 });
  g.phase = "playing";
  g.flight.y = 300;
  g.flight.vy = -100;
  g.score = 7;
  setBounds(g, 800, 500);
  assert.equal(g.width, 800);
  assert.equal(g.height, 500);
  assert.equal(g.bird.x, 800 * 0.3);
  assert.equal(g.world.width, 800);
  assert.equal(g.world.height, 500);
  assert.equal(g.phase, "playing");
  assert.equal(g.score, 7);
  assert.equal(g.flight.y, 300, "позиция сохранена");
});
