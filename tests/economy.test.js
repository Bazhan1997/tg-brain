import test from "node:test";
import assert from "node:assert/strict";
import { createRng } from "../src/rng.js";
import {
  STATS,
  PERK_POOL,
  SKIP_GOLD,
  EXHAUSTED_GOLD,
  upgradePrice,
  statValue,
  buyStat,
  waveBonus,
  draftOffers,
  applyPerk,
} from "../src/economy.js";

function game(overrides = {}) {
  return {
    dopamine: 100,
    stats: { clarity: 1, focus: 1, radius: 1 },
    perks: [],
    ...overrides,
  };
}

test("economy: цены статов — база ×1.6^(level-1), округление", () => {
  assert.equal(upgradePrice("clarity", 1), 20);
  assert.equal(upgradePrice("clarity", 2), 32);
  assert.equal(upgradePrice("clarity", 3), 51); // round(20 × 1.6²) = round(51.2)
  assert.equal(upgradePrice("focus", 1), 25);
  assert.equal(upgradePrice("radius", 1), 20);
});

test("economy: значения статов по уровню", () => {
  assert.equal(statValue("clarity", 1), 5);
  assert.equal(statValue("clarity", 3), 11);
  assert.ok(Math.abs(statValue("focus", 2) - 1.65) < 1e-9);
  assert.ok(Math.abs(statValue("radius", 2) - 0.4) < 1e-9);
});

test("economy: buyStat успех — списание и уровень+1", () => {
  const g = game({ dopamine: 100 });
  assert.equal(buyStat(g, "clarity"), true);
  assert.equal(g.dopamine, 80);
  assert.equal(g.stats.clarity, 2);
  // следующая покупка уже дороже
  assert.equal(buyStat(g, "clarity"), true);
  assert.equal(g.dopamine, 80 - 32);
  assert.equal(g.stats.clarity, 3);
});

test("economy: buyStat нехватка — false, состояние не изменилось", () => {
  const g = game({ dopamine: 10 });
  const before = structuredClone(g);
  assert.equal(buyStat(g, "clarity"), false);
  assert.deepEqual(g, before);
});

test("economy: waveBonus = 10 + 2×волна", () => {
  assert.equal(waveBonus(1), 12);
  assert.equal(waveBonus(7), 24);
});

test("economy: draftOffers — 3 уникальных не из owned; исчерпание пула", () => {
  for (let seed = 1; seed <= 20; seed++) {
    const rng = createRng(seed);
    const offers = draftOffers([], rng);
    assert.equal(offers.length, 3, `seed ${seed}: не 3 предложения`);
    assert.equal(new Set(offers).size, 3, `seed ${seed}: дубли внутри тройки`);
    for (const id of offers) assert.ok(PERK_POOL.includes(id));
  }
  // owned = 6 → 2 предложения
  const owned6 = PERK_POOL.slice(0, 6);
  assert.equal(draftOffers(owned6, createRng(3)).length, 2);
  // owned = 8 (весь пул) → пусто
  assert.deepEqual(draftOffers(PERK_POOL, createRng(3)), []);
});

test("economy: applyPerk пушит id; константы пропусков", () => {
  const g = game();
  applyPerk(g, "chain");
  applyPerk(g, "splash");
  assert.deepEqual(g.perks, ["chain", "splash"]);
  assert.equal(SKIP_GOLD, 20);
  assert.equal(EXHAUSTED_GOLD, 50);
  assert.equal(STATS.focus.base, 25);
});