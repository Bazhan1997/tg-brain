// Чистые столкновения «Импульса»: круг мозга против прямоугольников колонн и пола.
// Без DOM.

// Круг (cx, cy, r) против прямоугольника (rx, ry, rw, rh).
// Касание границы считается пересечением (<=).
export function circleRect(cx, cy, r, rx, ry, rw, rh) {
  const nx = Math.max(rx, Math.min(cx, rx + rw));
  const ny = Math.max(ry, Math.min(cy, ry + rh));
  const dx = cx - nx;
  const dy = cy - ny;
  return dx * dx + dy * dy <= r * r;
}

// Смерть: пересечение с верхней/нижней частью любой колонны либо пол.
// Колонна: { x, gapY, gapH } (gapY — центр разрыва); pipeW — ширина; height — низ экрана.
export function checkDeath(bird, pipes, pipeW, height) {
  const { x, y, r } = bird;
  if (y + r >= height) return true; // пол
  for (const p of pipes) {
    const topH = p.gapY - p.gapH / 2;
    const bottomY = p.gapY + p.gapH / 2;
    if (circleRect(x, y, r, p.x, 0, pipeW, topH)) return true;
    if (circleRect(x, y, r, p.x, bottomY, pipeW, height - bottomY)) return true;
  }
  return false;
}