// Боевые хелперы: тартинг, урон, перки. Чистые функции над массивом мобов
// `{id, type, x, y, hp, maxHp, speed, coreDmg, gold}`; оркестрация — в game.js.

export const CHAIN = { radius: 0.25, count: 2, factor: 0.6 }; // цепная молния
export const SPLASH = { radius: 0.2, factor: 0.4 }; // синаптический всплеск
export const SHIELD_FACTOR = 0.8; // ментальный щит
export const CRIT = { chance: 0.15, mult: 3 }; // критическое озарение
export const GOLD_FACTOR = 1.3; // трудотерапия
export const SLOW = { radius: 0.35, factor: 0.75 }; // туман в голове
export const DRONE = { orbit: 0.25, tick: 0.5, radius: 0.1, factor: 0.5, angularSpeed: 1.5 }; // орбитальная мысль
export const HEALER = { radius: 0.25, rate: 2 }; // фоновый шум лечит соседей

export function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

// Мобы в радиусе от точки (центр арены — (0,0)).
export function targetsInRadius(mobs, cx, cy, radius) {
  return mobs.filter((m) => dist(m.x, m.y, cx, cy) <= radius);
}

// Ближайший к центру среди мобов в радиусе; нет — null.
export function nearestToCenter(mobs, cx, cy, radius) {
  let best = null;
  let bestD = Infinity;
  for (const m of mobs) {
    const d = dist(m.x, m.y, cx, cy);
    if (d <= radius && d < bestD) {
      best = m;
      bestD = d;
    }
  }
  return best;
}

// Бросок урона башни: крит с шансом critChance × CRIT.mult.
export function rollHit(baseDamage, rng, opts = {}) {
  const critChance = opts.critChance ?? 0;
  const crit = rng.next() < critChance;
  return { damage: crit ? baseDamage * CRIT.mult : baseDamage, crit };
}

// До `count` ближайших к hitMob целей в radius, цель исключена.
export function chainTargets(mobs, hitMob, radius, count, rng) {
  return mobs
    .filter((m) => m !== hitMob && dist(m.x, m.y, hitMob.x, hitMob.y) <= radius)
    .sort((a, b) => dist(a.x, a.y, hitMob.x, hitMob.y) - dist(b.x, b.y, hitMob.x, hitMob.y))
    .slice(0, count);
}

// Мобы в radius от hitMob, цель исключена.
export function splashTargets(mobs, hitMob, radius) {
  return mobs.filter((m) => m !== hitMob && dist(m.x, m.y, hitMob.x, hitMob.y) <= radius);
}

// Урон ядру при прорыве: щит умножает на SHIELD_FACTOR.
export function coreHitDamage(baseDmg, opts = {}) {
  return opts.shield ? baseDmg * SHIELD_FACTOR : baseDmg;
}

// Золото за килл: трудотерапия ×GOLD_FACTOR.
export function killGold(baseGold, opts = {}) {
  return opts.gold ? baseGold * GOLD_FACTOR : baseGold;
}

// Дофаминовый голод: +1 клетка за килл (кап применяет game.js).
export function lifestealHeal(perks) {
  return perks.includes("lifesteal") ? 1 : 0;
}

export function droneDamage(baseDamage) {
  return baseDamage * DRONE.factor;
}

// Позиция дрона на орбите вокруг (0,0) в момент t.
export function dronePosition(t, orbit, angularSpeed) {
  const angle = angularSpeed * t;
  return { x: Math.cos(angle) * orbit, y: Math.sin(angle) * orbit };
}

// Туман в голове: замедление мобов в аура-радиусе.
export function slowFactor(mobDist, auraRadius, hasSlow) {
  return hasSlow && mobDist <= auraRadius ? SLOW.factor : 1;
}

// Хилер (noise) лечит ДРУГИХ мобов в HEALER.radius на rate×dt, кап maxHp.
// Возвращает суммарное фактическое лечение.
export function healTick(mobs, healerMob, dt, rate) {
  let healed = 0;
  for (const m of mobs) {
    if (m === healerMob) continue;
    if (dist(m.x, m.y, healerMob.x, healerMob.y) > HEALER.radius) continue;
    const before = m.hp;
    m.hp = Math.min(m.maxHp, m.hp + rate * dt);
    healed += m.hp - before;
  }
  return healed;
}

// Хит-стоп (джус): длительность заморозки тика после удара, мс. Событие тика
// типа не несёт (контракт не расширяем) — босс определяется ближайшим мобом
// к точке удара в радиусе 0.15; летальный удар (цель уже удалена) — дефолт.
export const HITSTOP_MOB_MS = 35;
export const HITSTOP_BOSS_MS = 60;
const HITSTOP_RADIUS_SQ = 0.15 * 0.15;

export function hitstopFor(mobs, x, y) {
  let nearest = null;
  let bestD = HITSTOP_RADIUS_SQ;
  for (const m of mobs) {
    const dx = m.x - x;
    const dy = m.y - y;
    const d = dx * dx + dy * dy;
    if (d <= bestD) {
      bestD = d;
      nearest = m;
    }
  }
  return nearest && nearest.type === "boss" ? HITSTOP_BOSS_MS : HITSTOP_MOB_MS;
}