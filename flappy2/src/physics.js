// Чистая физика полёта мозга «Импульс 2»: гравитация, тап, мягкий потолок,
// замедление времени (slow-mo). Без DOM — только числа.
// Единицы: CSS-пиксели и секунды.

export const PHYS = {
  gravity: 1500, // px/s²
  flapV: -430, // px/s (вверх)
  maxFall: 650, // px/s (терминальная скорость падения)
};

export function createFlight() {
  return { y: 0, vy: 0 };
}

export function flapFlight(f) {
  f.vy = PHYS.flapV;
}

// Один шаг интеграции. minY — мягкий потолок (обычно радиус мозга):
// при перелёте вверх позиция гасится, скорость обнуляется.
// timeScale домножает dt (slow-mo: 0.55 — половина времени; 0 — заморозка).
export function stepFlight(f, dt, minY, timeScale = 1) {
  dt = dt * timeScale;
  f.vy = Math.min(f.vy + PHYS.gravity * dt, PHYS.maxFall);
  f.y += f.vy * dt;
  if (f.y < minY) {
    f.y = minY;
    f.vy = 0;
  }
}
