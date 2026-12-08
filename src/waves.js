// Генератор волн: состав, скейл, расписание спавна. Чистые функции —
// вся псевдослучайность приходит из переданного rng (детерминизм по сиду).

// Базовые характеристики мобов. boss.hp = doom (5) × 12.
// Баланс плейтеста: doom умирает с одного выстрела базовой ясности (5),
// иначе темп спавна физически обгонял урон башни (волны 1–3 = смерть).
export const MOB_BASE = {
  doom: { hp: 5, speed: 1.0, coreDmg: 3, gold: 5 },
  thought: { hp: 4, speed: 1.2, coreDmg: 1, gold: 2 },
  sloth: { hp: 30, speed: 0.5, coreDmg: 6, gold: 12 },
  noise: { hp: 8, speed: 0.8, coreDmg: 2, gold: 8 },
  boss: { hp: 60, speed: 0.6, coreDmg: 15, gold: 60 },
};

// Базовая скорость × SPEED_SCALE = единиц арены в секунду (иначе моб
// пересёк бы арену за секунду).
export const SPEED_SCALE = 0.25;

export const BOSS_EVERY = 5; // босс каждую 5-ю волну
export const BOSS_SPAWNS_DOOM = 3; // босс при смерти рождает 3 doom
export const THOUGHT_PACK = 3; // мысли спавнятся пачками по 3 (плейтест: 5 = непроходимая стена для одиночной башни)

// Разблокировки типов мобов по номеру волны.
export const UNLOCK = { thought: 2, sloth: 4, noise: 6 };

export const SPAWN_RADIUS = 1.15; // мобы появляются на этой окружности
export const CORE_RADIUS = 0.08; // зона ядра: дошёл — прорыв

export function isBossWave(n) {
  return n % BOSS_EVERY === 0;
}

// Скейл HP: ×1.12^(n-1), без капа (бесконечные волны).
export function scaleHp(n) {
  return 1.12 ** (n - 1);
}

// Скейл скорости: +2% за волну, кап ×1.5.
export function scaleSpeed(n) {
  return Math.min(1 + 0.02 * (n - 1), 1.5);
}

// Количество слотов спавна волны. Для босс-волны — это число ЭСКОРТА
// (половина обычного, не меньше 3); босс добавляется поверх.
export function waveCount(n) {
  const base = Math.min(6 + 2 * n, 40);
  return isBossWave(n) ? Math.max(3, Math.floor(base / 2)) : base;
}

// Пул типов мобов для волны n.
export function waveTypes(n) {
  const types = ["doom"];
  for (const [type, from] of Object.entries(UNLOCK)) {
    if (n >= from) types.push(type);
  }
  return types;
}

// План волны: [{at, type, angle, hp, speed}], отсортирован по at.
// rng — сеяный ГСЧ (createRng); одинаковые (n, seed) → одинаковый план.
export function wavePlan(n, rng) {
  const boss = isBossWave(n);
  const slots = waveCount(n) + (boss ? 1 : 0);
  const hpS = scaleHp(n);
  const spS = scaleSpeed(n) * SPEED_SCALE;
  const spawns = [];

  for (let i = 0; i < slots; i++) {
    // Босс-волна: первый слот — босс с фиксированным at, остальные — эскорт.
    const type = boss && i === 0 ? "boss" : rng.pick(waveTypes(n));
    const at = boss && i === 0 ? 0.5 : 0.5 + i * 1.3 + rng.next() * 0.4;
    const base = MOB_BASE[type];

    if (type === "thought") {
      // Пачка: THOUGHT_PACK штук с тем же at, углы веером вокруг базового.
      const baseAngle = rng.next() * Math.PI * 2;
      for (let k = 0; k < THOUGHT_PACK; k++) {
        spawns.push({
          at,
          type,
          angle: baseAngle + (k - (THOUGHT_PACK - 1) / 2) * 0.15,
          hp: base.hp * hpS,
          speed: base.speed * spS,
        });
      }
    } else {
      spawns.push({
        at,
        type,
        angle: rng.next() * Math.PI * 2,
        hp: base.hp * hpS,
        speed: base.speed * spS,
      });
    }
  }

  spawns.sort((a, b) => a.at - b.at);
  return { wave: n, isBoss: boss, spawns };
}