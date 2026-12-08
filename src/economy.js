// Экономика: цены статов, покупки, бонус волн, драфт перков.
// game имеет вид {dopamine, stats: {clarity, focus, radius}, perks: []}.

export const STATS = {
  clarity: { base: 20, growth: 1.6 },
  focus: { base: 25, growth: 1.6 },
  radius: { base: 20, growth: 1.6 },
};

export const PERK_POOL = ["chain", "splash", "lifesteal", "slow", "shield", "crit", "gold", "drone"];

export const SKIP_GOLD = 20; // пропустить драфт → +20 дофамина
export const EXHAUSTED_GOLD = 50; // пул перков исчерпан → +50 дофамина

// Цена покупки уровня (currentLevel + 1): база × growth^(currentLevel-1).
export function upgradePrice(stat, currentLevel) {
  const { base, growth } = STATS[stat];
  return Math.round(base * growth ** (currentLevel - 1));
}

// Действующее значение стата на уровне level.
export function statValue(stat, level) {
  switch (stat) {
    case "clarity":
      return 5 + 3 * (level - 1); // урон
    case "focus":
      return 1.5 + 0.15 * (level - 1); // выстрелов/сек
    case "radius":
      return 0.35 + 0.05 * (level - 1); // радиус автоогня
    default:
      throw new Error("неизвестный стат: " + stat);
  }
}

// Покупка стата: true при успехе (списание + уровень+1), false при нехватке.
export function buyStat(game, stat) {
  const price = upgradePrice(stat, game.stats[stat]);
  if (game.dopamine < price) return false;
  game.dopamine -= price;
  game.stats[stat] += 1;
  return true;
}

// Бонус дофамина за зачищенную волну.
export function waveBonus(wave) {
  return 10 + 2 * wave;
}

// Драфт: до 3 id из пула, которых нет в ownedPerks, без повторов.
// Пул исчерпан → [].
export function draftOffers(ownedPerks, rng) {
  const available = PERK_POOL.filter((id) => !ownedPerks.includes(id));
  const offers = [];
  while (offers.length < 3 && available.length > 0) {
    const idx = rng.int(0, available.length - 1);
    offers.push(available[idx]);
    available.splice(idx, 1);
  }
  return offers;
}

export function applyPerk(game, perkId) {
  game.perks.push(perkId);
}