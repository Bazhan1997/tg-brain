import test from "node:test";
import assert from "node:assert/strict";
import {
  createMeta,
  ACHIEVEMENTS,
  SKINS,
  recordRun,
  unlockedSkins,
  currentSkinId,
  setSkin,
  dailySeed,
  mulberry32,
  dailyBest,
  submitDaily,
} from "../src/meta.js";

const memStorage = () => {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
  };
};

test("recordRun: newBest при первом проходе; топ сортируется и режется до 10; stats растут", () => {
  const meta = createMeta({ storage: memStorage() });
  const r1 = recordRun(meta, { score: 5, mult: 1, pickups: 0, shieldBreaks: 0 });
  assert.equal(r1.newBest, true);
  assert.equal(meta.best, 5);
  // 12 прогонов: топ = 10 лучших по score desc
  for (let i = 1; i <= 12; i++) recordRun(meta, { score: i, mult: 1, pickups: 0, shieldBreaks: 0 });
  assert.equal(meta.top.length, 10);
  assert.equal(meta.top[0].score, 12);
  for (let i = 1; i < meta.top.length; i++) {
    assert.ok(meta.top[i - 1].score >= meta.top[i].score, "сортировка по score desc");
  }
  assert.ok(meta.top.every((e) => typeof e.score === "number" && typeof e.mult === "number" && typeof e.date === "string"));
  assert.equal(meta.stats.runs, 13);
});

test("достижения: first_flight на первом проходе; score 25 → score_10 + score_25 (порядок списка); без дублей", () => {
  const meta = createMeta({ storage: memStorage() });
  const r1 = recordRun(meta, { score: 3, mult: 1, pickups: 0, shieldBreaks: 0 });
  assert.deepEqual(r1.newAchievements, ["first_flight"]);
  const r2 = recordRun(meta, { score: 25, mult: 2, pickups: 0, shieldBreaks: 0 });
  assert.deepEqual(r2.newAchievements, ["score_10", "score_25"], "оба, в порядке списка ACHIEVEMENTS");
  const r3 = recordRun(meta, { score: 26, mult: 2, pickups: 0, shieldBreaks: 0 });
  assert.deepEqual(r3.newAchievements, [], "повтор не дублирует");
  assert.equal(meta.ach.length, 3);
});

test("скины: до best 25 только classic; после recordRun(30) — aurora; setSkin валидирует", () => {
  const meta = createMeta({ storage: memStorage() });
  assert.deepEqual(unlockedSkins(meta), ["classic"]);
  recordRun(meta, { score: 30, mult: 1, pickups: 0, shieldBreaks: 0 });
  assert.deepEqual(unlockedSkins(meta), ["classic", "aurora"]);
  assert.equal(setSkin(meta, "golden"), false, "залоченный — отказ");
  assert.equal(setSkin(meta, "aurora"), true);
  assert.equal(meta.skin, "aurora");
  // persist: новый meta на том же storage видит выбор
  const meta2 = createMeta({ storage: meta.storage });
  assert.equal(meta2.skin, "aurora");
});

test("currentSkinId валидирует битый/залоченный ключ → classic", () => {
  const meta = createMeta({ storage: memStorage() });
  meta.skin = "bogus-skin";
  assert.equal(currentSkinId(meta), "classic");
  meta.skin = "golden"; // разлочен только по best ≥ 100
  assert.equal(currentSkinId(meta), "classic");
  meta.skin = "classic";
  assert.equal(currentSkinId(meta), "classic");
});

test("dailySeed детерминирован и различает даты; mulberry32 детерминирован", () => {
  const s1 = dailySeed("2026-12-08");
  const s2 = dailySeed("2026-12-08");
  const s3 = dailySeed("2026-12-09");
  assert.equal(s1, s2);
  assert.notEqual(s1, s3);
  assert.ok(Number.isInteger(s1) && s1 >= 0 && s1 <= 0xffffffff, "uint32");
  const a = mulberry32(s1);
  const b = mulberry32(s1);
  for (let i = 0; i < 20; i++) assert.equal(a(), b());
  const c = mulberry32(s3);
  assert.notEqual(mulberry32(s1)(), c(), "разные seed → разные последовательности");
});

test("submitDaily: первый → isRecord true; меньший score → false, best не падает", () => {
  const meta = createMeta({ storage: memStorage() });
  const d = "2026-12-08";
  const r1 = submitDaily(meta, d, 15);
  assert.equal(r1.isRecord, true);
  assert.equal(r1.best, 15);
  const r2 = submitDaily(meta, d, 9);
  assert.equal(r2.isRecord, false);
  assert.equal(r2.best, 15, "лучший за день не падает");
  assert.equal(dailyBest(meta, d), 15);
  assert.equal(dailyBest(meta, "2020-01-01"), 0, "нет записи — 0");
});

test("бросający storage: createMeta/recordRun/unlockedSkins не бросают; значения живут в памяти", () => {
  const hostile = {
    getItem() {
      throw new Error("denied");
    },
    setItem() {
      throw new Error("denied");
    },
  };
  const meta = createMeta({ storage: hostile });
  const r = recordRun(meta, { score: 7, mult: 2, pickups: 1, shieldBreaks: 0 });
  assert.equal(r.newBest, true);
  assert.equal(meta.best, 7);
  assert.ok(Array.isArray(unlockedSkins(meta)));
  assert.equal(meta._mem["flappy2_best_v1"], 7, "значение в памяти");
});

test("пустой/битый JSON в ключах → дефолты без исключения", () => {
  const s = memStorage();
  s.setItem("flappy2_top_v1", "{[broken");
  s.setItem("flappy2_stats_v1", "not json");
  s.setItem("flappy2_ach_v1", "");
  s.setItem("flappy2_daily_v1", "???");
  const meta = createMeta({ storage: s });
  assert.equal(meta.best, 0);
  assert.deepEqual(meta.top, []);
  assert.equal(meta.stats.runs, 0);
  assert.deepEqual(meta.ach, []);
  assert.deepEqual(meta.daily, {});
});