import test from "node:test";
import assert from "node:assert/strict";
import { freqFromSemi, PENTATONIC, arpSequence } from "../src/audio.js";

test("freqFromSemi: s=9 → A4=440; s=21 ≈ 880 (октава выше)", () => {
  assert.equal(freqFromSemi(9), 440);
  assert.ok(Math.abs(freqFromSemi(21) - 880) < 1e-9);
});

test("arpSequence: массивы чисел; при intensity 1 длина ≥ чем при 0", () => {
  const a = arpSequence(0, 0);
  const b = arpSequence(1, 1);
  for (const arr of [a, b]) {
    assert.ok(Array.isArray(arr) && arr.length > 0);
    for (const n of arr) assert.equal(typeof n, "number");
  }
  assert.ok(
    arpSequence(3, 1).length >= arpSequence(3, 0).length,
    "длина не убывает с intensity"
  );
  // все ноты в пределах пентатоники (mod 12 при добавлении октав)
  for (const n of arpSequence(7, 0.7)) {
    assert.ok(PENTATONIC.includes(((n % 12) + 12) % 12));
  }
});

test("детерминизм: два вызова arpSequence(5, 0.5) равны", () => {
  assert.deepEqual(arpSequence(5, 0.5), arpSequence(5, 0.5));
});