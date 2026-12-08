// Чистые столкновения «Импульс 2»: круг мозга против прямоугольников колонн
// и пола. Без DOM. Коллизия считается по ТЕКУЩИМ gapY/gapH колонны
// (osc-разрывы движутся между кадрами).

// Круг (cx, cy, r) против прямоугольника (rx, ry, rw, rh).
// Касание границы считается пересечением (<=).
export function circleRect(cx, cy, r, rx, ry, rw, rh) {
  const nx = Math.max(rx, Math.min(cx, rx + rw));
  const ny = Math.max(ry, Math.min(cy, ry + rh));
  const dx = cx - nx;
  const dy = cy - ny;
  return dx * dx + dy * dy <= r * r;
}

// Попадание: пересечение с верхней/нижней частью любой колонны либо пол.
// Колонна: { x, gapY, gapH } (gapY — центр разрыва); pipeW — ширина; height — низ экрана.
// Возврат: null | { kind: "ground" } | { kind: "pipe" }.
export function checkHit(bird, pipes, pipeW, height) {
  const { x, y, r } = bird;
  if (y + r >= height) return { kind: "ground" };
  for (const p of pipes) {
    const topH = p.gapY - p.gapH / 2;
    const bottomY = p.gapY + p.gapH / 2;
    if (circleRect(x, y, r, p.x, 0, pipeW, topH)) return { kind: "pipe" };
    if (circleRect(x, y, r, p.x, bottomY, pipeW, height - bottomY)) return { kind: "pipe" };
  }
  return null;
}
