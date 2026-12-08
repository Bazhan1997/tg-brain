import test from "node:test";
import assert from "node:assert/strict";
import { POWERUPS, createPowers, applyPowerup, activePowers } from "../src/powerups.js";

test("заряд щита клампится по maxCharges", () => {
  const p = createPowers();
  applyPowerup(p, "shield", 0);
  applyPowerup(p, "shield", 100);
  applyPowerup(p, "shield", 200);
  assert.equal(p.charges.shield, 2);
  assert.equal(activePowers(p, 300).shieldCharges, 2);
});

test("магнит активен до now+6000 включительно, после — истёк", () => {
  const p = createPowers();
  applyPowerup(p, "magnet", 1000);
  assert.equal(activePowers(p, 6999).magnet, true);
  assert.equal(activePowers(p, 7000).magnet, true, "граница включительно");
  assert.equal(activePowers(p, 7001).magnet, false);
});

test("slow-mo даёт timeScale 0.55 внутри окна и 1 вне его", () => {
  const p = createPowers();
  assert.equal(activePowers(p, 0).timeScale, 1);
  applyPowerup(p, "slowmo", 100);
  assert.equal(activePowers(p, 100).timeScale, 0.55);
  assert.equal(activePowers(p, 4100).timeScale, 0.55, "граница включительно");
  assert.equal(activePowers(p, 4101).timeScale, 1);
});

test("повторный двойник продлевает окно, а не затухает", () => {
  const p = createPowers();
  applyPowerup(p, "double", 0); // до 8000
  applyPowerup(p, "double", 5000); // max(8000, 5000+8000) = 13000
  assert.equal(activePowers(p, 12999).double, true);
  assert.equal(activePowers(p, 13000).double, true);
  assert.equal(activePowers(p, 13001).double, false);
});

test("неизвестный type — no-op", () => {
  const p = createPowers();
  applyPowerup(p, "rocket", 0);
  const a = activePowers(p, 0);
  assert.equal(a.magnet, false);
  assert.equal(a.slowmo, false);
  assert.equal(a.double, false);
  assert.equal(a.shieldCharges, 0);
  assert.equal(a.phaseCharges, 0);
  assert.equal(a.timeScale, 1);
});
