// State-машина рана: тик(dt), спавн, бой, границы волн, game over.
// Детерминизм: вся псевдослучайность волны выводится из (seed, wave) через
// waveSeed — резюм с границы волны воспроизводит план 1-в-1.

import { createRng } from "./rng.js";
import {
  MOB_BASE,
  SPAWN_RADIUS,
  CORE_RADIUS,
  BOSS_SPAWNS_DOOM,
  scaleHp,
  scaleSpeed,
  SPEED_SCALE,
  wavePlan,
} from "./waves.js";
import {
  CHAIN,
  SPLASH,
  CRIT,
  SLOW,
  DRONE,
  HEALER,
  dist,
  nearestToCenter,
  rollHit,
  chainTargets,
  splashTargets,
  coreHitDamage,
  killGold,
  lifestealHeal,
  droneDamage,
  dronePosition,
  slowFactor,
  healTick,
} from "./combat.js";
import {
  statValue,
  buyStat as econBuyStat,
  waveBonus,
  draftOffers,
  applyPerk,
  SKIP_GOLD,
  EXHAUSTED_GOLD,
  PERK_POOL,
} from "./economy.js";

export const CELLS_START = 100;
export const CELLS_MAX = 100;

// 32-битный микс (seed, wave) → сид ГСЧ конкретной волны.
export function waveSeed(seed, wave) {
  return ((seed >>> 0) ^ Math.imul(wave + 1, 0x9e3779b1)) >>> 0;
}

// Подготовка к старту новой волны + снимок стартового состояния (для сейва).
function freshWaveState(game) {
  game.rng = createRng(waveSeed(game.seed, game.wave));
  game.spawns = wavePlan(game.wave, game.rng).spawns;
  game.spawnCursor = 0;
  game.time = 0;
  game.fireCooldown = 0;
  game.droneTimer = 0;
  game.mobs = [];
  game.draftOffers = [];
  game.phase = "wave";
  game.startState = {
    dopamine: game.dopamine,
    cells: game.cells,
    stats: { ...game.stats },
    perks: [...game.perks],
  };
}

export function createGame(opts = {}) {
  const seed = opts.seed ?? (Date.now() % 2147483647);
  const game = {
    seed,
    wave: 1,
    phase: "wave",
    dopamine: 0,
    cells: CELLS_START,
    stats: { clarity: 1, focus: 1, radius: 1 },
    perks: [],
    startState: null,
    rng: null,
    spawns: [],
    spawnCursor: 0,
    time: 0,
    fireCooldown: 0,
    droneTimer: 0,
    nextMobId: 1,
    mobs: [],
    draftOffers: [],
  };
  if (opts.save) {
    game.seed = opts.save.seed; // резюм: сид рана — из сейва, не Date.now()
    game.wave = opts.save.wave;
    game.dopamine = opts.save.dopamine;
    game.cells = opts.save.cells;
    game.stats = { ...opts.save.stats };
    game.perks = [...opts.save.perks];
  }
  freshWaveState(game);
  return game;
}

function spawnMob(game, type, x, y, hp, speed) {
  const base = MOB_BASE[type];
  game.mobs.push({
    id: game.nextMobId++,
    type,
    x,
    y,
    hp,
    maxHp: hp,
    speed,
    coreDmg: base.coreDmg,
    gold: base.gold,
  });
}

export function tick(game, dt) {
  if (game.phase !== "wave") return [];
  const events = [];
  game.time += dt;

  // 1. Спавн по расписанию.
  while (game.spawnCursor < game.spawns.length && game.spawns[game.spawnCursor].at <= game.time) {
    const s = game.spawns[game.spawnCursor++];
    spawnMob(
      game,
      s.type,
      Math.cos(s.angle) * SPAWN_RADIUS,
      Math.sin(s.angle) * SPAWN_RADIUS,
      s.hp,
      s.speed
    );
  }

  const hasSlow = game.perks.includes("slow");
  const hasShield = game.perks.includes("shield");

  // 2. Движение к центру; прорыв — урон ядру, моб исчезает без золота.
  for (let i = game.mobs.length - 1; i >= 0; i--) {
    const m = game.mobs[i];
    const d = Math.hypot(m.x, m.y);
    const step = m.speed * slowFactor(d, SLOW.radius, hasSlow) * dt;
    if (d <= CORE_RADIUS + step) {
      const dmg = coreHitDamage(m.coreDmg, { shield: hasShield });
      game.cells -= dmg;
      events.push({ type: "coreHit", dmg, x: m.x, y: m.y });
      game.mobs.splice(i, 1);
    } else {
      m.x -= (m.x / d) * step;
      m.y -= (m.y / d) * step;
    }
  }

  // 3. Хилеры (noise) лечат соседей.
  for (const m of game.mobs) {
    if (m.type === "noise") healTick(game.mobs, m, dt, HEALER.rate);
  }

  // 4. Башня: выстрел по ближайшей к центру цели в радиусе.
  game.fireCooldown -= dt;
  if (game.fireCooldown <= 0) {
    const radius = statValue("radius", game.stats.radius);
    const target = nearestToCenter(game.mobs, 0, 0, radius);
    if (target) {
      const damage = statValue("clarity", game.stats.clarity);
      const hasCrit = game.perks.includes("crit");
      const hit = rollHit(damage, game.rng, { critChance: hasCrit ? CRIT.chance : 0 });
      target.hp -= hit.damage;
      events.push({ type: "hit", crit: hit.crit, x: target.x, y: target.y });
      if (game.perks.includes("chain")) {
        for (const t of chainTargets(game.mobs, target, CHAIN.radius, CHAIN.count, game.rng)) {
          t.hp -= hit.damage * CHAIN.factor;
        }
      }
      if (game.perks.includes("splash")) {
        for (const t of splashTargets(game.mobs, target, SPLASH.radius)) {
          t.hp -= hit.damage * SPLASH.factor;
        }
      }
      game.fireCooldown = 1 / statValue("focus", game.stats.focus);
    }
    // цели нет — cooldown остаётся ≤ 0: выстрел сразу, как только цель появится
  }

  // 5. Орбитальный дрон: тик DRONE.tick, контактный урон.
  if (game.perks.includes("drone")) {
    game.droneTimer += dt;
    if (game.droneTimer >= DRONE.tick) {
      game.droneTimer -= DRONE.tick;
      const pos = dronePosition(game.time, DRONE.orbit, DRONE.angularSpeed);
      const damage = statValue("clarity", game.stats.clarity);
      for (const m of game.mobs) {
        if (dist(m.x, m.y, pos.x, pos.y) <= DRONE.radius) m.hp -= droneDamage(damage);
      }
    }
  }

  // 6. Смерти: золото, вампиризм, босс-реген багов.
  for (let i = game.mobs.length - 1; i >= 0; i--) {
    const m = game.mobs[i];
    if (m.hp > 0) continue;
    game.mobs.splice(i, 1);
    game.dopamine += killGold(m.gold, { gold: game.perks.includes("gold") });
    events.push({ type: "kill", mobType: m.type, x: m.x, y: m.y });
    if (game.perks.includes("lifesteal")) {
      game.cells = Math.min(CELLS_MAX, game.cells + lifestealHeal(game.perks));
    }
    if (m.type === "boss") {
      events.push({ type: "bossKill", x: m.x, y: m.y });
      // «срыв»: босс рождает BOSS_SPAWNS_DOOM doom в своей позиции,
      // скейл — текущей волны.
      const hpS = scaleHp(game.wave);
      const spS = scaleSpeed(game.wave) * SPEED_SCALE;
      for (let k = 0; k < BOSS_SPAWNS_DOOM; k++) {
        const angle = game.rng.next() * Math.PI * 2;
        spawnMob(
          game,
          "doom",
          m.x + Math.cos(angle) * 0.05,
          m.y + Math.sin(angle) * 0.05,
          MOB_BASE.doom.hp * hpS,
          MOB_BASE.doom.speed * spS
        );
      }
    }
  }

  // 7. Game over (приоритет над концом волны).
  if (game.cells <= 0) {
    game.cells = 0;
    game.phase = "over";
    events.push({ type: "gameOver", wave: game.wave });
    return events;
  }

  // 8. Конец волны: бонус, драфт.
  if (game.spawnCursor >= game.spawns.length && game.mobs.length === 0) {
    game.dopamine += waveBonus(game.wave);
    game.phase = "draft";
    game.draftOffers = draftOffers(game.perks, createRng(waveSeed(game.seed, game.wave + 1)));
    events.push({ type: "waveEnd", wave: game.wave });
  }

  return events;
}

export function buyStat(game, stat) {
  return econBuyStat(game, stat);
}

// Выбор драфта: id перка | "skip" (+20) | "gold" (+50, только при пустых offers).
// КОНФЛИКТ ИМЁН: "gold" — и id перка (Трудотерапия), и токен +50.
// Разрешение по контексту: offers пуст → +50; offers содержат "gold" → перк.
export function chooseDraft(game, choice) {
  if (game.phase !== "draft") return false;
  if (choice === "skip") {
    game.dopamine += SKIP_GOLD;
  } else if (choice === "gold") {
    if (game.draftOffers.length === 0) {
      game.dopamine += EXHAUSTED_GOLD;
    } else if (game.draftOffers.includes("gold")) {
      applyPerk(game, "gold");
    } else {
      return false;
    }
  } else if (PERK_POOL.includes(choice)) {
    applyPerk(game, choice);
  } else {
    return false;
  }
  startNextWave(game);
  return true;
}

export function startNextWave(game) {
  game.wave += 1;
  freshWaveState(game);
}

// Снимок НАЧАЛА текущей волны: резюм переигрывает её с нуля.
export function snapshot(game) {
  return {
    seed: game.seed,
    wave: game.wave,
    dopamine: game.startState.dopamine,
    cells: game.startState.cells,
    stats: { ...game.startState.stats },
    perks: [...game.startState.perks],
  };
}