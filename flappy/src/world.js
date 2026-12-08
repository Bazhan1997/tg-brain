// Чистый мир «Импульса»: дендритовые колонны, скролл, рецикл, очки, сложность.
// Без DOM. Колонна: { x, gapY, gapH, passed }, gapY — ЦЕНТР разрыва.

export const WORLD = {
  pipeW: 72, // ширина колонны, px
  gapH: 175, // базовый зазор, px
  gapMin: 140, // зазор не ниже этого
  spacing: 270, // горизонтальный шаг между колоннами, px
  speed: 165, // базовая скорость скролла, px/s
  speedMax: 230,
  speedPerScore: 1.5, // прирост скорости за очко
  gapPerScore: 1, // сужение зазора за очко
  topMargin: 60, // отступ разрыва от верха
  bottomMargin: 40, // отступ разрыва от низа
};

// Диапазон допустимых центров разрыва gapY при текущем world.
export function gapRange(world) {
  const half = world.gapH0 / 2;
  return [WORLD.topMargin + half, world.height - WORLD.bottomMargin - half];
}

export function createWorld({ width, height, rand = Math.random }) {
  const w = {
    pipes: [],
    score: 0,
    width,
    height,
    gapH0: WORLD.gapH,
    rand,
  };
  for (let i = 0; i < 3; i++) {
    w.pipes.push(makePipe(w, width + WORLD.spacing * i));
  }
  return w;
}

function makePipe(w, x) {
  const [lo, hi] = gapRange(w);
  return { x, gapY: lo + w.rand() * (hi - lo), gapH: w.gapH0, passed: false };
}

// Шаг мира. Мутирует world, возвращает события [{ type: "scored" }].
export function stepWorld(world, birdX, dt) {
  const speed = Math.min(WORLD.speed + world.score * WORLD.speedPerScore, WORLD.speedMax);
  const gapH = Math.max(world.gapH0 - world.score * WORLD.gapPerScore, WORLD.gapMin);
  const events = [];

  for (const p of world.pipes) {
    p.x -= speed * dt;
    p.gapH = gapH;
  }
  const maxX = Math.max(...world.pipes.map((p) => p.x));
  for (const p of world.pipes) {
    if (p.x + WORLD.pipeW < 0) {
      const fresh = makePipe(world, maxX + WORLD.spacing);
      p.x = fresh.x;
      p.gapY = fresh.gapY;
      p.passed = false;
    }
    if (birdX > p.x + WORLD.pipeW && !p.passed) {
      p.passed = true;
      world.score++;
      events.push({ type: "scored" });
    }
  }
  return events;
}