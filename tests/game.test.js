import test from "node:test";
import assert from "node:assert/strict";
import { createGame, tick, buyStat, chooseDraft, startNextWave, snapshot, waveSeed, CELLS_START, CELLS_MAX } from "../src/game.js";
import { MOB_BASE, SPAWN_RADIUS, waveCount, scaleHp, scaleSpeed, SPEED_SCALE } from "../src/waves.js";
import { statValue, waveBonus, SKIP_GOLD, EXHAUSTED_GOLD, PERK_POOL } from "../src/economy.js";

// Прогнать игру фиксированными шагами до момента, пока не соберутся нужные условия.
function runTicks(game, dt, count) {
  const events = [];
  for (let i = 0; i < count; i++) events.push(...tick(game, dt));
  return events;
}

test("game: createGame дефолты", () => {
  const g = createGame({ seed: 1 });
  assert.equal(g.wave, 1);
  assert.equal(g.cells, CELLS_START);
  assert.equal(g.dopamine, 0);
  assert.equal(g.phase, "wave");
  assert.ok(g.spawns.length > 0);
  assert.equal(g.spawns.length, waveCount(1)); // волна 1: только doom, без пачек
});

test("game: спавн по расписанию; позиции не дальше SPAWN_RADIUS", () => {
  const g = createGame({ seed: 2 });
  const dt = 0.5; // точный в двоичной сети: время = ровно 5.0 после 10 тиков
  runTicks(g, dt, 10); // t = 5
  const expected = g.spawns.filter((s) => s.at <= 5).length;
  // nextMobId считает всех заспавненных, даже уже мёртвых/прорвавшихся
  assert.equal(g.nextMobId - 1, expected);
  for (const m of g.mobs) {
    assert.ok(Math.hypot(m.x, m.y) <= SPAWN_RADIUS + 1e-9);
  }
});

test("game: прорыв — coreHit, урон ядру без золота; щит ×0.8", () => {
  const g = createGame({ seed: 3 });
  // запустить одного doom-моба вплотную к ядру; второй спавн вдалеке в
  // будущем — чтобы конец волны не сработал после удаления моба
  const far = { at: 1000, type: "doom", angle: 0, hp: 10, maxHp: 10, speed: 0.25 };
  g.spawns = [{ at: 0, type: "doom", angle: 0, hp: 10, maxHp: 10, speed: 1 }, far];
  g.spawnCursor = 0;
  tick(g, 0.05); // спавн на радиусе 1.15
  const mob = g.mobs[0];
  mob.x = 0.1;
  mob.y = 0;
  const before = g.dopamine;
  const events = tick(g, 0.05);
  const coreHit = events.find((e) => e.type === "coreHit");
  assert.ok(coreHit, "нет события coreHit");
  assert.equal(coreHit.dmg, MOB_BASE.doom.coreDmg);
  assert.equal(typeof coreHit.x, "number", "у coreHit нет координат для рендера");
  assert.equal(typeof coreHit.y, "number");
  assert.equal(g.cells, CELLS_START - MOB_BASE.doom.coreDmg);
  assert.equal(g.mobs.length, 0, "моб удалён");
  assert.equal(g.dopamine, before, "золота не начислено");

  // с щитом
  const g2 = createGame({ seed: 3 });
  g2.perks.push("shield");
  g2.spawns = [{ at: 0, type: "doom", angle: 0, hp: 10, maxHp: 10, speed: 1 }, far];
  tick(g2, 0.05);
  g2.mobs[0].x = 0.1;
  const events2 = tick(g2, 0.05);
  assert.equal(events2.find((e) => e.type === "coreHit").dmg, MOB_BASE.doom.coreDmg * 0.8);
});

test("game: башня стреляет по темпу; килл → золото; темп 1/rate", () => {
  const g = createGame({ seed: 4 });
  // два статичных моба в радиусе (0.35): ближайший (0.2) и дальний (0.3);
  // спавн вдалеке в будущем — конец волны не сработает после двух киллов
  g.spawns = [{ at: 1000, type: "doom", angle: 0, hp: 10, maxHp: 10, speed: 0.25 }];
  g.spawnCursor = 0;
  g.mobs = [
    { id: 1, type: "doom", x: 0.2, y: 0, hp: 5, maxHp: 5, speed: 0, coreDmg: 3, gold: 5 },
    { id: 2, type: "doom", x: 0.3, y: 0, hp: 5, maxHp: 5, speed: 0, coreDmg: 3, gold: 5 },
  ];
  // старт: fireCooldown = 0 → первый выстрел мгновенный
  const ev = tick(g, 0.01);
  assert.ok(ev.some((e) => e.type === "hit"), "нет выстрела");
  const hitEv = ev.find((e) => e.type === "hit");
  assert.equal(typeof hitEv.x, "number", "у hit нет координат цели для луча");
  assert.equal(typeof hitEv.y, "number");
  const killEv = ev.find((e) => e.type === "kill");
  assert.ok(killEv && typeof killEv.x === "number", "у kill нет координат");
  assert.equal(g.mobs.length, 1, "ближний умер (урон 5 ≥ hp 5)");
  assert.equal(g.mobs[0].id, 2, "пострадал ближайший, а не дальний");
  assert.equal(g.dopamine, 5, "золото за килл doom");
  const cd = g.fireCooldown;
  assert.ok(cd > 0.6 && cd <= 0.667 + 1e-9, `cooldown ${cd}`);
  // следующий выстрел не раньше чем через 1/rate ≈ 0.67 сек
  const ev2 = tick(g, 0.5);
  assert.ok(!ev2.some((e) => e.type === "hit"), "выстрел раньше темпа");
  const ev3 = tick(g, 0.31);
  assert.ok(ev3.some((e) => e.type === "hit"), "выстрел по темпу не состоялся");
  assert.equal(g.mobs.length, 0);
  assert.equal(g.dopamine, 10);
});

test("game: конец волны — draft, 3 offers, бонус волны", () => {
  const g = createGame({ seed: 5 });
  // все спавны сразу, мобов обнуляем hp по мере спавна
  let guard = 0;
  while (g.phase === "wave" && guard++ < 5000) {
    tick(g, 0.05);
    for (const m of g.mobs) m.hp = 0; // все умирают на следующем тике
  }
  assert.equal(g.phase, "draft");
  assert.equal(g.draftOffers.length, 3);
  assert.equal(new Set(g.draftOffers).size, 3);
  // все 8 doom волны 1 убиты: золото 8×5 + бонус waveBonus(1)
  assert.equal(g.dopamine, 8 * MOB_BASE.doom.gold + waveBonus(1));
  assert.equal(g.cells, CELLS_START, "прорывов не было — все умерли сразу");
});

test("game: chooseDraft — перк и skip", () => {
  const g = createGame({ seed: 6 });
  g.phase = "draft";
  g.draftOffers = ["chain", "splash", "lifesteal"];
  const before = g.dopamine;
  assert.equal(chooseDraft(g, "chain"), true);
  assert.equal(g.wave, 2);
  assert.equal(g.phase, "wave");
  assert.ok(g.perks.includes("chain"));
  assert.ok(g.draftOffers.length === 0);

  // skip: +20 к дофамину начала 2-й волны (startState)
  g.phase = "draft";
  g.draftOffers = ["slow", "shield", "crit"];
  const dBefore = g.dopamine;
  chooseDraft(g, "skip");
  assert.equal(g.dopamine, dBefore + SKIP_GOLD);
  assert.equal(snapshot(g).dopamine, g.dopamine, "startState зафиксирован на новой волне");

  // "gold" при offers, содержащих перк "gold" — это ПЕРК, не +50
  g.phase = "draft";
  g.draftOffers = ["gold"];
  const wBefore = g.wave;
  assert.equal(chooseDraft(g, "gold"), true, "перк gold должен выбираться");
  assert.ok(g.perks.includes("gold"));
  assert.equal(g.wave, wBefore + 1);
  // "gold" при пустых offers → +50
  g.phase = "draft";
  g.draftOffers = [];
  const d2 = g.dopamine;
  assert.equal(chooseDraft(g, "gold"), true);
  assert.equal(g.dopamine, d2 + EXHAUSTED_GOLD);
  // "gold" при offers без перка "gold" → false
  g.phase = "draft";
  g.draftOffers = ["chain", "splash", "crit"];
  assert.equal(chooseDraft(g, "gold"), false);
});

test("game: босс-волна — план содержит boss; его смерть рождает 3 doom", () => {
  const g = createGame({ seed: 8 });
  g.wave = 4;
  startNextWave(g); // → волна 5, босс
  assert.equal(g.wave, 5);
  assert.ok(g.spawns.some((s) => s.type === "boss"));
  // запустить босса и убить
  const bossSpawn = g.spawns.find((s) => s.type === "boss");
  g.spawns = [bossSpawn];
  g.spawnCursor = 0;
  tick(g, 0.6); // босс заспавнен (at=0.5)
  const boss = g.mobs.find((m) => m.type === "boss");
  assert.ok(boss, "босс не заспавнен");
  boss.hp = 0;
  const ev = tick(g, 0.01);
  assert.ok(ev.some((e) => e.type === "bossKill"), "нет bossKill");
  const bk = ev.find((e) => e.type === "bossKill");
  assert.ok(Number.isFinite(bk.x) && Number.isFinite(bk.y), "у bossKill нет координат");
  const dooms = g.mobs.filter((m) => m.type === "doom");
  assert.equal(dooms.length, 3, "босс родил не 3 doom");
  // doom от босса — скейл текущей волны
  const expectedHp = MOB_BASE.doom.hp * scaleHp(5);
  assert.ok(Math.abs(dooms[0].hp - expectedHp) < 1e-9);
});

test("game: game over — phase over, событие, tick пуст", () => {
  const g = createGame({ seed: 9 });
  g.cells = 1;
  g.spawns = [{ at: 0, type: "doom", angle: 0, hp: 10, maxHp: 10, speed: 1 }];
  tick(g, 0.05); // спавн
  g.mobs[0].x = 0.1;
  const ev = tick(g, 0.05); // прорыв: 3 урона > 1 клетка
  const over = ev.find((e) => e.type === "gameOver");
  assert.ok(over, "нет события gameOver");
  assert.equal(over.wave, 1);
  assert.equal(g.phase, "over");
  assert.equal(g.cells, 0, "клетки не отрицательные");
  assert.deepEqual(tick(g, 0.05), [], "tick в over пуст");
});

test("game: детерминизм рана по сиду; резюм воспроизводит план волны", () => {
  function play(seed) {
    const g = createGame({ seed });
    for (let i = 0; i < 200; i++) {
      tick(g, 0.05);
      if (i === 50) buyStat(g, "clarity"); // одинаковое действие в обеих играх
      if (i === 100) buyStat(g, "focus");
    }
    return g;
  }
  const a = play(7);
  const b = play(7);
  assert.equal(JSON.stringify(a.mobs), JSON.stringify(b.mobs));
  assert.equal(a.dopamine, b.dopamine);
  assert.equal(a.cells, b.cells);

  // резюм: snapshot с границы волны → та же волна воспроизводится
  const g = createGame({ seed: 11 });
  const snap = snapshot(g);
  const resumed = createGame({ save: JSON.parse(JSON.stringify(snap)) });
  assert.deepEqual(
    resumed.spawns.map((s) => [s.at, s.angle, s.hp, s.speed]),
    g.spawns.map((s) => [s.at, s.angle, s.hp, s.speed])
  );
  assert.equal(resumed.wave, 1);
  assert.equal(resumed.cells, g.cells);
  assert.equal(resumed.dopamine, g.dopamine);
});

test("game: buyStat через игру — нехватка и рост урона", () => {
  const g = createGame({ seed: 12 });
  assert.equal(buyStat(g, "clarity"), false, "стартовых 0 дофамина не хватает");
  g.dopamine = 1000;
  assert.equal(buyStat(g, "clarity"), true);
  assert.equal(g.stats.clarity, 2);
  assert.equal(statValue("clarity", g.stats.clarity), 8);
  // lifesteal кап: клетки не выше CELLS_MAX
  g.perks.push("lifesteal");
  g.cells = CELLS_MAX;
  g.spawns = [{ at: 0, type: "doom", angle: 0, hp: 1, maxHp: 1, speed: 0 }];
  g.mobs = [{ id: 1, type: "doom", x: 0.1, y: 0, hp: 1, maxHp: 1, speed: 0, coreDmg: 3, gold: 5 }];
  g.spawnCursor = 1;
  tick(g, 0.01); // выстрел убивает doom (урон 8 > 1)
  assert.equal(g.cells, CELLS_MAX, "кап не сработал");
});