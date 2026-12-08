import test from "node:test";
import assert from "node:assert/strict";
import { createGate, perfStep } from "../src/perf.js";

test("perf: стартовый тир — 2 (спрайты + bloom)", () => {
  assert.equal(createGate().tier, 2);
});

test("perf: просадка <50 держится 5с — тир 2→1", () => {
  const st = createGate();
  for (let i = 0; i < 49; i++) perfStep(st, 40, 0.1);
  assert.equal(st.tier, 2, "до 5с тир не меняется");
  perfStep(st, 40, 0.1);
  assert.equal(st.tier, 1);
});

test("perf: восстановление >58 держится 30с — тир 1→2", () => {
  const st = createGate();
  perfStep(st, 40, 5);
  assert.equal(st.tier, 1);
  for (let i = 0; i < 299; i++) perfStep(st, 60, 0.1);
  assert.equal(st.tier, 1, "до 30с не включается");
  perfStep(st, 60, 0.1);
  assert.equal(st.tier, 2);
});

test("perf: повторная просадка гасит и спрайты — 1→0", () => {
  const st = createGate();
  perfStep(st, 40, 5); // 2→1
  perfStep(st, 60, 30); // 1→2
  perfStep(st, 40, 5); // 2→1
  perfStep(st, 40, 5); // 1→0
  assert.equal(st.tier, 0);
});

test("perf: из 0 восстановление через 1 и 2 (по 30с)", () => {
  const st = createGate();
  for (let i = 0; i < 100; i++) perfStep(st, 40, 0.1); // две просадки: 2→1→0
  assert.equal(st.tier, 0);
  perfStep(st, 60, 30);
  assert.equal(st.tier, 1);
  perfStep(st, 60, 30);
  assert.equal(st.tier, 2);
});

test("perf: средний fps сбрасывает таймеры", () => {
  const st = createGate();
  perfStep(st, 45, 4); // below=4
  perfStep(st, 55, 1); // средний диапазон — сброс
  perfStep(st, 45, 4.5); // below=4.5 < 5
  assert.equal(st.tier, 2);
});

test("perf: тир не уходит выше 2 и ниже 0", () => {
  const st = createGate();
  perfStep(st, 60, 100);
  assert.equal(st.tier, 2);
  perfStep(st, 40, 100);
  assert.equal(st.tier, 0);
  perfStep(st, 40, 100);
  assert.equal(st.tier, 0);
});
