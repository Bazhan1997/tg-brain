// Чистый мир «Импульс 2»: дендритовые колонны, скролл, рецикл, очки,
// разнообразие kind (static/osc/narrow), сложность, параллакс-счётчики.
// Без DOM. Колонна: { x, gapBase, gapY, gapH, phase, kind, passed },
// gapY — ЦЕНТР разрыва (у osc движется вокруг gapBase).

export const WORLD = {
  pipeW: 72, // ширина колонны, px
  gapH: 175, // базовый зазор, px
  gapMin: 130, // зазор не ниже этого
  spacing: 270, // горизонтальный шаг между колоннами, px
  speed: 165, // базовая скорость скролла, px/s
  speedMax: 240,
  speedPerScore: 1.6, // прирост скорости за очко
  gapPerScore: 1.1, // сужение зазора за очко
  topMargin: 60, // отступ разрыва от верха
  bottomMargin: 40, // отступ разрыва от низа
  oscAmp: 55, // амплитуда osc-разрыва, px
  oscFreq: 2.0, // частота osc-разрыва, rad/s
  narrowFactor: 0.72, // множитель зазора узкой колонны
  narrowFloor: 96, // пол зазора узкой колонны, px
};

// Диапазон допустимых центров разрыва gapY при текущем world.
export function gapRange(world) {
  const half = world.gapH0 / 2;
  return [WORLD.topMargin + half, world.height - WORLD.bottomMargin - half];
}

// Выбор kind при создании/рецикле. Расход rand фиксирован (тесты на него
// пинятся): score < 10 — static без вызова rand; иначе r1 < 0.35 → osc;
// иначе при score >= 25 дополнительный r2 < 0.25 → narrow; иначе static.
function pickKind(world) {
  if (world.score < 10) return "static";
  const r1 = world.rand();
  if (r1 < 0.35) return "osc";
  if (world.score >= 25 && world.rand() < 0.25) return "narrow";
  return "static";
}

function makePipe(w, x) {
  const [lo, hi] = gapRange(w);
  const gapY = lo + w.rand() * (hi - lo);
  const phase = w.rand() * Math.PI * 2;
  const kind = pickKind(w);
  // gapH выставляем сразу по kind: рецикленая колонна не живёт кадр
  // со старым зазором (иначе коллизия первого кадра после рецикла — по нему).
  const baseGap = Math.max(w.gapH0 - w.score * WORLD.gapPerScore, WORLD.gapMin);
  const gapH =
    kind === "narrow" ? Math.max(baseGap * WORLD.narrowFactor, WORLD.narrowFloor) : baseGap;
  return { x, gapBase: gapY, gapY, phase, kind, passed: false, gapH };
}

export function createWorld({ width, height, rand = Math.random }) {
  const w = {
    pipes: [],
    score: 0,
    width,
    height,
    gapH0: WORLD.gapH,
    rand,
    t: 0, // накопленное время (osc-фаза)
    scrollX: 0, // параллакс-счётчик скролла
  };
  for (let i = 0; i < 3; i++) {
    w.pipes.push(makePipe(w, width + WORLD.spacing * i));
  }
  return w;
}

// Шаг мира. Мутирует world, возвращает события [{ type: "scored" }].
export function stepWorld(world, birdX, dt) {
  const speed = Math.min(WORLD.speed + world.score * WORLD.speedPerScore, WORLD.speedMax);
  const baseGap = Math.max(world.gapH0 - world.score * WORLD.gapPerScore, WORLD.gapMin);
  const events = [];

  world.t += dt;
  world.scrollX += speed * dt;
  const [lo, hi] = gapRange(world);

  for (const p of world.pipes) {
    p.x -= speed * dt;
    p.gapH =
      p.kind === "narrow"
        ? Math.max(baseGap * WORLD.narrowFactor, WORLD.narrowFloor)
        : baseGap;
    if (p.kind === "osc") {
      const raw = p.gapBase + WORLD.oscAmp * Math.sin(world.t * WORLD.oscFreq + p.phase);
      p.gapY = Math.min(Math.max(raw, lo), hi);
    }
  }

  const maxX = Math.max(...world.pipes.map((p) => p.x));
  for (const p of world.pipes) {
    if (p.x + WORLD.pipeW < 0) {
      const fresh = makePipe(world, maxX + WORLD.spacing);
      p.x = fresh.x;
      p.gapBase = fresh.gapBase;
      p.gapY = fresh.gapY;
      p.phase = fresh.phase;
      p.kind = fresh.kind;
      p.gapH = fresh.gapH;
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
