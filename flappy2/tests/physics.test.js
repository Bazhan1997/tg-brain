import test from "node:test";
import assert from "node:assert/strict";
import { PHYS, createFlight, flapFlight, stepFlight } from "../src/physics.js";

test("гравитация разгоняет до maxFall", () => {
  const f = createFlight();
  for (let i = 0; i < 100; i++) stepFlight(f, 0.05, -1000);
  assert.equal(f.vy, PHYS.maxFall);
});

test("timeScale=0.5 замедляет интеграцию вдвое", () => {
  const a = createFlight();
  const b = createFlight();
  a.y = 100;
  b.y = 100;
  stepFlight(a, 0.1, -1000, 1);
  stepFlight(b, 0.1, -1000, 0.5);
  assert.ok(b.y < a.y, "с timeScale 0.5 мозг ниже, чем с 1");
});

test("потолок: y < minY → y = minY, vy = 0", () => {
  const f = createFlight();
  f.y = 10;
  f.vy = -600;
  stepFlight(f, 0.05, 16); // за шаг y уходит выше потолка
  assert.equal(f.y, 16);
  assert.equal(f.vy, 0);
});

test("flapFlight ставит flapV", () => {
  const f = createFlight();
  f.vy = 100;
  flapFlight(f);
  assert.equal(f.vy, PHYS.flapV);
});
