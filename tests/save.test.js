import test from "node:test";
import assert from "node:assert/strict";
import { SAVE_KEY, BEST_KEY, SAVE_VERSION, encodeSave, decodeSave, encodeBest, decodeBest } from "../src/save.js";

const snapshot = {
  seed: 12345,
  wave: 7,
  dopamine: 142,
  cells: 72,
  stats: { clarity: 3, focus: 2, radius: 1 },
  perks: ["chain", "splash"],
};

test("save: roundtrip полного snapshot", () => {
  const decoded = decodeSave(encodeSave(snapshot));
  assert.ok(decoded, "декоднул в null");
  assert.equal(decoded.version, SAVE_VERSION);
  const { version, ...rest } = decoded;
  assert.deepEqual(rest, snapshot);
});

test("save: битый JSON → null", () => {
  assert.equal(decodeSave("не json {{{"), null);
  assert.equal(decodeSave(""), null);
  assert.equal(decodeSave(null), null);
  assert.equal(decodeSave(undefined), null);
});

test("save: чужая версия → null", () => {
  const raw = JSON.stringify({ ...snapshot, version: 2 });
  assert.equal(decodeSave(raw), null);
  const noVersion = JSON.stringify({ ...snapshot });
  assert.equal(decodeSave(noVersion), null);
});

test("save: недостающие/неверные поля → null", () => {
  const cases = [
    { ...snapshot, wave: undefined }, // нет wave
    { ...snapshot, wave: 0 }, // wave < 1
    { ...snapshot, wave: 1.5 }, // не целое
    { ...snapshot, stats: "нет" }, // stats не объект
    { ...snapshot, stats: { clarity: 1, focus: 2 } }, // не 3 стата
    { ...snapshot, stats: { clarity: 0, focus: 1, radius: 1 } }, // уровень < 1
    { ...snapshot, perks: "chain" }, // perks не массив
    { ...snapshot, perks: [1, 2] }, // не строки
    { ...snapshot, seed: "abc" }, // seed не число
    { ...snapshot, dopamine: -1 }, // дофамин < 0
    { ...snapshot, cells: undefined }, // нет cells
  ];
  for (const c of cases) {
    assert.equal(decodeSave(JSON.stringify(c)), null, JSON.stringify(c));
  }
});

test("save: рекорд roundtrip; мусор → null", () => {
  assert.equal(decodeBest(encodeBest(14)), 14);
  assert.equal(decodeBest("abc"), null);
  assert.equal(decodeBest("-3"), null);
  assert.equal(decodeBest("0"), null);
  assert.equal(decodeBest(null), null);
  assert.equal(decodeBest(""), null);
});

test("save: константы ключей", () => {
  assert.equal(SAVE_KEY, "bequite-brain-save");
  assert.equal(BEST_KEY, "bequite-brain-best");
  assert.equal(SAVE_VERSION, 1);
});