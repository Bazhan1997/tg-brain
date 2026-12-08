import test from "node:test";
import assert from "node:assert/strict";
import { COMBO, createCombo, registerPass, registerPickup, resetCombo } from "../src/combo.js";

test("тиры множителя: ×2 на 5-м, ×3 на 10-м, ×4 на 15-м, leveled ровно на границе", () => {
  const c = createCombo();
  assert.deepEqual(c, { chain: 0, mult: 1 });
  for (let i = 1; i <= 4; i++) {
    const r = registerPass(c);
    assert.equal(r.mult, 1, `chain ${i}: ещё ×1`);
    assert.equal(r.leveled, false);
  }
  let r = registerPass(c); // chain 5
  assert.equal(r.mult, 2);
  assert.equal(r.leveled, true);
  for (let i = 6; i <= 9; i++) r = registerPass(c);
  assert.equal(r.mult, 2);
  r = registerPass(c); // chain 10
  assert.equal(r.mult, 3);
  assert.equal(r.leveled, true);
  for (let i = 11; i <= 14; i++) r = registerPass(c);
  r = registerPass(c); // chain 15
  assert.equal(r.mult, COMBO.maxMult);
  assert.equal(r.leveled, true);
  r = registerPass(c); // chain 16+
  assert.equal(r.mult, 4);
  assert.equal(r.leveled, false, "выше последнего тира leveled не срабатывает");
});

test("registerPickup увеличивает chain так же, как pass", () => {
  const a = createCombo();
  const b = createCombo();
  for (let i = 0; i < 5; i++) {
    registerPass(a);
    registerPickup(b);
  }
  assert.equal(a.chain, b.chain);
  assert.equal(a.mult, b.mult);
  assert.equal(b.mult, 2);
});

test("resetCombo обнуляет chain и mult", () => {
  const c = createCombo();
  for (let i = 0; i < 12; i++) registerPass(c);
  assert.equal(c.mult, 3);
  resetCombo(c);
  assert.equal(c.chain, 0);
  assert.equal(c.mult, 1);
  assert.equal(registerPass(c).mult, 1);
});
