import test from "node:test";
import assert from "node:assert/strict";
import { PHYS, createFlight, flapFlight, stepFlight } from "../src/physics.js";

test("flapFlight ставит vy на flapV", () => {
  const f = createFlight();
  f.vy = 100;
  flapFlight(f);
  assert.equal(f.vy, PHYS.flapV);
  assert.equal(f.vy, -430);
});

test("stepFlight: гравитация разгоняет вниз, кламп по maxFall", () => {
  const f = createFlight();
  stepFlight(f, 1, 0); // 1500*1 = 1500 > 650 → кламп
  assert.equal(f.vy, PHYS.maxFall);
  assert.equal(f.vy, 650);
});

test("stepFlight: тап в полёте — vy вверх, y уменьшается", () => {
  const f = createFlight();
  f.y = 200;
  flapFlight(f);
  stepFlight(f, 0.1, 0); // vy = -430 + 150 = -280; y = 200 - 28 = 172
  assert.equal(f.vy, -280);
  assert.ok(f.y < 200, "мозг поднялся вверх");
});

test("stepFlight: мягкий потолок — y клампится, vy гасится", () => {
  const f = createFlight();
  f.y = -100;
  f.vy = -200;
  stepFlight(f, 0.1, 0);
  assert.equal(f.y, 0);
  assert.equal(f.vy, 0);
});