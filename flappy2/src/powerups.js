// Чистое состояние усилений «Импульс 2»: зарядные (щит, фаза) и таймерные
// (магнит, слоу-мо, двойник). Без DOM: всё время приходит аргументом `now`
// (РЕАЛЬНОЕ время в мс — таймеры не замедляются slow-mo'ом игры).

export const POWERUPS = {
  shield: { maxCharges: 2 },
  phase: { maxCharges: 1 },
  magnet: { durationMs: 6000 },
  slowmo: { durationMs: 4000, timeScale: 0.55 },
  double: { durationMs: 8000 },
};

export function createPowers() {
  return {
    charges: { shield: 0, phase: 0 },
    until: { magnet: 0, slowmo: 0, double: 0 },
  };
}

// Применить пикап: зарядные клампятся по maxCharges, таймерные продлевают
// окно (max текущего и нового), неизвестный type — no-op.
export function applyPowerup(powers, type, now) {
  const spec = POWERUPS[type];
  if (!spec) return;
  if (spec.maxCharges != null) {
    powers.charges[type] = Math.min(powers.charges[type] + 1, spec.maxCharges);
  } else if (spec.durationMs != null) {
    powers.until[type] = Math.max(powers.until[type], now + spec.durationMs);
  }
}

// Активные эффекты на момент `now`. Граница окна включительна
// (активен, пока now <= until). timeScale — для slow-mo оболочки.
export function activePowers(powers, now) {
  const on = (type) => powers.until[type] > 0 && now <= powers.until[type];
  const slowmo = on("slowmo");
  return {
    magnet: on("magnet"),
    slowmo,
    double: on("double"),
    shieldCharges: powers.charges.shield,
    phaseCharges: powers.charges.phase,
    timeScale: slowmo ? POWERUPS.slowmo.timeScale : 1,
  };
}
