// Хит-тесты кнопок и карточек драфта. Чистые функции: layoutFor строит
// зоны в пикселях холста, hitZone сопоставляет точку с зоной.
// Зоны не пересекаются: драфт — выше центра, кнопки game over — ниже.

export function layoutFor(width, height) {
  const margin = 8;
  const gap = 8;

  // Нижний ряд: три кнопки статов.
  const statW = (width - 2 * margin - 2 * gap) / 3;
  const statH = 56;
  const statY = height - margin - statH;
  const stats = ["clarity", "focus", "radius"].map((id, i) => ({
    id,
    x: margin + i * (statW + gap),
    y: statY,
    w: statW,
    h: statH,
  }));

  // Правый верх: пауза и скорость (44×44).
  const pause = { x: width - margin - 44, y: margin, w: 44, h: 44 };
  const speed = { x: pause.x - 52, y: margin, w: 44, h: 44 };

  // Драфт: три карточки по центру, ВЫШЕ середины холста.
  const cardW = (width - 2 * 24 - 2 * 12) / 3;
  const cardH = 120;
  const cardY = height / 2 - 110;
  const draft = [0, 1, 2].map((slot) => ({
    slot,
    x: 24 + slot * (cardW + 12),
    y: cardY,
    w: cardW,
    h: cardH,
  }));

  // Пропуск драфта — под карточками.
  const btnW = Math.min(240, width - 48);
  const skip = { x: (width - btnW) / 2, y: cardY + cardH + 16, w: btnW, h: 44 };

  // Оверлей game over: НИЖЕ зоны драфта (пересечений быть не должно).
  const restart = { x: (width - btnW) / 2, y: height / 2 + 90, w: btnW, h: 48 };
  const share = { x: (width - btnW) / 2, y: height / 2 + 150, w: btnW, h: 48 };

  return { stats, draft, skip, pause, speed, share, restart };
}

function inside(z, x, y) {
  return x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h;
}

export function hitZone(layout, x, y) {
  for (const s of layout.stats) {
    if (inside(s, x, y)) return `stat:${s.id}`;
  }
  for (const d of layout.draft) {
    if (inside(d, x, y)) return `draft:${d.slot}`;
  }
  if (inside(layout.skip, x, y)) return "skip";
  if (inside(layout.pause, x, y)) return "pause";
  if (inside(layout.speed, x, y)) return "speed";
  if (inside(layout.share, x, y)) return "share";
  if (inside(layout.restart, x, y)) return "restart";
  return null;
}