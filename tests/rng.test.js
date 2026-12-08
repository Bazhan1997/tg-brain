import test from "node:test";
import assert from "node:assert/strict";
import { createRng } from "../src/rng.js";

test("rng: детерминизм — один сид даёт одинаковую последовательность", () => {
  const a = createRng(42);
  const b = createRng(42);
  const seqA = Array.from({ length: 10 }, () => a.next());
  const seqB = Array.from({ length: 10 }, () => b.next());
  assert.deepEqual(seqA, seqB);
});

test("rng: разные сиды — разные последовательности", () => {
  const a = createRng(1);
  const b = createRng(2);
  const seqA = Array.from({ length: 10 }, () => a.next());
  const seqB = Array.from({ length: 10 }, () => b.next());
  assert.notDeepEqual(seqA, seqB);
});

test("rng: next() в [0,1), int(min,max) в границах", () => {
  const r = createRng(7);
  for (let i = 0; i < 1000; i++) {
    const v = r.next();
    assert.ok(v >= 0 && v < 1, `next() вне [0,1): ${v}`);
  }
  for (let i = 0; i < 500; i++) {
    const v = r.int(3, 7);
    assert.ok(Number.isInteger(v) && v >= 3 && v <= 7, `int(3,7) вне [3,7]: ${v}`);
  }
});

test("rng: chance(0)=false, chance(1)=true; pick пустого списка undefined, одиночного — элемент", () => {
  const r = createRng(9);
  assert.equal(r.chance(0), false);
  assert.equal(r.chance(1), true);
  assert.equal(r.pick([]), undefined);
  assert.equal(r.pick([5]), 5);
});