// Чистый комбо-множитель «Импульс 2»: цепочка растёт за каждую пройденную
// колонну и за каждый собранный пикап; множитель повышается на тирах.
// Без DOM, без времени — только числа.

export const COMBO = {
  tiers: [5, 10, 15], // цепочки, на которых множитель растёт
  maxMult: 4,
};

export function createCombo() {
  return { chain: 0, mult: 1 };
}

function multFor(chain) {
  return Math.min(COMBO.maxMult, 1 + COMBO.tiers.filter((t) => chain >= t).length);
}

function bump(c) {
  c.chain += 1;
  const prev = c.mult;
  c.mult = multFor(c.chain);
  return { chain: c.chain, mult: c.mult, leveled: c.mult > prev };
}

// Пройдена колонна / собран пикап — цепочка +1.
export function registerPass(c) {
  return bump(c);
}

export function registerPickup(c) {
  return bump(c);
}

// Сброс на новый ран (смерть/рестарт).
export function resetCombo(c) {
  c.chain = 0;
  c.mult = 1;
}
